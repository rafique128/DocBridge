# DocBridge

DocBridge is a dashboard to manage servers, Jenkins pipelines, Docker containers, firewalls, and server health.

## Stack

- Frontend: React + Vite + Tailwind CSS (root folder, port 5173)
- Backend: FastAPI + SQLAlchemy + SQLite (folder `backend/`, port 5000)

## Run in development

```bash
# Terminal 1: frontend
npm install
npm run dev -- --port 5173 --strictPort

# Terminal 2: backend
cd backend
venv/Scripts/python -m uvicorn main:app --host 127.0.0.1 --port 5000
```

API docs: http://127.0.0.1:5000/docs

## Configuration

Set these environment variables in `backend/.env` when needed:

- `DATABASE_URL` (default `sqlite:///./DocBridge.db`)
- `JENKINS_URL`, `JENKINS_USER`, `JENKINS_API_TOKEN`
- `AWS_REGION`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `FRONTEND_ORIGIN`

For the AWS firewall page, the IAM user needs `ec2:DescribeSecurityGroups`, `ec2:AuthorizeSecurityGroupIngress`, and `ec2:RevokeSecurityGroupIngress`.

Set `VITE_API_BASE_URL` in the frontend to change the API address (default `http://127.0.0.1:5000`).

## CI

- `Jenkinsfile` builds `./backend` and deploys to a private cloud host.
- `Jenkinsfile.public` builds `./backend` and deploys to AWS EC2.

## UFW firewall rules for new servers

When UFW is enabled, it blocks incoming traffic by default. A new private server must allow these TCP ports first, or DocBridge and Jenkins can lock themselves out:

| Port | Why DocBridge needs it |
| --- | --- |
| 22/tcp | SSH. DocBridge uses it to manage UFW and test server access. Jenkins uses it to deploy. |
| 8080/tcp | Jenkins. DocBridge calls Jenkins on this port to start pipelines and read logs. |
| 8000/tcp | The deployed DocBridge container. Jenkins and DocBridge check `/health` here. |

Steps on a new server:

```bash
sudo ufw allow 22/tcp
sudo ufw allow 8080/tcp
sudo ufw allow 8000/tcp
sudo ufw enable
sudo ufw status verbose
```

Always allow 22/tcp before `ufw enable`, so the SSH session stays open.

The SSH user that DocBridge uses needs passwordless sudo for `ufw`:

```bash
echo '<user> ALL=(root) NOPASSWD: /usr/sbin/ufw' | sudo tee /etc/sudoers.d/docbridge
sudo chmod 440 /etc/sudoers.d/docbridge
```

Example for `ubuntu-private` (192.168.56.101): allow 22/tcp, 8080/tcp, and 8000/tcp in the Firewall page, or with the commands above, before you enable UFW.
