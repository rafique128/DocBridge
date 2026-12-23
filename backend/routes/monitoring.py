from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from database import get_db
from models import Server
from services.monitoring_service import collect_server_metrics

router = APIRouter(prefix="/api/monitoring", tags=["Monitoring"])


@router.get("/{server_id}")
def server_metrics(server_id: int, db: Session = Depends(get_db)):
    server = db.query(Server).filter(Server.id == server_id).first()
    if not server:
        raise HTTPException(status_code=404, detail="Server not found")
    try:
        metrics = collect_server_metrics(
            host=server.ip_address,
            username=server.ssh_username,
            port=server.ssh_port,
            key_path=server.ssh_key_path,
        )
        return {"server_id": server.id, "server_name": server.name, **metrics}
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Metrics collection failed: {exc}")
