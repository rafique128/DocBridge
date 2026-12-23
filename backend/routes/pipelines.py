from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session
from database import get_db
from models import Pipeline
from services.jenkins_service import create_pipeline_job, get_console_text, jenkins_status, trigger_build

router = APIRouter(prefix="/api/pipelines", tags=["Pipelines"])

class PipelineCreate(BaseModel):
    name: str
    jenkins_job_name: str
    target_cloud: str  # "public" | "private"
    server_id: int | None = None
    repo_url: str = "https://github.com/rafique128/DocBridge.git"
    create_in_jenkins: bool = False

@router.get("/jenkins/status")
def get_jenkins_status():
    return jenkins_status()

@router.get("")
def list_pipelines(db: Session = Depends(get_db)):
    return db.query(Pipeline).order_by(Pipeline.id).all()

@router.post("", status_code=201)
def create_pipeline(payload: PipelineCreate, db: Session = Depends(get_db)):
    script_path = "Jenkinsfile.public" if payload.target_cloud == "public" else "Jenkinsfile"
    if payload.create_in_jenkins:
        try:
            create_pipeline_job(payload.jenkins_job_name, payload.repo_url, script_path)
        except Exception as exc:
            raise HTTPException(status_code=502, detail=f"Jenkins job creation failed: {exc}")

    pipeline = Pipeline(
        name=payload.name,
        jenkins_job_name=payload.jenkins_job_name,
        target_cloud=payload.target_cloud,
        server_id=payload.server_id,
        jenkinsfile_path=script_path,
    )
    db.add(pipeline)
    db.commit()
    db.refresh(pipeline)
    return pipeline

@router.post("/{pipeline_id}/run")
def run_pipeline(pipeline_id: int, db: Session = Depends(get_db)):
    pipeline = db.query(Pipeline).filter(Pipeline.id == pipeline_id).first()
    if not pipeline:
        raise HTTPException(status_code=404, detail="Pipeline not found")
    try:
        res = trigger_build(pipeline.jenkins_job_name)
        pipeline.last_status = "QUEUED"
        db.commit()
        return res
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Failed to trigger build: {exc}")

@router.get("/{pipeline_id}/logs")
def pipeline_logs(pipeline_id: int, start: int = 0, db: Session = Depends(get_db)):
    pipeline = db.query(Pipeline).filter(Pipeline.id == pipeline_id).first()
    if not pipeline:
        raise HTTPException(status_code=404, detail="Pipeline not found")
    try:
        return get_console_text(pipeline.jenkins_job_name, "lastBuild", start=start)
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Failed to fetch Jenkins logs: {exc}")
