# DocBridge Startup, Shutdown, and Demo Guide

Use this guide before a demo. Put real values in `backend/.env` first (see `backend/.env.example`).

## 1. Start the VirtualBox private cloud

1. Open Oracle VirtualBox.
2. Select the private cloud VM (`DocBridge-Private`) and click **Start** (or **Show** if it is saved).
3. Log in to Ubuntu.
4. Check Docker and Jenkins inside the VM:

```bash
docker ps
sudo systemctl status jenkins --no-pager
```

5. Check that UFW allows the ports DocBridge needs:

```bash
sudo ufw status verbose
```

Expected: `Status: active`, with rules for `22/tcp`, `8080/tcp`, and `8000/tcp`.

If Jenkins or the app is not reachable, add the missing rule:

```bash
sudo ufw allow 22/tcp
sudo ufw allow 8080/tcp
sudo ufw allow 8000/tcp
```

## 2. Start the AWS public cloud EC2 instance

1. Open the AWS Console and go to **EC2 > Instances**.
2. Select the DocBridge instance and click **Instance state > Start instance** if it is stopped.
3. Check that the security group allows port 22 (SSH) and port 8000 (app) from your IP.
4. Test the app from Windows:

```bash
curl http://<EC2-PUBLIC-IP>:8000/health
```

Expected: `{"status":"ok"}`.

## 3. Start the backend (Windows, terminal 1)

```bash
cd E:\DocBridge\backend
venv\Scripts\python -m uvicorn main:app --host 127.0.0.1 --port 5000
```

Check: open http://127.0.0.1:5000/docs (Swagger UI).

## 4. Start the frontend (Windows, terminal 2)

```bash
cd E:\DocBridge
npm install
npm run dev -- --port 5173 --strictPort
```

Open http://localhost:5173.

## 5. Check the Dashboard before the demo

- Jenkins Connection shows **Connected** (mode and job count).
- Total Servers shows 2 (1 public, 1 private).
- Deployment Pipelines shows build number and status for each pipeline.

## 6. Run a deployment (demo)

1. Go to **Pipelines** and click **Run** on `docbridge-private` or `docbridge-public`.
2. Click **Logs**. The log refreshes every 3 seconds.
3. Wait for `Finished: SUCCESS` in the log.
4. Check the deployed app:
   - Private: `curl http://192.168.56.101:8000/`
   - Public: `curl http://<EC2-PUBLIC-IP>:8000/`
   - Both return a deployment success message and the server hostname.

## 7. Shutdown (after the demo)

1. Stop the frontend terminal with `Ctrl+C`.
2. Stop the backend terminal with `Ctrl+C`.
3. In the VM, stop the deployed container if you want a clean start next time:

```bash
docker rm -f docbridge-sample
```

4. Shut down Ubuntu from the VM VM menu: **Machine > ACPI Shutdown**, or run `sudo shutdown now` in the VM.
5. In AWS, stop the EC2 instance: **Instance state > Stop instance** (not Terminate).

## 8. Professor demonstration checklist

| # | Item | Where to show |
| --- | --- | --- |
| 1 | VirtualBox private cloud VM | VirtualBox window, Ubuntu desktop |
| 2 | AWS EC2 public cloud instance | AWS console |
| 3 | DocBridge dashboard | http://localhost:5173 |
| 4 | Public and private server connectivity | Servers page, **Test SSH** |
| 5 | Server add and edit | Servers page |
| 6 | Create a new CI/CD pipeline | Pipelines page, **Add Pipeline** with **Create job in Jenkins** |
| 7 | Select a deployment target | Pipelines page, target cloud field |
| 8 | Run a Jenkins pipeline | Pipelines page, **Run** |
| 9 | Live Jenkins console logs in the website | Pipelines page, **Logs** (auto refresh, copy) |
| 10 | Jenkins build logs in Ubuntu terminal | VM terminal |
| 11 | Docker image on Docker Hub | hub.docker.com (`rafiquekazi/docbridge-sample`) |
| 12 | App running on both clouds | `curl` port 8000 on both servers |
| 13 | Docker container management | Containers page: details, logs, start/stop/restart/delete; protected container blocked |
| 14 | Real firewall changes | Firewall page: UFW allow/deny/delete/edit; AWS add/edit/revoke |
| 15 | Real-time monitoring | Monitoring page: CPU, RAM, disk, uptime, hostname, OS, Docker, running containers |
| 16 | GitHub repository | github.com/rafique128/DocBridge |

## Troubleshooting

- **Jenkins Not connected**: UFW on the VM blocks 8080. Allow 8080/tcp.
- **AWS firewall error `UnauthorizedOperation`**: the AWS IAM user needs these actions: `ec2:DescribeSecurityGroups`, `ec2:AuthorizeSecurityGroupIngress`, `ec2:RevokeSecurityGroupIngress`. Attach a policy for them to the IAM user, then try the Firewall page again.
- **AWS server SSH or monitoring fails**: set `ssh_key_path` on the server record to the EC2 `.pem` file path, for example `C:/Users/<you>/.ssh/docbridge-aws-key.pem`.
- **UFW error about sudo**: add the sudoers rule on the server:
  `echo '<user> ALL=(root) NOPASSWD: /usr/sbin/ufw' | sudo tee /etc/sudoers.d/docbridge` then `sudo chmod 440 /etc/sudoers.d/docbridge`.
- **SSH error about host key**: add the server to `~/.ssh/known_hosts` with `ssh-keyscan -H <ip> >> ~/.ssh/known_hosts`. DocBridge rejects unknown host keys on purpose.
- **Port 8000 times out**: check the VM UFW rule for 8000/tcp, or the AWS security group inbound rule.
