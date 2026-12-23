import socket

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from config import settings
from database import Base, engine
from routes import containers, firewall, monitoring, pipelines, servers

Base.metadata.create_all(bind=engine)

app = FastAPI(title="DocBridge API", version="1.0.0")

allowed_origins = list(
    dict.fromkeys(
        [
            settings.FRONTEND_ORIGIN,
            "http://localhost:5173",
            "http://127.0.0.1:5173",
        ]
    )
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(servers.router)
app.include_router(pipelines.router)
app.include_router(containers.router)
app.include_router(firewall.router)
app.include_router(monitoring.router)


@app.get("/")
def root():
    """Sample application root: deployment message and server hostname."""
    return {
        "message": "DocBridge sample application deployed successfully.",
        "hostname": socket.gethostname(),
        "status": "ok",
    }


@app.get("/health")
def health():
    """Health check for Jenkins and deployment verification."""
    return {"status": "ok"}
