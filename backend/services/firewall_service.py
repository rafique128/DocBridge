"""Firewall helpers for the Firewall page.

UFW rules that DocBridge needs on a managed server:

- 22/tcp: SSH. DocBridge runs UFW commands over SSH. Jenkins deploys over SSH.
- 8080/tcp: Jenkins. DocBridge starts pipelines and reads logs on this port.
- 8000/tcp: the deployed container. Jenkins and DocBridge test /health here.

UFW blocks incoming traffic by default when it is enabled. A new server must
allow 22/tcp before UFW is enabled, or the SSH session is lost. DocBridge only
runs allow, deny, and delete on single ports. It does not enable UFW. Enable
UFW on the server after the rules above exist.

The SSH user needs passwordless sudo for ufw, for example:
    <user> ALL=(root) NOPASSWD: /usr/sbin/ufw
in /etc/sudoers.d/docbridge. Root SSH users do not need this rule.
"""

import os
import re

import boto3
import paramiko
from config import settings

# Ports DocBridge needs. UFW delete is blocked for these ports.
PROTECTED_UFW_PORTS = {22, 8080, 8000}

_IP_RE = re.compile(r"^(\d{1,3}\.){3}\d{1,3}(/\d{1,2})?$")
_RULE_RE = re.compile(r"^\[\s*(\d+)\]\s+(.+?)\s+(ALLOW|DENY|REJECT)(?:\s+(IN|OUT|FWD))?\s+(.+)$")
_PORT_RE = re.compile(r"^(\d+)(?:/(tcp|udp))?")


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


def _rule_port(to_field: str) -> int | None:
    clean = to_field.replace("(v6)", "").strip()
    match = _PORT_RE.match(clean)
    if match:
        return int(match.group(1))
    if clean.lower() == "openssh":
        return 22
    if clean.lower() == "ssh":
        return 22
    return None


def _parse_ufw_rules(raw: str, protected_ports: set[int]) -> list[dict]:
    rules = []
    for line in raw.splitlines():
        match = _RULE_RE.match(line.strip())
        if not match:
            continue
        num, to_field, action, direction, from_field = match.groups()
        port = _rule_port(to_field)
        rules.append(
            {
                "num": int(num),
                "to": to_field,
                "port": port,
                "action": action,
                "direction": direction or "IN",
                "from": from_field,
                "v6": "(v6)" in to_field or "(v6)" in from_field,
                "protected": port in protected_ports,
            }
        )
    return rules


def get_ufw_status(
    host: str,
    username: str,
    port: int = 22,
    key_path: str | None = None,
    ssh_port: int = 22,
) -> dict:
    cmd = _ufw_cmd(username, "status numbered")
    protected_ports = set(PROTECTED_UFW_PORTS) | {int(ssh_port)}
    client = _ssh_client(host, username, port, key_path)
    try:
        _, stdout, stderr = client.exec_command(cmd, timeout=10)
        out = stdout.read().decode().strip()
        err = stderr.read().decode().strip()
        if _is_sudo_auth_error(err):
            raise RuntimeError(f"{_SUDO_HINT} {err}")
        if not out and err:
            raise RuntimeError(err)
        active = "Status: active" in out
        return {
            "raw": out or err,
            "active": active,
            "protected_ports": sorted(protected_ports),
            "rules": _parse_ufw_rules(out, protected_ports) if active else [],
        }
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
    from_ip: str | None = None,
) -> dict:
    """Apply allow or deny on one port, or delete one rule.

    Optional from_ip limits the rule to a source IP or CIDR.
    Deleting a port that DocBridge needs (22, 8080, 8000) is blocked.
    """
    if action not in {"allow", "deny", "delete"}:
        raise ValueError("Action must be allow, deny, or delete")
    port = int(port)
    if port < 1 or port > 65535:
        raise ValueError("Port must be between 1 and 65535")
    protocol = (protocol or "tcp").lower()
    if protocol not in {"tcp", "udp"}:
        raise ValueError("Protocol must be tcp or udp")

    from_ip = (from_ip or "").strip() or None
    if from_ip and not _IP_RE.match(from_ip):
        raise ValueError("Source IP must be an IPv4 address or CIDR, for example 10.0.0.5 or 10.0.0.0/24")

    protected_ports = set(PROTECTED_UFW_PORTS) | {int(ssh_port)}
    if action == "delete" and port in protected_ports:
        raise ValueError(
            f"Port {port} is protected. DocBridge needs it for SSH, Jenkins, or app health checks."
        )

    if action == "delete":
        if from_ip:
            args = f"delete allow from {from_ip} to any port {port} proto {protocol}"
        else:
            args = f"delete allow {port}/{protocol}"
    else:
        if from_ip:
            args = f"{action} from {from_ip} to any port {port} proto {protocol}"
        else:
            args = f"{action} {port}/{protocol}"

    cmd = _ufw_cmd(username, args)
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


def edit_security_group_ingress(
    group_id: str,
    old_port: int,
    old_cidr: str,
    old_protocol: str,
    new_port: int,
    new_cidr: str,
    new_protocol: str,
) -> dict:
    """Replace one AWS inbound rule with new values."""
    revoke_security_group_ingress(group_id, old_port, old_cidr, old_protocol)
    result = authorize_security_group_ingress(group_id, new_port, new_cidr, new_protocol)
    result["status"] = "updated"
    return result
