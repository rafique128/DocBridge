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
            "df -h / | awk 'NR==2 {print \"DISK:\" $3 \":\" $2 \":\" $5}'"
        )
        _, stdout, stderr = client.exec_command(cmd, timeout=12)
        lines = [ln.strip() for ln in stdout.read().decode().splitlines() if ln.strip()]
        err = stderr.read().decode().strip()
        if not lines and err:
            raise RuntimeError(err)

        uptime = lines[0] if lines else "unknown"
        cpu_pct = 0.0
        mem_used_mb = mem_total_mb = 0
        disk_used = disk_total = disk_pct = "0%"

        for ln in lines[1:]:
            if ln.startswith("CPU:"):
                cpu_pct = float(ln.split(":", 1)[1])
            elif ln.startswith("MEM:"):
                _, used, total = ln.split(":", 2)
                mem_used_mb, mem_total_mb = int(used), int(total)
            elif ln.startswith("DISK:"):
                _, used, total, pct = ln.split(":", 3)
                disk_used, disk_total, disk_pct = used, total, pct

        return {
            "host": host,
            "uptime": uptime,
            "cpu_percent": cpu_pct,
            "memory": {"used_mb": mem_used_mb, "total_mb": mem_total_mb},
            "disk": {"used": disk_used, "total": disk_total, "use_percent": disk_pct},
        }
    finally:
        client.close()
