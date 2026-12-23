from sqlalchemy import Column, Integer, String, DateTime, ForeignKey
from sqlalchemy.sql import func
from database import Base

class Server(Base):
    __tablename__ = "servers"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), unique=True, nullable=False)
    cloud_type = Column(String(20), nullable=False)        # "public" or "private"
    provider = Column(String(50), nullable=False)          # "AWS EC2" or "VirtualBox"
    ip_address = Column(String(100), nullable=False)
    ssh_username = Column(String(100), nullable=False)
    ssh_port = Column(Integer, default=22, nullable=False)
    ssh_key_path = Column(String(255), nullable=True)      # local path to private key (never commit)
    aws_security_group_id = Column(String(100), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

class Pipeline(Base):
    __tablename__ = "pipelines"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), unique=True, nullable=False)
    jenkins_job_name = Column(String(150), unique=True, nullable=False)
    target_cloud = Column(String(20), nullable=False)      # "public" or "private"
    server_id = Column(Integer, ForeignKey("servers.id"), nullable=True)
    jenkinsfile_path = Column(String(100), nullable=False) # "Jenkinsfile" or "Jenkinsfile.public"
    last_build_number = Column(Integer, nullable=True)
    last_status = Column(String(50), default="NOT_RUN")
    created_at = Column(DateTime(timezone=True), server_default=func.now())
