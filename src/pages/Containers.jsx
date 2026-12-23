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

  async function handleAction(container, action) {
    setActingId(container.id);
    setError("");
    setNotice("");
    try {
      await containersApi.action(serverId, container.id, action);
      setNotice(`${action} sent for "${container.name}".`);
      await loadContainers(serverId);
    } catch (err) {
      setError(getError(err, `Failed to ${action} container.`));
    } finally {
      setActingId(null);
    }
  }

  return (
    <Layout>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-semibold">Containers</h1>
          <p className="text-sm text-slate-400">
            List Docker containers on a server and start, stop, or restart them.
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
                  <td className="px-4 py-3 font-medium">{c.name || "-"}</td>
                  <td className="px-4 py-3 font-mono text-xs">{c.image || "-"}</td>
                  <td className="px-4 py-3">{c.state || "-"}</td>
                  <td className="px-4 py-3">{c.status || "-"}</td>
                  <td className="px-4 py-3 font-mono text-xs">{c.ports || "-"}</td>
                  <td className="px-4 py-3 text-right space-x-2">
                    {["start", "stop", "restart"].map((action) => (
                      <button
                        key={action}
                        type="button"
                        disabled={actingId === c.id}
                        onClick={() => handleAction(c, action)}
                        className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs capitalize hover:bg-slate-800 disabled:opacity-50"
                      >
                        {actingId === c.id ? "..." : action}
                      </button>
                    ))}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </Layout>
  );
}
