# DocBridge

DocBridge is a web dashboard for hybrid cloud management. It lets you register servers, run Jenkins CI/CD pipelines, manage Docker containers, change UFW and AWS firewall rules, and watch live system health. It deploys the same FastAPI application to a VirtualBox private cloud VM and to AWS EC2.

## Stack

| Part | Technology | Port |
| --- | --- | --- |
| Frontend | React 19 + Vite + Tailwind CSS | 5173 |
| Backend | FastAPI + SQLAlchemy + SQLite | 5000 |
| Jenkins | Jenkins (Ubuntu VM) | 8080 |
| Deployed app | FastAPI in Docker | 8000 |
| SSH | OpenSSH | 22 |
| Jenkins test containers | Docker | 18000, 18001 (VM only) |

## Folder layout

```text
DocBridge/
|-- backend/              FastAPI app, routes, services, Dockerfile, .env
|   |-- main.py           API entry point (GET / and GET /health)
|   |-- config.py         Environment settings
|   |-- routes/           servers, pipelines, containers, firewall, monitoring
|   +-- services/         SSH, Jenkins, Docker, firewall, monitoring helpers
|-- src/                  React frontend
|   |-- components/       Layout with the sidebar
|   |-- pages/            Dashboard, Servers, Pipelines, Containers, Firewall, Monitoring
|   +-- services/api.js   API client
|-- Jenkinsfile           Private cloud pipeline
|-- Jenkinsfile.public    Public cloud pipeline
|-- STARTUP_GUIDE.md      Demo checklist and shutdown guide
|-- requirements.txt      Backend dependencies
+-- README.md
```

## Before you start

Install these on the Windows computer:

- Node.js 20 or newer (with `npm`)
- Python 3.12 (the project uses `backend/venv`)
- Oracle VirtualBox with the Ubuntu private cloud VM (`DocBridge-Private`)
- Git
- A browser

Prepare these accounts and values:

- GitHub repository: `https://github.com/rafique128/DocBridge.git`
- Docker Hub account: `rafiquekazi` with an access token
- Jenkins on the VM: URL, user name, and API token
- AWS account: EC2 instance, SSH key pair, and a security group
- SSH private keys for the VM and for EC2 on this computer

## 1. Get the code and install dependencies

```bash
cd E:\DocBridge
npm install
```

Backend dependencies (first time only):

```bash
cd E:\DocBridge\backend
py -3.12 -m venv venv
venv\Scripts\python -m pip install --upgrade pip
venv\Scripts\python -m pip install -r requirements.txt
```

If `backend/venv` already exists, skip the `venv` command.

## 2. Create `backend/.env`

Copy the template and fill in your values:

```bash
cd E:\DocBridge\backend
copy .env.example .env
notepad .env
```

| Variable | Example | Purpose |
| --- | --- | --- |
| `BACKEND_HOST` | `127.0.0.1` | Backend listen address |
| `BACKEND_PORT` | `5000` | Backend port |
| `FRONTEND_ORIGIN` | `http://localhost:5173` | Allowed browser origin |
| `DATABASE_URL` | `sqlite:///./DocBridge.db` | SQLite database file |
| `JENKINS_URL` | `http://192.168.56.101:8080` | Jenkins address |
| `JENKINS_USER` | `your-jenkins-user` | Jenkins user name |
| `JENKINS_API_TOKEN` | `your-token` | Jenkins API token |
| `AWS_REGION` | `ap-south-1` | AWS region |
| `AWS_ACCESS_KEY_ID` | `your-key-id` | AWS access key |
| `AWS_SECRET_ACCESS_KEY` | `your-secret` | AWS secret key |

The database file is created on first start. `backend/.env` is in `.gitignore`. Never commit real keys.

For the AWS firewall page, the AWS IAM user needs these actions:

