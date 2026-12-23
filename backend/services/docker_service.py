import json
import os
import paramiko


def _connect(host: str, username: str, port: int = 22, key_path: str | None = None, timeout: int = 10):
    client = paramiko.SSHClient()
    known_hosts = os.path.expanduser("~/.ssh/known_hosts")
    if os.path.exists(known_hosts):
        client.load_host_keys(known_hosts)
    client.set_missing_host_key_policy(paramiko.RejectPolicy())
    client.connect(
        hostname=host,
        port=port,
        username=username,
        key_filename=key_path if key_path else None,
        timeout=timeout,
        look_for_keys=key_path is None,
        allow_agent=key_path is None,
    )
    return client


def list_containers(host: str, username: str, port: int = 22, key_path: str | None = None) -> list[dict]:
    client = _connect(host, username, port, key_path)
    try:
        cmd = "docker ps -a --format '{{json .}}'"
        _, stdout, stderr = client.exec_command(cmd, timeout=15)
        err = stderr.read().decode().strip()
        if err and not stdout:
            raise RuntimeError(err)

        containers = []
        for line in stdout.read().decode().splitlines():
            line = line.strip()
            if not line:
                continue
            item = json.loads(line)
            containers.append(
                {
                    "id": item.get("ID"),
                    "name": item.get("Names"),
                    "image": item.get("Image"),
                    "status": item.get("Status"),
                    "state": item.get("State"),
                    "ports": item.get("Ports"),
                }
            )
        return containers
    finally:
        client.close()


def container_action(
    host: str,
    username: str,
    container_id: str,
    action: str,
    port: int = 22,
    key_path: str | None = None,
) -> dict:
    if action not in {"start", "stop", "restart"}:
        raise ValueError("Action must be start, stop, or restart")
    client = _connect(host, username, port, key_path)
    try:
        safe_id = container_id.replace("'", "")
        _, stdout, stderr = client.exec_command(f"docker {action} '{safe_id}'", timeout=20)
        out = stdout.read().decode().strip()
        err = stderr.read().decode().strip()
        if err and not out:
            raise RuntimeError(err)
        return {"container_id": container_id, "action": action, "output": out or "ok"}
    finally:
        client.close()
