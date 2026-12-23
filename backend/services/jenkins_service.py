import requests
from config import settings


def _auth():
    if settings.JENKINS_USER and settings.JENKINS_API_TOKEN:
        return (settings.JENKINS_USER, settings.JENKINS_API_TOKEN)
    return None


def jenkins_status() -> dict:
    url = f"{settings.JENKINS_URL.rstrip('/')}/api/json"
    try:
        resp = requests.get(url, auth=_auth(), timeout=5)
        resp.raise_for_status()
        data = resp.json()
        return {"connected": True, "mode": data.get("mode"), "jobs": len(data.get("jobs", []))}
    except Exception as exc:
        return {"connected": False, "error": str(exc)}


def trigger_build(job_name: str) -> dict:
    url = f"{settings.JENKINS_URL.rstrip('/')}/job/{job_name}/build"
    resp = requests.post(url, auth=_auth(), timeout=10)
    resp.raise_for_status()
    return {"queued": True, "job": job_name, "queue_location": resp.headers.get("Location")}


def get_build_status(job_name: str, timeout: int = 3) -> dict:
    """Read the last build number, state and result for a Jenkins job."""
    url = f"{settings.JENKINS_URL.rstrip('/')}/job/{job_name}/lastBuild/api/json"
    try:
        resp = requests.get(
            url,
            params={"tree": "number,building,result"},
            auth=_auth(),
            timeout=timeout,
        )
    except Exception as exc:
        return {"connected": False, "error": str(exc)}
    if resp.status_code == 404:
        return {"connected": True, "number": None, "building": False, "result": None}
    try:
        resp.raise_for_status()
        data = resp.json()
    except Exception as exc:
        return {"connected": False, "error": str(exc)}
    return {
        "connected": True,
        "number": data.get("number"),
        "building": bool(data.get("building")),
        "result": data.get("result"),
    }


def delete_pipeline_job(job_name: str) -> dict:
    """Delete a Jenkins job. A missing job is not an error."""
    url = f"{settings.JENKINS_URL.rstrip('/')}/job/{job_name}/doDelete"
    resp = requests.post(url, auth=_auth(), timeout=10)
    if resp.status_code == 404:
        return {"deleted": False, "job": job_name, "detail": "Job not found in Jenkins"}
    resp.raise_for_status()
    return {"deleted": True, "job": job_name}


def get_console_text(job_name: str, build_number: int | str = "lastBuild", start: int = 0) -> dict:
    base = f"{settings.JENKINS_URL.rstrip('/')}/job/{job_name}/{build_number}"
    resp = requests.get(
        f"{base}/logText/progressiveText",
        params={"start": start},
        auth=_auth(),
        timeout=10,
    )
    resp.raise_for_status()
    more_data = resp.headers.get("X-More-Data", "false").lower() == "true"
    next_start = int(resp.headers.get("X-Text-Size", start))
    return {"text": resp.text, "start": next_start, "more_data": more_data}


def create_pipeline_job(job_name: str, repo_url: str, script_path: str, branch: str = "*/main") -> dict:
    xml = f"""<?xml version='1.1' encoding='UTF-8'?>
<flow-definition plugin="workflow-job">
  <definition class="org.jenkinsci.plugins.workflow.cps.CpsScmFlowDefinition" plugin="workflow-cps">
    <scm class="hudson.plugins.git.GitSCM" plugin="git">
      <userRemoteConfigs>
        <hudson.plugins.git.UserRemoteConfig>
          <url>{repo_url}</url>
        </hudson.plugins.git.UserRemoteConfig>
      </userRemoteConfigs>
      <branches>
        <hudson.plugins.git.BranchSpec>
          <name>{branch}</name>
        </hudson.plugins.git.BranchSpec>
      </branches>
    </scm>
    <scriptPath>{script_path}</scriptPath>
    <lightweight>true</lightweight>
  </definition>
</flow-definition>"""
    url = f"{settings.JENKINS_URL.rstrip('/')}/createItem"
    resp = requests.post(
        url,
        params={"name": job_name},
        data=xml.encode("utf-8"),
        headers={"Content-Type": "application/xml"},
        auth=_auth(),
        timeout=10,
    )
    resp.raise_for_status()
    return {"created": True, "job": job_name, "script_path": script_path}