- `ec2:DescribeSecurityGroups` (resource `*`)
- `ec2:AuthorizeSecurityGroupIngress` (on the DocBridge security group)
- `ec2:RevokeSecurityGroupIngress` (on the DocBridge security group)

Set `VITE_API_BASE_URL` before `npm run dev` to change the frontend API address (default `http://127.0.0.1:5000`).

## 3. Start the private cloud VM

Open VirtualBox Manager, select `DocBridge-Private`, and click **Start**. Or use the command line:

```bash
"C:\Program Files\Oracle\VirtualBox\VBoxManage.exe" startvm "DocBridge-Private" --type headless
```

The VM runs headless with this command. To see its desktop, select the VM in VirtualBox Manager and click **Show**.

The VM has two network adapters:

- NAT (`enp0s3`, 10.0.2.15) for internet access
- Host-only (`enp0s8`, 192.168.56.101) for access from this computer

Check the host-only adapter on Windows:

```bash
ipconfig
```

It must show `192.168.56.1`. A full VM boot takes about one minute after an abrupt stop. Check these inside the VM:

```bash
hostname -I
docker ps
systemctl is-active jenkins
ufw status verbose
```

Expected: address `192.168.56.101`, the `docbridge-sample` container, Jenkins `active`, and UFW rules for 22, 8080, 8000.

Test SSH from Windows:

```bash
ssh -i "C:\Users\GAUS TECH COMPUTER\.ssh\docbridge_key" rafique@192.168.56.101
```

## 4. Start AWS EC2

1. In the AWS Console, open **EC2 > Instances** and start the DocBridge instance.
2. Check the security group: allow SSH (22) from your IP and port 8000 from where you test.
3. Test the deployed app:

```bash
curl http://16.4.139.222:8000/health
```

Expected: `{"status":"ok"}`.

## 5. Start Jenkins

Jenkins starts with the VM as a service. Check it inside the VM:

```bash
systemctl is-active jenkins
```

If it is not active, start it:

```bash
sudo systemctl start jenkins
```

Open Jenkins in a browser: `http://192.168.56.101:8080`.

The jobs are `docbridge-private` (uses `Jenkinsfile`) and `docbridge-public` (uses `Jenkinsfile.public`). Both jobs need these Jenkins credentials:

- `dockerhub-jenkins` (Docker Hub user name and token)
- `ec2-ssh-key` (EC2 SSH private key)

## 6. Start the backend

Open a terminal:

```bash
cd E:\DocBridge\backend
venv\Scripts\python -m uvicorn main:app --host 127.0.0.1 --port 5000
```

Wait for `Uvicorn running on http://127.0.0.1:5000`.

Check it:

```bash
curl http://127.0.0.1:5000/health
```

Expected: `{"status":"ok"}`. The API docs are at `http://127.0.0.1:5000/docs`.

If port 5000 is already in use, find and stop the old process:

```bash
netstat -ano | findstr :5000
taskkill /PID <pid> /F
```

## 7. Start the frontend

Open a second terminal:

```bash
cd E:\DocBridge
npm run dev -- --port 5173 --strictPort
```

Open `http://localhost:5173`.

Useful commands:

```bash
npm run lint     # check code style
npm run build    # production build in dist/
npm run preview  # serve the production build
```

## 8. Check the app

1. **Dashboard**: two servers, Jenkins connected, pipeline build numbers and status.
2. **Servers**: add, edit, test SSH, and delete server records. For EC2, set `ssh_key_path` to the `.pem` file path, for example `C:/Users/GAUS TECH COMPUTER/.ssh/docbridge-aws-key.pem`.
3. **Pipelines**: create a pipeline (with **Create job in Jenkins**), run it, read the live log, copy logs, edit or delete it.
4. **Containers**: select a server, open details and logs, start, stop, restart, or delete. The deployed app and Jenkins containers are protected from delete.
5. **Firewall**: change UFW rules on the private VM and AWS security group rules on EC2. Management ports 22, 8080, and 8000 are protected from delete.
6. **Monitoring**: CPU, memory, disk, uptime, hostname, OS, Docker version, and running containers. Auto-refresh is on by default.

