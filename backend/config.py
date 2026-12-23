import os
from dotenv import load_dotenv

load_dotenv()

class Settings:
    BACKEND_HOST: str = os.getenv("BACKEND_HOST", "127.0.0.1")
    BACKEND_PORT: int = int(os.getenv("BACKEND_PORT", "5000"))
    FRONTEND_ORIGIN: str = os.getenv("FRONTEND_ORIGIN", "http://localhost:5173")
    DATABASE_URL: str = os.getenv("DATABASE_URL", "sqlite:///./DocBridge.db")

    JENKINS_URL: str = os.getenv("JENKINS_URL", "http://192.168.56.101:8080")
    JENKINS_USER: str = os.getenv("JENKINS_USER", "")
    JENKINS_API_TOKEN: str = os.getenv("JENKINS_API_TOKEN", "")

    AWS_REGION: str = os.getenv("AWS_REGION", "ap-south-1")

settings = Settings()

