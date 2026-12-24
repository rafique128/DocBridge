import { useEffect, useRef, useState } from "react";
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

const LOG_POLL_MS = 3000;

function getError(err, fallback) {
  const detail = err.response?.data?.detail;
  if (typeof detail === "string") return detail;
  if (detail) return JSON.stringify(detail);
  return err.message || fallback;
}

function statusClass(status) {
  switch (status) {
    case "SUCCESS":
      return "rounded bg-emerald-950 px-2 py-1 text-xs text-emerald-300";
    case "FAILURE":
    case "FAILED":
      return "rounded bg-rose-950 px-2 py-1 text-xs text-rose-300";
    case "RUNNING":
    case "QUEUED":
      return "rounded bg-amber-950 px-2 py-1 text-xs text-amber-300";
    default:
      return "rounded bg-slate-800 px-2 py-1 text-xs text-slate-300";
  }
}

function StatusBadge({ status }) {
  return <span className={statusClass(status)}>{status || "NOT_RUN"}</span>;
}

export default function Pipelines() {
  const [pipelines, setPipelines] = useState([]);
  const [servers, setServers] = useState([]);
  const [jenkins, setJenkins] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [editingId, setEditingId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [runningId, setRunningId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [log, setLog] = useState(null);
  const [logLoading, setLogLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const logRef = useRef(null);
  const logPipelineId = log?.pipelineId ?? null;

  useEffect(() => {
    logRef.current = log;
  }, [log]);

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

  // Poll the open log and the pipeline status while the log panel is visible.
  useEffect(() => {
    if (!logPipelineId) return;
    const timer = setInterval(async () => {
      const current = logRef.current;
      if (!current || current.pipelineId !== logPipelineId) return;
      try {
        const res = await pipelinesApi.logs(logPipelineId, current.start);
        const data = res.data || {};
        setLog((prev) =>
          prev && prev.pipelineId === logPipelineId
            ? {
                ...prev,
                text: prev.text + (data.text || ""),
                start: data.start ?? prev.start,
                more: Boolean(data.more_data),
              }
            : prev
        );
        const st = await pipelinesApi.status(logPipelineId);
        const s = st.data || {};
        setPipelines((prev) =>
          prev.map((p) =>
            p.id === logPipelineId
              ? { ...p, last_build_number: s.last_build_number, last_status: s.last_status }
              : p
          )
        );
      } catch {
        // The next poll tries again.
      }
    }, LOG_POLL_MS);
    return () => clearInterval(timer);
  }, [logPipelineId]);

  function updateField(field, value) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  function handleEdit(pipeline) {
    setEditingId(pipeline.id);
    setForm({
      name: pipeline.name || "",
      jenkins_job_name: pipeline.jenkins_job_name || "",
      target_cloud: pipeline.target_cloud || "private",
      server_id: pipeline.server_id ? String(pipeline.server_id) : "",
      repo_url: INITIAL_FORM.repo_url,
      create_in_jenkins: false,
    });
    setError("");
    setNotice("");
  }

  function handleCancelEdit() {
    setEditingId(null);
    setForm(INITIAL_FORM);
    setError("");
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    setError("");
    setNotice("");
    const base = {
      name: form.name.trim(),
      jenkins_job_name: form.jenkins_job_name.trim(),
      target_cloud: form.target_cloud,
      server_id: form.server_id ? Number(form.server_id) : null,
    };
    try {
      if (editingId) {
        await pipelinesApi.update(editingId, base);
        setNotice(`Updated pipeline "${base.name}".`);
      } else {
        await pipelinesApi.create({
          ...base,
          repo_url: form.repo_url.trim(),
          create_in_jenkins: form.create_in_jenkins,
        });
        setNotice(`Created pipeline "${base.name}".`);
      }
      setEditingId(null);
      setForm(INITIAL_FORM);
      await loadAll();
    } catch (err) {
      setError(getError(err, editingId ? "Failed to update pipeline." : "Failed to create pipeline."));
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

  async function handleDelete(pipeline) {
    if (!window.confirm(`Delete pipeline "${pipeline.name}" and its Jenkins job?`)) return;
    setDeletingId(pipeline.id);
    setError("");
    setNotice("");
    try {
      const res = await pipelinesApi.remove(pipeline.id);
      const data = res.data || {};
      if (editingId === pipeline.id) {
        setEditingId(null);
        setForm(INITIAL_FORM);
      }
      if (log?.pipelineId === pipeline.id) setLog(null);
      setNotice(
        data.jenkins_job_deleted
          ? `Deleted pipeline "${pipeline.name}" and Jenkins job "${pipeline.jenkins_job_name}".`
          : `Deleted pipeline "${pipeline.name}". The Jenkins job was not found.`
      );
      await loadAll();
    } catch (err) {
      setError(getError(err, "Failed to delete pipeline."));
    } finally {
      setDeletingId(null);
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

  async function copyLogs() {
    if (!log) return;
    try {
      await navigator.clipboard.writeText(log.text || "");
      setNotice("Console log copied to clipboard.");
    } catch {
      setError("Could not copy logs. Select the text and copy it by hand.");
    }
  }

  return (
    <Layout>
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Pipelines</h1>
          <p className="text-sm text-slate-400">
            Create Jenkins pipelines, trigger builds, and read live build logs.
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
        onSubmit={handleSubmit}
        className="mb-6 rounded-xl border border-slate-800 bg-slate-900 p-4 grid grid-cols-1 md:grid-cols-3 gap-3"
      >
        {editingId && (
          <div className="md:col-span-3 text-sm text-amber-300">
            Editing pipeline #{editingId}. Change the values and click Save Changes.
          </div>
        )}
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
        {!editingId && (
          <>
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
          </>
        )}
        <div className="md:col-span-3 flex justify-end gap-2">
          {editingId && (
            <button
              type="button"
              onClick={handleCancelEdit}
              className="rounded-lg border border-slate-700 px-4 py-2 text-sm hover:bg-slate-800"
            >
              Cancel
            </button>
          )}
          <button
            type="submit"
            disabled={submitting}
            className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-500 disabled:opacity-50"
          >
            {submitting
              ? editingId
                ? "Saving..."
                : "Creating..."
              : editingId
                ? "Save Changes"
                : "Add Pipeline"}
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
              <th className="px-4 py-3">Build #</th>
              <th className="px-4 py-3">Last Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800">
            {loading ? (
              <tr>
                <td colSpan="7" className="px-4 py-6 text-center text-slate-400">
                  Loading pipelines...
                </td>
              </tr>
            ) : pipelines.length === 0 ? (
              <tr>
                <td colSpan="7" className="px-4 py-6 text-center text-slate-400">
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
                  <td className="px-4 py-3">{p.last_build_number ?? "-"}</td>
                  <td className="px-4 py-3">
                    <StatusBadge status={p.last_status} />
                  </td>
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
                    <button
                      type="button"
                      onClick={() => handleEdit(p)}
                      className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs hover:bg-slate-800"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      disabled={deletingId === p.id}
                      onClick={() => handleDelete(p)}
                      className="rounded-lg border border-rose-700 px-3 py-1.5 text-xs text-rose-300 hover:bg-rose-950 disabled:opacity-50"
                    >
                      {deletingId === p.id ? "Deleting..." : "Delete"}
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
              <span className="ml-2 text-xs text-slate-500">Auto-refreshes every 3s</span>
            </div>
            <div className="space-x-2">
              <button
                type="button"
                onClick={copyLogs}
                className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs hover:bg-slate-800"
              >
                Copy Logs
              </button>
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