Test SSH from the API:

```bash
curl -X POST http://127.0.0.1:5000/api/servers/1/test-ssh
```

## 9. Run the pipelines

From the **Pipelines** page, click **Run**, then **Logs**. You can also trigger from the command line:

```bash
curl -X POST http://127.0.0.1:5000/api/pipelines/1/run   # private
curl -X POST http://127.0.0.1:5000/api/pipelines/2/run   # public
```

Each pipeline does this:

1. Build the Docker image from `./backend`.
2. Start a test container and wait for `/health` (up to 120 seconds).
3. Push the image to Docker Hub.
4. Deploy to the VM or to EC2.
5. Check `/health` after the deploy.

Both jobs use different test container names and ports (18000 and 18001), so they are safe to run together.

## 10. UFW rules for a new private server

When UFW is enabled, it blocks incoming traffic by default. Allow these TCP ports first:

| Port | Why DocBridge needs it |
| --- | --- |
| 22/tcp | SSH. DocBridge manages UFW over SSH. Jenkins deploys over SSH. |
| 8080/tcp | Jenkins. DocBridge starts pipelines and reads logs here. |
| 8000/tcp | The deployed app. Jenkins and DocBridge check `/health` here. |

```bash
sudo ufw allow 22/tcp
sudo ufw allow 8080/tcp
sudo ufw allow 8000/tcp
sudo ufw enable
sudo ufw status verbose
```

Always allow 22/tcp before `ufw enable`, or the SSH session closes.

The SSH user needs passwordless `ufw` access:

```bash
echo '<user> ALL=(root) NOPASSWD: /usr/sbin/ufw' | sudo tee /etc/sudoers.d/docbridge
sudo chmod 440 /etc/sudoers.d/docbridge
```

Ports 22, 8080, and 8000 cannot be deleted from the Firewall page. This protects management access.

## 11. Troubleshooting

- **Jenkins shows Not connected**: UFW blocks 8080. Allow it on the VM with `sudo ufw allow 8080/tcp`.
- **UFW error about sudo**: add the sudoers rule above, or use the root SSH user.
- **SSH error about host key**: DocBridge rejects unknown host keys on purpose. Add the host key first:
  `ssh-keyscan -H 192.168.56.101 >> %USERPROFILE%\.ssh\known_hosts`
- **AWS firewall shows `UnauthorizedOperation`**: attach the IAM policy from section 2.
- **EC2 monitoring or SSH fails**: set `ssh_key_path` on the server record to the EC2 `.pem` file.
- **VM does not answer ping or SSH**: check its state with
  `"C:\Program Files\Oracle\VirtualBox\VBoxManage.exe" showvminfo "DocBridge-Private" --machinereadable`.
  If `VMState` is `aborted` or `poweroff`, start the VM again and wait about one minute.
- **Pipeline fails at the health test**: open the log. The test waits 120 seconds. If the container exited, the log shows the reason.

## 12. Shutdown

1. Stop the frontend terminal and the backend terminal with `Ctrl+C`.
2. Stop the deployed container on the VM:
   `docker rm -f docbridge-sample`
3. Shut down the VM: in VirtualBox Manager, use **Machine > ACPI Shutdown**, or inside the VM run `sudo shutdown now`.
4. Stop the EC2 instance in the AWS Console: **Instance state > Stop instance** (do not Terminate).

## CI files

- `Jenkinsfile` builds `./backend`, tests it, pushes `rafiquekazi/docbridge-sample:latest`, and deploys it on the private VM.
- `Jenkinsfile.public` builds and tests `./backend`, pushes `rafiquekazi/docbridge-sample:public-<build>`, and deploys it on EC2.

See `STARTUP_GUIDE.md` for the professor demonstration checklist.
