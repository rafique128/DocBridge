from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session
from database import get_db
from models import Server
from services.docker_service import container_action, container_logs, list_containers

router = APIRouter(prefix="/api/containers", tags=["Containers"])


class ContainerActionRequest(BaseModel):
    action: str  # "start" | "stop" | "restart" | "delete"


@router.get("/{server_id}")
def get_server_containers(server_id: int, db: Session = Depends(get_db)):
    server = db.query(Server).filter(Server.id == server_id).first()
    if not server:
        raise HTTPException(status_code=404, detail="Server not found")
    try:
        containers = list_containers(
            host=server.ip_address,
            username=server.ssh_username,
            port=server.ssh_port,
            key_path=server.ssh_key_path,
        )
        return {"server_id": server.id, "server_name": server.name, "containers": containers}
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Docker query failed: {exc}")


@router.post("/{server_id}/{container_id}/action")
def run_container_action(
    server_id: int,
    container_id: str,
    payload: ContainerActionRequest,
    db: Session = Depends(get_db),
):
    """Run start, stop, restart, or delete on a container.

    Protected containers (the deployed app and Jenkins containers) cannot be deleted.
    """
    server = db.query(Server).filter(Server.id == server_id).first()
    if not server:
        raise HTTPException(status_code=404, detail="Server not found")
    try:
        return container_action(
            host=server.ip_address,
            username=server.ssh_username,
            container_id=container_id,
            action=payload.action,
            port=server.ssh_port,
            key_path=server.ssh_key_path,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Docker action failed: {exc}")


@router.get("/{server_id}/{container_id}/logs")
def get_container_logs(server_id: int, container_id: str, db: Session = Depends(get_db)):
    server = db.query(Server).filter(Server.id == server_id).first()
    if not server:
        raise HTTPException(status_code=404, detail="Server not found")
    try:
        return container_logs(
            host=server.ip_address,
            username=server.ssh_username,
            container_id=container_id,
            port=server.ssh_port,
            key_path=server.ssh_key_path,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Docker logs failed: {exc}")
