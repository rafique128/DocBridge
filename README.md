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
- `AWS_REGION`, `FRONTEND_ORIGIN`

Set `VITE_API_BASE_URL` in the frontend to change the API address (default `http://127.0.0.1:5000`).

## CI

- `Jenkinsfile` builds `./backend` and deploys to a private cloud host.
- `Jenkinsfile.public` builds `./backend` and deploys to AWS EC2.
