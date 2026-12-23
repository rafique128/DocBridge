import os
import socket
from datetime import datetime, timezone
from fastapi import FastAPI

app = FastAPI(title="DocBridge Sample App")

@app.get("/")
def root():
    return {
        "message": "DocBridge sample application deployed successfully!",
        "hostname": socket.gethostname(),
        "environment": os.getenv("CLOUD_ENV", "local"),
        "version": os.getenv("APP_VERSION", "1.0.0"),
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }

@app.get("/health")
def health():
    return {
        "status": "healthy",
        "hostname": socket.gethostname(),
        "environment": os.getenv("CLOUD_ENV", "local"),
    }
