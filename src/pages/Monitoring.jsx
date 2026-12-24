import { useEffect, useState } from "react";
import Layout from "../components/Layout";
import { monitoringApi, serversApi } from "../services/api";

const AUTO_REFRESH_MS = 10000;

function getError(err, fallback) {
  const detail = err.response?.data?.detail;
  if (typeof detail === "string") return detail;
  if (detail) return JSON.stringify(detail);
  return err.message || fallback;
}

function MetricCard({ label, value, sub }) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
      <div className="text-sm text-slate-400">{label}</div>
      <div className="text-2xl font-medium mt-1">{value}</div>
      {sub && <div className="text-xs text-slate-500 mt-1">{sub}</div>}
    </div>
  );
}

export default function Monitoring() {
  const [servers, setServers] = useState([]);
  const [serverId, setServerId] = useState("");
  const [metrics, setMetrics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [error, setError] = useState("");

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

  async function loadMetrics(id) {
    if (!id) return;
    try {
      const res = await monitoringApi.metrics(id);
      setMetrics(res.data || null);
      setError("");
    } catch (err) {
      setMetrics(null);
      setError(getError(err, "Failed to collect server metrics."));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!serverId) return;
    let cancelled = false;
    monitoringApi
      .metrics(serverId)
      .then((res) => {
        if (cancelled) return;
        setMetrics(res.data || null);
        setError("");
      })
      .catch((err) => {
        if (cancelled) return;
        setMetrics(null);
        setError(getError(err, "Failed to collect server metrics."));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [serverId]);

  useEffect(() => {
    if (!serverId || !autoRefresh) return;
    const timer = setInterval(() => {
      monitoringApi
        .metrics(serverId)
        .then((res) => {
          setMetrics(res.data || null);
          setError("");
        })
        .catch((err) => {
          setError(getError(err, "Failed to collect server metrics."));
        });
    }, AUTO_REFRESH_MS);
    return () => clearInterval(timer);
  }, [serverId, autoRefresh]);

  return (
    <Layout>
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Monitoring</h1>
          <p className="text-sm text-slate-400">
            Live CPU, memory, disk, uptime, system, and Docker information for a server.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2 text-sm text-slate-300">
            <input
              type="checkbox"
              checked={autoRefresh}
              onChange={(e) => setAutoRefresh(e.target.checked)}
            />
            Auto-refresh (10s)
          </label>
          <button
            type="button"
            disabled={!serverId || loading}
            onClick={() => {
              setLoading(true);
              setError("");
              loadMetrics(serverId);
            }}
            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm hover:bg-slate-800 disabled:opacity-50"
          >
            {loading ? "Refreshing..." : "Refresh"}
          </button>
        </div>
      </div>

      <div className="mb-6 flex items-center gap-3">
        <label className="text-sm text-slate-400" htmlFor="monitoring-server">
          Server
        </label>
        <select
          id="monitoring-server"
          value={serverId}
          onChange={(e) => {
            setServerId(e.target.value);
            setLoading(true);
            setError("");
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

      {loading && !metrics ? (
        <p className="text-sm text-slate-400">Collecting metrics...</p>
      ) : metrics ? (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            <MetricCard label="CPU Usage" value={`${metrics.cpu_percent}%`} />
            <MetricCard
              label="Memory"
              value={`${metrics.memory.used_mb} / ${metrics.memory.total_mb} MB`}
            />
            <MetricCard
              label="Disk (/)"
              value={metrics.disk.use_percent}
              sub={`${metrics.disk.used} of ${metrics.disk.total} used`}
            />
            <MetricCard label="Uptime" value={metrics.uptime || "unknown"} />
          </div>
          <div className="mt-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            <MetricCard label="Hostname" value={metrics.hostname || "-"} />
            <MetricCard label="Operating System" value={metrics.os || "unknown"} />
            <MetricCard
              label="Docker"
              value={metrics.docker_version || "not available"}
              sub="Docker engine on the server"
            />
            <MetricCard
              label="Running Containers"
              value={metrics.running_containers ?? 0}
              sub="docker ps"
            />
          </div>
        </>
      ) : (
        <p className="text-sm text-slate-400">
          {serverId ? "No metrics available." : "Select a server to view metrics."}
        </p>
      )}
    </Layout>
  );
}
