import os
import paramiko

def test_ssh_connection(
    host: str,
    username: str,
    port: int = 22,
    key_path: str | None = None,
    timeout: int = 8,
) -> tuple[bool, str]:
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
            timeout=timeout,
            look_for_keys=key_path is None,
            allow_agent=key_path is None,
        )
        _, stdout, _ = client.exec_command("uname -s && hostname", timeout=timeout)
        output = stdout.read().decode().strip().replace("\n", " | ")
        return True, output or "Connected"
    except paramiko.SSHException as exc:
        return False, f"SSH error (check known_hosts/key): {exc}"
    except Exception as exc:
        return False, f"Connection failed: {exc}"
    finally:
        client.close()
