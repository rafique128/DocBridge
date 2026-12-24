import { useEffect, useState } from "react";
import Layout from "../components/Layout";
import { containersApi, serversApi } from "../services/api";

function getError(err, fallback) {
  const detail = err.response?.data?.detail;
  if (typeof detail === "string") return detail;
  if (detail) return JSON.stringify(detail);
  return err.message || fallback;
}

export default function Containers() {
  const [servers, setServers] = useState([]);
  const [serverId, setServerId] = useState("");
  const [containers, setContainers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actingId, setActingId] = useState(null);
  const [menuId, setMenuId] = useState(null);
  const [selected, setSelected] = useState(null);
  const [logs, setLogs] = useState(null);
  const [logsLoading, setLogsLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    serversApi
      .list()
      .then((res) => {
        const rows = Array.isArray(res.data) ? res.data : [];
        setServers(rows);
        if (rows.length > 0) setServerId(String(rows[0].id));
      })
      .catch((err) => setError(getError(err, "Failed to load servers.")));
  }, []);

  async function loadContainers(id) {
    if (!id) return;
    try {
      const res = await containersApi.list(id);
      const data = res.data || {};
      setContainers(Array.isArray(data.containers) ? data.containers : []);
      setError("");
    } catch (err) {
      setContainers([]);
      setError(getError(err, "Failed to load containers."));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!serverId) return;
    let cancelled = false;
    containersApi
      .list(serverId)
      .then((res) => {
        if (cancelled) return;
        const data = res.data || {};
        setContainers(Array.isArray(data.containers) ? data.containers : []);
        setError("");
      })
      .catch((err) => {
        if (cancelled) return;
        setContainers([]);
        setError(getError(err, "Failed to load containers."));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [serverId]);

  useEffect(() => {
    if (!menuId) return undefined;
    const close = () => setMenuId(null);
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, [menuId]);

  async function handleAction(container, action) {
    if (action === "delete" && !window.confirm(`Delete container "${container.name}"?`)) {
      return;
    }
    setActingId(container.id);
    setError("");
    setNotice("");
    try {
      await containersApi.action(serverId, container.id, action);
      setNotice(`${action} sent for "${container.name}".`);
      if (action === "delete") {
        if (selected?.id === container.id) setSelected(null);
        if (logs?.containerId === container.id) setLogs(null);
      }
      await loadContainers(serverId);
    } catch (err) {
      setError(getError(err, `Failed to ${action} container.`));
    } finally {
      setActingId(null);
    }
  }

  async function handleLogs(container) {
    setLogsLoading(true);
    setError("");
    try {
      const res = await containersApi.logs(serverId, container.id);
      const data = res.data || {};
      setLogs({ containerId: container.id, name: container.name, text: data.logs || "" });
    } catch (err) {
      setError(getError(err, "Failed to load container logs."));
    } finally {
      setLogsLoading(false);
    }
  }

  return (
    <Layout>
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Containers</h1>
          <p className="text-sm text-slate-400">
            List Docker containers on a server. View details and logs, start, stop, restart, or
            delete unprotected containers.
          </p>
        </div>
        <button
          type="button"
          disabled={!serverId || loading}
          onClick={() => {
            setLoading(true);
            setError("");
            loadContainers(serverId);
          }}
          className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm hover:bg-slate-800 disabled:opacity-50"
        >
          Refresh
        </button>
      </div>

      <div className="mb-6 flex items-center gap-3">
        <label className="text-sm text-slate-400" htmlFor="container-server">
          Server
        </label>
        <select
          id="container-server"
          value={serverId}
          onChange={(e) => {
            setServerId(e.target.value);
            setLoading(true);
            setError("");
            setNotice("");
            setSelected(null);
            setLogs(null);
            setMenuId(null);
          }}
          className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
        >
          {servers.length === 0 && <option value="">No servers registered</option>}
          {servers.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name} ({s.ip_address})
            </option>
          ))}
        </select>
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

      <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-800 text-slate-400">
            <tr>
              <th className="px-4 py-3">ID</th>
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Image</th>
              <th className="px-4 py-3">State</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Ports</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800">
            {loading ? (
              <tr>
                <td colSpan="7" className="px-4 py-6 text-center text-slate-400">
                  Loading containers...
                </td>
              </tr>
            ) : containers.length === 0 ? (
              <tr>
                <td colSpan="7" className="px-4 py-6 text-center text-slate-400">
                  {serverId ? "No containers found." : "Select a server to view containers."}
                </td>
              </tr>
            ) : (
              containers.map((c) => (
                <tr key={c.id}>
                  <td className="px-4 py-3 font-mono text-xs">{c.id}</td>
                  <td className="px-4 py-3 font-medium">
                    {c.name || "-"}
                    {c.protected && (
                      <span
                        title="Protected containers cannot be deleted from DocBridge."
                        className="ml-2 rounded bg-amber-950 px-2 py-0.5 text-xs text-amber-300"
                      >
                        protected
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs">{c.image || "-"}</td>
                  <td className="px-4 py-3">{c.state || "-"}</td>
                  <td className="px-4 py-3">{c.status || "-"}</td>
                  <td className="px-4 py-3 font-mono text-xs">{c.ports || "-"}</td>
                  <td className="px-4 py-3 text-right">
                    <div
                      className="relative inline-block text-left"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        disabled={actingId === c.id}
                        onClick={() => setMenuId(menuId === c.id ? null : c.id)}
                        aria-haspopup="menu"
                        aria-expanded={menuId === c.id}
                        className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs hover:bg-slate-800 disabled:opacity-50"
                      >
                        {actingId === c.id ? "Working..." : "Actions"}
                      </button>
                      {menuId === c.id && (
                        <div
                          role="menu"
                          aria-label={`Actions for ${c.name || c.id}`}
                          className="absolute right-0 z-20 mt-1 w-36 overflow-hidden rounded-lg border border-slate-700 bg-slate-900 py-1 text-left shadow-lg"
                        >
                          {[
                            { label: "Start", run: () => handleAction(c, "start") },
                            { label: "Stop", run: () => handleAction(c, "stop") },
                            { label: "Restart", run: () => handleAction(c, "restart") },
                            { label: "Details", run: () => setSelected(c) },
                            { label: "Logs", run: () => handleLogs(c), disabled: logsLoading },
                            {
                              label: "Delete",
                              run: () => handleAction(c, "delete"),
                              disabled: actingId === c.id || c.protected,
                              danger: true,
                              title: c.protected
                                ? "Protected container: deletion is blocked"
                                : "Delete this container",
                            },
                          ].map((item) => (
                            <button
                              key={item.label}
                              type="button"
                              role="menuitem"
                              disabled={item.disabled}
                              title={item.title}
                              onClick={() => {
                                setMenuId(null);
                                item.run();
                              }}
                              className={`block w-full px-3 py-1.5 text-left text-xs disabled:opacity-40 ${
                                item.danger
                                  ? "text-rose-300 hover:bg-rose-950 disabled:hover:bg-transparent"
                                  : "hover:bg-slate-800"
                              }`}
                            >
                              {item.label}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {selected && (
        <div className="mt-6 rounded-xl border border-slate-800 bg-slate-900 p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-lg font-medium">
              Container details: <span className="font-mono">{selected.name}</span>
            </h2>
            <button
              type="button"
              onClick={() => setSelected(null)}
              className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs hover:bg-slate-800"
            >
              Close
            </button>
          </div>
          <dl className="grid grid-cols-1 md:grid-cols-3 gap-3 text-sm">
            <div>
              <dt className="text-slate-400">ID</dt>
              <dd className="font-mono text-xs mt-1">{selected.id}</dd>
            </div>
            <div>
              <dt className="text-slate-400">Image</dt>
              <dd className="font-mono text-xs mt-1">{selected.image || "-"}</dd>
            </div>
            <div>
              <dt className="text-slate-400">State</dt>
              <dd className="mt-1">{selected.state || "-"}</dd>
            </div>
            <div>
              <dt className="text-slate-400">Status</dt>
              <dd className="mt-1">{selected.status || "-"}</dd>
            </div>
            <div>
              <dt className="text-slate-400">Ports</dt>
              <dd className="font-mono text-xs mt-1">{selected.ports || "-"}</dd>
            </div>
            <div>
              <dt className="text-slate-400">Protection</dt>
              <dd className="mt-1">
                {selected.protected ? "Protected. Delete is blocked." : "Not protected."}
              </dd>
            </div>
          </dl>
        </div>
      )}

      {logs && (
        <div className="mt-6 rounded-xl border border-slate-800 bg-slate-900 p-4">
          <div className="flex items-center justify-between mb-3">
            <div className="text-sm text-slate-300">
              Logs: <span className="font-mono">{logs.name}</span>
            </div>
            <div className="space-x-2">
              <button
                type="button"
                disabled={logsLoading}
                onClick={() => {
                  const container = containers.find((c) => c.id === logs.containerId);
                  if (container) handleLogs(container);
                }}
                className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs hover:bg-slate-800 disabled:opacity-50"
              >
                Refresh Logs
              </button>
              <button
                type="button"
                onClick={() => setLogs(null)}
                className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs hover:bg-slate-800"
              >
                Close
              </button>
            </div>
          </div>
          <pre className="max-h-80 overflow-auto rounded-lg bg-slate-950 p-3 text-xs text-slate-200 whitespace-pre-wrap">
            {logs.text || "(no log output)"}
          </pre>
        </div>
      )}
    </Layout>
  );
}
