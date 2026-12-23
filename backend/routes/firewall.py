from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session
from database import get_db
from models import Server
from services.firewall_service import (
    authorize_security_group_ingress,
    edit_security_group_ingress,
    get_ufw_status,
    list_security_group_rules,
    modify_ufw_rule,
    revoke_security_group_ingress,
)

router = APIRouter(prefix="/api/firewall", tags=["Firewall"])


class UfwRuleRequest(BaseModel):
    action: str  # "allow" | "deny" | "delete"
    port: int
    protocol: str = "tcp"
    from_ip: str | None = None  # optional source IP or CIDR


class SecurityGroupRuleRequest(BaseModel):
    port: int
    cidr: str
    protocol: str = "tcp"


class SecurityGroupRuleEditRequest(BaseModel):
    old_port: int
    old_cidr: str
    old_protocol: str = "tcp"
    port: int
    cidr: str
    protocol: str = "tcp"


def _get_server(server_id: int, db: Session) -> Server:
    server = db.query(Server).filter(Server.id == server_id).first()
    if not server:
        raise HTTPException(status_code=404, detail="Server not found")
    return server


@router.get("/ufw/{server_id}")
def ufw_status(server_id: int, db: Session = Depends(get_db)):
    """Read UFW status and rules on a server.

    Required UFW ports for DocBridge: 22/tcp (SSH), 8080/tcp (Jenkins),
    and 8000/tcp (deployed container). Allow these before you enable UFW.
    """
    server = _get_server(server_id, db)
    try:
        return get_ufw_status(
            server.ip_address,
            server.ssh_username,
            server.ssh_port,
            server.ssh_key_path,
            ssh_port=server.ssh_port,
        )
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"UFW check failed: {exc}")


@router.post("/ufw/{server_id}")
def ufw_update(server_id: int, payload: UfwRuleRequest, db: Session = Depends(get_db)):
    """Add or delete one UFW port rule (allow, deny, delete).

    A new server needs 22/tcp (SSH), 8080/tcp (Jenkins), and 8000/tcp
    (deployed container) before UFW is enabled. Allow 22/tcp first so SSH
    stays open. This route does not enable UFW. Deleting ports 22, 8080,
    or 8000 is blocked. Optional from_ip limits the rule to a source.
    """
    server = _get_server(server_id, db)
    try:
        return modify_ufw_rule(
            host=server.ip_address,
            username=server.ssh_username,
            action=payload.action,
            port=payload.port,
            protocol=payload.protocol,
            ssh_port=server.ssh_port,
            key_path=server.ssh_key_path,
            from_ip=payload.from_ip,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"UFW update failed: {exc}")


@router.get("/aws/{server_id}")
def aws_sg_rules(server_id: int, db: Session = Depends(get_db)):
    server = _get_server(server_id, db)
    if not server.aws_security_group_id:
        raise HTTPException(status_code=400, detail="Server has no aws_security_group_id configured")
    try:
        return list_security_group_rules(server.aws_security_group_id)
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"AWS EC2 query failed: {exc}")


@router.post("/aws/{server_id}/authorize")
def aws_sg_authorize(server_id: int, payload: SecurityGroupRuleRequest, db: Session = Depends(get_db)):
    server = _get_server(server_id, db)
    if not server.aws_security_group_id:
        raise HTTPException(status_code=400, detail="Server has no aws_security_group_id configured")
    try:
        return authorize_security_group_ingress(
            server.aws_security_group_id, payload.port, payload.cidr, payload.protocol
        )
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"AWS authorize failed: {exc}")


@router.post("/aws/{server_id}/revoke")
def aws_sg_revoke(server_id: int, payload: SecurityGroupRuleRequest, db: Session = Depends(get_db)):
    server = _get_server(server_id, db)
    if not server.aws_security_group_id:
        raise HTTPException(status_code=400, detail="Server has no aws_security_group_id configured")
    try:
        return revoke_security_group_ingress(
            server.aws_security_group_id, payload.port, payload.cidr, payload.protocol
        )
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"AWS revoke failed: {exc}")


@router.post("/aws/{server_id}/edit")
def aws_sg_edit(server_id: int, payload: SecurityGroupRuleEditRequest, db: Session = Depends(get_db)):
    """Edit one AWS inbound rule: revoke the old rule, then add the new rule."""
    server = _get_server(server_id, db)
    if not server.aws_security_group_id:
        raise HTTPException(status_code=400, detail="Server has no aws_security_group_id configured")
    try:
        return edit_security_group_ingress(
            server.aws_security_group_id,
            payload.old_port,
            payload.old_cidr,
            payload.old_protocol,
            payload.port,
            payload.cidr,
            payload.protocol,
        )
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"AWS edit failed: {exc}")
