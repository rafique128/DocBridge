import os
import paramiko


def collect_server_metrics(host: str, username: str, port: int = 22, key_path: str | None = None) -> dict:
    client = paramiko.SSHClient()
    known_hosts = os.path.expanduser("~/.ssh/known_hosts")
    if os.path.exists(known_hosts):
        client.load_host_keys(known_hosts)
    client.set_missing_host_key_policy(paramiko.RejectPolicy())

    try:
        client.connect(
            hostname=host,
            port=port,
            username=username,
            key_filename=key_path if key_path else None,
            timeout=10,
            look_for_keys=key_path is None,
            allow_agent=key_path is None,
        )
        cmd = (
            "uptime -p; "
            "awk '/^cpu / {u=$2+$4; t=$2+$4+$5; printf \"CPU:%.1f\\n\", (t>0?u*100/t:0)}' /proc/stat; "
            "free -m | awk '/^Mem:/ {printf \"MEM:%d:%d\\n\", $3, $2}'; "
            "df -h / | awk 'NR==2 {print \"DISK:\" $3 \":\" $2 \":\" $5}'; "
            "echo \"HOST:$(hostname)\"; "
            "echo \"OS:$(. /etc/os-release 2>/dev/null && echo \"$PRETTY_NAME\" || echo Unknown)\"; "
            "echo \"DOCKER:$(docker --version 2>/dev/null || echo 'not available')\"; "
            "echo \"RUNNING:$(docker ps -q 2>/dev/null | wc -l)\""
        )
        _, stdout, stderr = client.exec_command(cmd, timeout=15)
        lines = [ln.strip() for ln in stdout.read().decode().splitlines() if ln.strip()]
        err = stderr.read().decode().strip()
        if not lines and err:
            raise RuntimeError(err)

        uptime = lines[0] if lines else "unknown"
        cpu_pct = 0.0
        mem_used_mb = mem_total_mb = 0
        disk_used = disk_total = disk_pct = "0%"
        hostname = ""
        os_name = "Unknown"
        docker_version = "not available"
        running_containers = 0

        for ln in lines[1:]:
            if ln.startswith("CPU:"):
                try:
                    cpu_pct = float(ln.split(":", 1)[1])
                except ValueError:
                    cpu_pct = 0.0
            elif ln.startswith("MEM:"):
                _, used, total = ln.split(":", 2)
                mem_used_mb, mem_total_mb = int(used), int(total)
            elif ln.startswith("DISK:"):
                _, used, total, pct = ln.split(":", 3)
                disk_used, disk_total, disk_pct = used, total, pct
            elif ln.startswith("HOST:"):
                hostname = ln.split(":", 1)[1].strip()
            elif ln.startswith("OS:"):
                os_name = ln.split(":", 1)[1].strip() or "Unknown"
            elif ln.startswith("DOCKER:"):
                docker_version = ln.split(":", 1)[1].strip() or "not available"
            elif ln.startswith("RUNNING:"):
                try:
                    running_containers = int(ln.split(":", 1)[1].strip())
                except ValueError:
                    running_containers = 0

        return {
            "host": host,
            "hostname": hostname or host,
            "os": os_name,
            "docker_version": docker_version,
            "running_containers": running_containers,
            "uptime": uptime,
            "cpu_percent": cpu_pct,
            "memory": {"used_mb": mem_used_mb, "total_mb": mem_total_mb},
            "disk": {"used": disk_used, "total": disk_total, "use_percent": disk_pct},
        }
    finally:
        client.close()
