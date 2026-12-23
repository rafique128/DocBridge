import json
import os
import re

import paramiko

# Containers that must not be deleted from DocBridge.
PROTECTED_CONTAINER_NAMES = {"docbridge-sample", "docbridge-backend"}
PROTECTED_NAME_PARTS = ("jenkins",)

_CONTAINER_ID_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$")


def is_protected_container(name: str | None) -> bool:
    clean = (name or "").strip().lstrip("/").lower()
    if not clean:
        return False
    if clean in PROTECTED_CONTAINER_NAMES:
        return True
    return any(part in clean for part in PROTECTED_NAME_PARTS)


def _safe_id(container_id: str) -> str:
    if not _CONTAINER_ID_RE.match(container_id or ""):
        raise ValueError("Invalid container ID")
    return container_id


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
            name = item.get("Names")
            containers.append(
                {
                    "id": item.get("ID"),
                    "name": name,
                    "image": item.get("Image"),
                    "status": item.get("Status"),
                    "state": item.get("State"),
                    "ports": item.get("Ports"),
                    "protected": is_protected_container(name),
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
    """Run start, stop, restart, or delete on a container.

    Protected containers cannot be deleted.
    """
    if action not in {"start", "stop", "restart", "delete"}:
        raise ValueError("Action must be start, stop, restart, or delete")
    safe_id = _safe_id(container_id)
    client = _connect(host, username, port, key_path)
    try:
        if action == "delete":
            _, name_out, _ = client.exec_command(
                f"docker inspect --format '{{{{.Name}}}}' '{safe_id}'", timeout=10
            )
            name = name_out.read().decode().strip()
            if is_protected_container(name):
                raise ValueError(f"Container '{name.lstrip('/')}' is protected and cannot be deleted")
            cmd = f"docker rm -f '{safe_id}'"
        else:
            cmd = f"docker {action} '{safe_id}'"
        _, stdout, stderr = client.exec_command(cmd, timeout=20)
        out = stdout.read().decode().strip()
        err = stderr.read().decode().strip()
        if err and not out:
            raise RuntimeError(err)
        return {"container_id": container_id, "action": action, "output": out or "ok"}
    finally:
        client.close()


def container_logs(
    host: str,
    username: str,
    container_id: str,
    port: int = 22,
    key_path: str | None = None,
    tail: int = 200,
) -> dict:
    """Read the last log lines of a container."""
    safe_id = _safe_id(container_id)
    client = _connect(host, username, port, key_path)
    try:
        cmd = f"docker logs --tail {int(tail)} '{safe_id}' 2>&1"
        _, stdout, stderr = client.exec_command(cmd, timeout=20)
        out = stdout.read().decode(errors="replace").strip()
        err = stderr.read().decode(errors="replace").strip()
        if not out and err:
            raise RuntimeError(err)
        return {"container_id": container_id, "logs": out}
    finally:
        client.close()
