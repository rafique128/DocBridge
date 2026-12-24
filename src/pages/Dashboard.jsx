import { useEffect, useState } from "react";
import Layout from "../components/Layout";
import { pipelinesApi, serversApi } from "../services/api";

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

export default function Dashboard() {
  const [jenkins, setJenkins] = useState(null);
  const [servers, setServers] = useState([]);
  const [pipelines, setPipelines] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([pipelinesApi.jenkinsStatus(), serversApi.list(), pipelinesApi.list()])
      .then(([jRes, sRes, pRes]) => {
        setJenkins(jRes.data);
        setServers(Array.isArray(sRes.data) ? sRes.data : []);
        setPipelines(Array.isArray(pRes.data) ? pRes.data : []);
      })
      .catch(
        (err) =>
          setError(err.response?.data?.detail || err.message || "Failed to load dashboard")
      );
  }, []);

  const publicServers = servers.filter((s) => s.cloud_type === "public");
  const privateServers = servers.filter((s) => s.cloud_type === "private");

  return (
    <Layout>
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Dashboard</h1>
          <p className="text-sm text-slate-400">
            Infrastructure overview for servers, Jenkins, and deployment pipelines.
          </p>
        </div>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm hover:bg-slate-800"
        >
          Refresh
        </button>
      </div>

      {error && <p className="text-rose-400 mb-4">{error}</p>}

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
          <div className="text-sm text-slate-400">Total Servers</div>
          <div className="text-2xl font-medium mt-1">{servers.length}</div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
          <div className="text-sm text-slate-400">Public Cloud Servers</div>
          <div className="text-2xl font-medium mt-1">{publicServers.length}</div>
          <div className="text-xs text-slate-500 mt-1">
            {publicServers.map((s) => s.name).join(", ") || "None"}
          </div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
          <div className="text-sm text-slate-400">Private Cloud Servers</div>
          <div className="text-2xl font-medium mt-1">{privateServers.length}</div>
          <div className="text-xs text-slate-500 mt-1">
            {privateServers.map((s) => s.name).join(", ") || "None"}
          </div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
          <div className="text-sm text-slate-400">Jenkins Connection</div>
          <div className="text-xl font-medium mt-1">
            {jenkins
              ? jenkins.connected
                ? `Connected (${jenkins.mode}, ${jenkins.jobs} jobs)`
                : `Not connected`
              : "Loading..."}
          </div>
          {jenkins && !jenkins.connected && (
            <div className="text-xs text-rose-300 mt-1 break-words">{jenkins.error}</div>
          )}
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
          <h2 className="text-lg font-medium mb-3">Deployment Pipelines</h2>
          {pipelines.length === 0 ? (
            <p className="text-sm text-slate-400">No pipelines yet.</p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-800 text-slate-400">
                <tr>
                  <th className="px-3 py-2">Pipeline</th>
                  <th className="px-3 py-2">Target</th>
                  <th className="px-3 py-2">Build</th>
                  <th className="px-3 py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {pipelines.map((p) => (
                  <tr key={p.id}>
                    <td className="px-3 py-2 font-medium">{p.name}</td>
                    <td className="px-3 py-2">{p.target_cloud}</td>
                    <td className="px-3 py-2">{p.last_build_number ?? "-"}</td>
                    <td className="px-3 py-2">
                      <StatusBadge status={p.last_status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
          <h2 className="text-lg font-medium mb-3">Registered Servers</h2>
          {servers.length === 0 ? (
            <p className="text-sm text-slate-400">No servers registered yet.</p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-800 text-slate-400">
                <tr>
                  <th className="px-3 py-2">Server</th>
                  <th className="px-3 py-2">Cloud</th>
                  <th className="px-3 py-2">Provider</th>
                  <th className="px-3 py-2">IP Address</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {servers.map((s) => (
                  <tr key={s.id}>
                    <td className="px-3 py-2 font-medium">{s.name}</td>
                    <td className="px-3 py-2 capitalize">{s.cloud_type}</td>
                    <td className="px-3 py-2">{s.provider}</td>
                    <td className="px-3 py-2 font-mono text-xs">{s.ip_address}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </Layout>
  );
}
