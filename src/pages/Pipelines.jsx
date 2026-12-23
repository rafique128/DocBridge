import { useEffect, useState } from "react";
import Layout from "../components/Layout";
import { pipelinesApi, serversApi } from "../services/api";

const INITIAL_FORM = {
  name: "",
  jenkins_job_name: "",
  target_cloud: "private",
  server_id: "",
  repo_url: "https://github.com/rafique128/DocBridge.git",
  create_in_jenkins: false,
};

function getError(err, fallback) {
  const detail = err.response?.data?.detail;
  if (typeof detail === "string") return detail;
  if (detail) return JSON.stringify(detail);
  return err.message || fallback;
}

export default function Pipelines() {
  const [pipelines, setPipelines] = useState([]);
  const [servers, setServers] = useState([]);
  const [jenkins, setJenkins] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [runningId, setRunningId] = useState(null);
  const [log, setLog] = useState(null);
  const [logLoading, setLogLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function fetchAll() {
    try {
      const [pRes, sRes, jRes] = await Promise.all([
        pipelinesApi.list(),
        serversApi.list(),
        pipelinesApi.jenkinsStatus(),
      ]);
      setPipelines(Array.isArray(pRes.data) ? pRes.data : []);
      setServers(Array.isArray(sRes.data) ? sRes.data : []);
      setJenkins(jRes.data);
      setError("");
    } catch (err) {
      setError(getError(err, "Failed to load pipelines."));
    } finally {
      setLoading(false);
    }
  }

  function loadAll() {
    setLoading(true);
    setError("");
    fetchAll();
  }

  useEffect(() => {
    let cancelled = false;
    Promise.all([pipelinesApi.list(), serversApi.list(), pipelinesApi.jenkinsStatus()])
      .then(([pRes, sRes, jRes]) => {
        if (cancelled) return;
        setPipelines(Array.isArray(pRes.data) ? pRes.data : []);
        setServers(Array.isArray(sRes.data) ? sRes.data : []);
        setJenkins(jRes.data);
        setLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(getError(err, "Failed to load pipelines."));
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  function updateField(field, value) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  async function handleCreate(e) {
    e.preventDefault();
    setSubmitting(true);
    setError("");
    setNotice("");
    const payload = {
      name: form.name.trim(),
      jenkins_job_name: form.jenkins_job_name.trim(),
      target_cloud: form.target_cloud,
      server_id: form.server_id ? Number(form.server_id) : null,
      repo_url: form.repo_url.trim(),
      create_in_jenkins: form.create_in_jenkins,
    };
    try {
      await pipelinesApi.create(payload);
      setForm(INITIAL_FORM);
      setNotice(`Created pipeline "${payload.name}".`);
      await loadAll();
    } catch (err) {
      setError(getError(err, "Failed to create pipeline."));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRun(pipeline) {
    setRunningId(pipeline.id);
    setError("");
    setNotice("");
    try {
      await pipelinesApi.run(pipeline.id);
      setNotice(`Triggered build for "${pipeline.jenkins_job_name}".`);
      await loadAll();
    } catch (err) {
      setError(getError(err, "Failed to trigger build."));
    } finally {
      setRunningId(null);
    }
  }

  async function openLogs(pipeline) {
    setLogLoading(true);
    setError("");
    try {
      const res = await pipelinesApi.logs(pipeline.id, 0);
      const data = res.data || {};
      setLog({
        pipelineId: pipeline.id,
        name: pipeline.jenkins_job_name,
        text: data.text || "",
        start: data.start ?? 0,
        more: Boolean(data.more_data),
      });
    } catch (err) {
      setError(getError(err, "Failed to load logs."));
    } finally {
      setLogLoading(false);
    }
  }

  async function refreshLogs() {
    if (!log) return;
    setLogLoading(true);
    setError("");
    try {
      const res = await pipelinesApi.logs(log.pipelineId, log.start);
      const data = res.data || {};
      setLog({
        ...log,
        text: log.text + (data.text || ""),
        start: data.start ?? log.start,
        more: Boolean(data.more_data),
      });
    } catch (err) {
      setError(getError(err, "Failed to refresh logs."));
    } finally {
      setLogLoading(false);
    }
  }

  return (
    <Layout>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-semibold">Pipelines</h1>
          <p className="text-sm text-slate-400">
            Create Jenkins pipelines, trigger builds, and read build logs.
          </p>
        </div>
        <button
          type="button"
          onClick={loadAll}
          className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm hover:bg-slate-800"
        >
          Refresh
        </button>
      </div>

      {error && (
        <div className="mb-4 rounded-lg border border-rose-500/40 bg-rose-950/40 px-4 py-3 text-sm text-rose-200">
          {error}
        </div>
      )}
      {notice && (
        <div className="mb-4 rounded-lg border border-emerald-500/40 bg-emerald-950/40 px-4 py-3 text-sm text-emerald-200">
          {notice}
        </div>
      )}

      <div className="mb-6 rounded-xl border border-slate-800 bg-slate-900 p-4">
        <div className="text-sm text-slate-400">Jenkins Status</div>
        <div className="text-lg font-medium mt-1">
          {jenkins
            ? jenkins.connected
              ? `Connected (${jenkins.mode}, ${jenkins.jobs} jobs)`
              : `Not connected: ${jenkins.error || "unknown error"}`
            : "Loading..."}
        </div>
      </div>

      <form
        onSubmit={handleCreate}
        className="mb-6 rounded-xl border border-slate-800 bg-slate-900 p-4 grid grid-cols-1 md:grid-cols-3 gap-3"
      >
        <input
          type="text"
          required
          placeholder="Pipeline name"
          value={form.name}
          onChange={(e) => updateField("name", e.target.value)}
          className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
        />
        <input
          type="text"
          required
          placeholder="Jenkins job name"
          value={form.jenkins_job_name}
          onChange={(e) => updateField("jenkins_job_name", e.target.value)}
          className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
        />
        <select
          value={form.target_cloud}
          onChange={(e) => updateField("target_cloud", e.target.value)}
          className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
        >
          <option value="private">Private cloud</option>
          <option value="public">Public cloud</option>
        </select>
        <select
          value={form.server_id}
          onChange={(e) => updateField("server_id", e.target.value)}
          className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
        >
          <option value="">No server</option>
          {servers.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name} ({s.ip_address})
            </option>
          ))}
        </select>
        <input
          type="text"
          required
          placeholder="Repository URL"
          value={form.repo_url}
          onChange={(e) => updateField("repo_url", e.target.value)}
          className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm md:col-span-2"
        />
        <label className="flex items-center gap-2 text-sm text-slate-300">
          <input
            type="checkbox"
            checked={form.create_in_jenkins}
            onChange={(e) => updateField("create_in_jenkins", e.target.checked)}
          />
          Create job in Jenkins
        </label>
        <div className="md:col-span-2 flex justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-500 disabled:opacity-50"
          >
            {submitting ? "Creating..." : "Add Pipeline"}
          </button>
        </div>
      </form>

      <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-800 text-slate-400">
            <tr>
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Jenkins Job</th>
              <th className="px-4 py-3">Target</th>
              <th className="px-4 py-3">Jenkinsfile</th>
              <th className="px-4 py-3">Last Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800">
            {loading ? (
              <tr>
                <td colSpan="6" className="px-4 py-6 text-center text-slate-400">
                  Loading pipelines...
                </td>
              </tr>
            ) : pipelines.length === 0 ? (
              <tr>
                <td colSpan="6" className="px-4 py-6 text-center text-slate-400">
                  No pipelines yet.
                </td>
              </tr>
            ) : (
              pipelines.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-3 font-medium">{p.name}</td>
                  <td className="px-4 py-3 font-mono text-xs">{p.jenkins_job_name}</td>
                  <td className="px-4 py-3">{p.target_cloud}</td>
                  <td className="px-4 py-3 font-mono text-xs">{p.jenkinsfile_path}</td>
                  <td className="px-4 py-3">{p.last_status || "NOT_RUN"}</td>
                  <td className="px-4 py-3 text-right space-x-2">
                    <button
                      type="button"
                      disabled={runningId === p.id}
                      onClick={() => handleRun(p)}
                      className="rounded-lg bg-sky-600 px-3 py-1.5 text-xs text-white hover:bg-sky-500 disabled:opacity-50"
                    >
                      {runningId === p.id ? "Starting..." : "Run"}
                    </button>
                    <button
                      type="button"
                      disabled={logLoading}
                      onClick={() => openLogs(p)}
                      className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs hover:bg-slate-800 disabled:opacity-50"
                    >
                      Logs
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {log && (
        <div className="mt-6 rounded-xl border border-slate-800 bg-slate-900 p-4">
          <div className="flex items-center justify-between mb-3">
            <div className="text-sm text-slate-300">
              Console log: <span className="font-mono">{log.name}</span>
            </div>
            <div className="space-x-2">
              <button
                type="button"
                disabled={logLoading}
                onClick={refreshLogs}
                className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs hover:bg-slate-800 disabled:opacity-50"
              >
                {logLoading ? "Loading..." : "Refresh Logs"}
              </button>
              <button
                type="button"
                onClick={() => setLog(null)}
                className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs hover:bg-slate-800"
              >
                Close
              </button>
            </div>
          </div>
          <pre className="max-h-96 overflow-auto rounded-lg bg-slate-950 p-3 text-xs text-slate-200 whitespace-pre-wrap">
            {log.text || "(no log output yet)"}
          </pre>
        </div>
      )}
    </Layout>
  );
}
