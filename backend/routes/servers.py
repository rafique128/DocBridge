from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session
from database import get_db
from models import Server
from services.ssh_service import test_ssh_connection

router = APIRouter(prefix="/api/servers", tags=["Servers"])


class ServerCreate(BaseModel):
    name: str
    cloud_type: str  # "public" | "private"
    provider: str  # "AWS EC2" | "VirtualBox"
    ip_address: str
    ssh_username: str
    ssh_port: int = 22
    ssh_key_path: str | None = None
    aws_security_group_id: str | None = None


class ServerUpdate(BaseModel):
    name: str | None = None
    cloud_type: str | None = None
    provider: str | None = None
    ip_address: str | None = None
    ssh_username: str | None = None
    ssh_port: int | None = None
    ssh_key_path: str | None = None
    aws_security_group_id: str | None = None


@router.get("")
def list_servers(db: Session = Depends(get_db)):
    return db.query(Server).order_by(Server.id).all()


@router.post("", status_code=201)
def create_server(payload: ServerCreate, db: Session = Depends(get_db)):
    if db.query(Server).filter(Server.name == payload.name).first():
        raise HTTPException(status_code=400, detail="Server name already exists")
    server = Server(**payload.model_dump())
    db.add(server)
    db.commit()
    db.refresh(server)
    return server


@router.put("/{server_id}")
def update_server(server_id: int, payload: ServerUpdate, db: Session = Depends(get_db)):
    server = db.query(Server).filter(Server.id == server_id).first()
    if not server:
        raise HTTPException(status_code=404, detail="Server not found")
    data = payload.model_dump(exclude_unset=True)
    if "name" in data and data["name"] != server.name:
        if db.query(Server).filter(Server.name == data["name"]).first():
            raise HTTPException(status_code=400, detail="Server name already exists")
    for field, value in data.items():
        setattr(server, field, value)
    db.commit()
    db.refresh(server)
    return server


@router.post("/{server_id}/test-ssh")
def test_server_ssh(server_id: int, db: Session = Depends(get_db)):
    server = db.query(Server).filter(Server.id == server_id).first()
    if not server:
        raise HTTPException(status_code=404, detail="Server not found")
    ok, detail = test_ssh_connection(
        host=server.ip_address,
        username=server.ssh_username,
        port=server.ssh_port,
        key_path=server.ssh_key_path,
    )
    return {"server_id": server.id, "reachable": ok, "detail": detail}


@router.delete("/{server_id}")
def delete_server(server_id: int, db: Session = Depends(get_db)):
    server = db.query(Server).filter(Server.id == server_id).first()
    if not server:
        raise HTTPException(status_code=404, detail="Server not found")
    db.delete(server)
    db.commit()
    return {"deleted": True, "id": server_id}
