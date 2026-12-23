import os
import boto3
import paramiko
from config import settings


def _ssh_client(host: str, username: str, port: int = 22, key_path: str | None = None, timeout: int = 10):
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


_SUDO_HINT = (
    "SSH user cannot run sudo without a password. "
    "Add a NOPASSWD rule for ufw in /etc/sudoers.d/docbridge on the server, "
    "or register the server with the root SSH user."
)


def _ufw_cmd(username: str, args: str) -> str:
    if username == "root":
        return f"ufw {args}"
    return f"sudo -n ufw {args}"


def _is_sudo_auth_error(err: str) -> bool:
    low = err.lower()
    return any(
        marker in low
        for marker in (
            "password is required",
            "interactive authentication is required",
            "not allowed to execute",
            "no tty present",
            "a terminal is required",
        )
    )


def get_ufw_status(host: str, username: str, port: int = 22, key_path: str | None = None) -> dict:
    cmd = _ufw_cmd(username, "status numbered")
    client = _ssh_client(host, username, port, key_path)
    try:
        _, stdout, stderr = client.exec_command(cmd, timeout=10)
        out = stdout.read().decode().strip()
        err = stderr.read().decode().strip()
        if _is_sudo_auth_error(err):
            raise RuntimeError(f"{_SUDO_HINT} {err}")
        if not out and err:
            raise RuntimeError(err)
        return {"raw": out or err, "active": "Status: active" in out}
    finally:
        client.close()


def modify_ufw_rule(
    host: str,
    username: str,
    action: str,
    port: int,
    protocol: str = "tcp",
    ssh_port: int = 22,
    key_path: str | None = None,
) -> dict:
    if action not in {"allow", "deny", "delete"}:
        raise ValueError("Action must be allow, deny, or delete")
    prefix = "delete allow" if action == "delete" else action
    cmd = _ufw_cmd(username, f"{prefix} {int(port)}/{protocol}")
    client = _ssh_client(host, username, ssh_port, key_path)
    try:
        _, stdout, stderr = client.exec_command(cmd, timeout=15)
        out = stdout.read().decode().strip()
        err = stderr.read().decode().strip()
        if _is_sudo_auth_error(err):
            raise RuntimeError(f"{_SUDO_HINT} {err}")
        if err and "Rule" not in out:
            raise RuntimeError(err)
        return {"command": cmd, "output": out or "ok"}
    finally:
        client.close()


def _ec2_client():
    return boto3.client("ec2", region_name=settings.AWS_REGION)


def list_security_group_rules(group_id: str) -> dict:
    ec2 = _ec2_client()
    resp = ec2.describe_security_groups(GroupIds=[group_id])
    sg = resp["SecurityGroups"][0]
    ingress = []
    for perm in sg.get("IpPermissions", []):
        proto = perm.get("IpProtocol", "-1")
        from_port = perm.get("FromPort")
        to_port = perm.get("ToPort")
        cidrs = [r.get("CidrIp") for r in perm.get("IpRanges", []) if r.get("CidrIp")]
        ingress.append(
            {
                "protocol": proto,
                "from_port": from_port,
                "to_port": to_port,
                "cidrs": cidrs,
            }
        )
    return {"group_id": group_id, "group_name": sg.get("GroupName"), "ingress": ingress}


def authorize_security_group_ingress(group_id: str, port: int, cidr: str, protocol: str = "tcp") -> dict:
    ec2 = _ec2_client()
    ec2.authorize_security_group_ingress(
        GroupId=group_id,
        IpPermissions=[
            {
                "IpProtocol": protocol,
                "FromPort": int(port),
                "ToPort": int(port),
                "IpRanges": [{"CidrIp": cidr, "Description": "Added via DocBridge"}],
            }
        ],
    )
    return {"group_id": group_id, "port": port, "cidr": cidr, "protocol": protocol, "status": "authorized"}


def revoke_security_group_ingress(group_id: str, port: int, cidr: str, protocol: str = "tcp") -> dict:
    ec2 = _ec2_client()
    ec2.revoke_security_group_ingress(
        GroupId=group_id,
        IpPermissions=[
            {
                "IpProtocol": protocol,
                "FromPort": int(port),
                "ToPort": int(port),
                "IpRanges": [{"CidrIp": cidr}],
            }
        ],
    )
    return {"group_id": group_id, "port": port, "cidr": cidr, "protocol": protocol, "status": "revoked"}

