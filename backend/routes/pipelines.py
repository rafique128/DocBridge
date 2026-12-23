from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session
from database import get_db
from models import Pipeline
from services.jenkins_service import (
    create_pipeline_job,
    delete_pipeline_job,
    get_build_status,
    get_console_text,
    jenkins_status,
    trigger_build,
)

router = APIRouter(prefix="/api/pipelines", tags=["Pipelines"])


class PipelineCreate(BaseModel):
    name: str
    jenkins_job_name: str
    target_cloud: str  # "public" | "private"
    server_id: int | None = None
    repo_url: str = "https://github.com/rafique128/DocBridge.git"
    create_in_jenkins: bool = False


class PipelineUpdate(BaseModel):
    name: str | None = None
    jenkins_job_name: str | None = None
    target_cloud: str | None = None
    server_id: int | None = None


def _apply_pipeline_status(pipeline: Pipeline) -> bool:
    """Read last_build_number and last_status from Jenkins. Return True if changed."""
    if not pipeline.jenkins_job_name:
        return False
    status = get_build_status(pipeline.jenkins_job_name)
    if not status.get("connected"):
        return False
    number = status.get("number")
    if number is None:
        return False
    if status.get("building"):
        new_status = "RUNNING"
    else:
        new_status = status.get("result") or "RUNNING"
    if pipeline.last_build_number != number or pipeline.last_status != new_status:
        pipeline.last_build_number = number
        pipeline.last_status = new_status
        return True
    return False


def _pipeline_dict(pipeline: Pipeline) -> dict:
    return {
        "id": pipeline.id,
        "name": pipeline.name,
        "jenkins_job_name": pipeline.jenkins_job_name,
        "target_cloud": pipeline.target_cloud,
        "server_id": pipeline.server_id,
        "jenkinsfile_path": pipeline.jenkinsfile_path,
        "last_build_number": pipeline.last_build_number,
        "last_status": pipeline.last_status,
        "created_at": pipeline.created_at.isoformat() if pipeline.created_at else None,
    }


@router.get("/jenkins/status")
def get_jenkins_status():
    return jenkins_status()


@router.get("")
def list_pipelines(db: Session = Depends(get_db)):
    pipelines = db.query(Pipeline).order_by(Pipeline.id).all()
    changed = False
    for pipeline in pipelines:
        changed = _apply_pipeline_status(pipeline) or changed
    if changed:
        db.commit()
    return [_pipeline_dict(p) for p in db.query(Pipeline).order_by(Pipeline.id).all()]


@router.post("", status_code=201)
def create_pipeline(payload: PipelineCreate, db: Session = Depends(get_db)):
    if db.query(Pipeline).filter(Pipeline.name == payload.name).first():
        raise HTTPException(status_code=400, detail="Pipeline name already exists")
    if db.query(Pipeline).filter(Pipeline.jenkins_job_name == payload.jenkins_job_name).first():
        raise HTTPException(status_code=400, detail="Jenkins job name already exists")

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


@router.put("/{pipeline_id}")
def update_pipeline(pipeline_id: int, payload: PipelineUpdate, db: Session = Depends(get_db)):
    pipeline = db.query(Pipeline).filter(Pipeline.id == pipeline_id).first()
    if not pipeline:
        raise HTTPException(status_code=404, detail="Pipeline not found")

    data = payload.model_dump(exclude_unset=True)
    if "name" in data and data["name"] != pipeline.name:
        if db.query(Pipeline).filter(Pipeline.name == data["name"]).first():
            raise HTTPException(status_code=400, detail="Pipeline name already exists")
    if "jenkins_job_name" in data and data["jenkins_job_name"] != pipeline.jenkins_job_name:
        if db.query(Pipeline).filter(Pipeline.jenkins_job_name == data["jenkins_job_name"]).first():
            raise HTTPException(status_code=400, detail="Jenkins job name already exists")

    for field, value in data.items():
        setattr(pipeline, field, value)
    if "target_cloud" in data and data["target_cloud"]:
        pipeline.jenkinsfile_path = (
            "Jenkinsfile.public" if data["target_cloud"] == "public" else "Jenkinsfile"
        )
    db.commit()
    db.refresh(pipeline)
    return pipeline


@router.delete("/{pipeline_id}")
def delete_pipeline(pipeline_id: int, db: Session = Depends(get_db)):
    pipeline = db.query(Pipeline).filter(Pipeline.id == pipeline_id).first()
    if not pipeline:
        raise HTTPException(status_code=404, detail="Pipeline not found")

    jenkins_deleted = False
    try:
        res = delete_pipeline_job(pipeline.jenkins_job_name)
        jenkins_deleted = bool(res.get("deleted"))
    except Exception:
        jenkins_deleted = False

    db.delete(pipeline)
    db.commit()
    return {"deleted": True, "id": pipeline_id, "jenkins_job_deleted": jenkins_deleted}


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


@router.get("/{pipeline_id}/status")
def pipeline_status(pipeline_id: int, db: Session = Depends(get_db)):
    pipeline = db.query(Pipeline).filter(Pipeline.id == pipeline_id).first()
    if not pipeline:
        raise HTTPException(status_code=404, detail="Pipeline not found")
    if _apply_pipeline_status(pipeline):
        db.commit()
        db.refresh(pipeline)
    return {
        "id": pipeline.id,
        "last_build_number": pipeline.last_build_number,
        "last_status": pipeline.last_status,
    }


@router.get("/{pipeline_id}/logs")
def pipeline_logs(pipeline_id: int, start: int = 0, db: Session = Depends(get_db)):
    pipeline = db.query(Pipeline).filter(Pipeline.id == pipeline_id).first()
    if not pipeline:
        raise HTTPException(status_code=404, detail="Pipeline not found")
    try:
        return get_console_text(pipeline.jenkins_job_name, "lastBuild", start=start)
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Failed to fetch Jenkins logs: {exc}")
