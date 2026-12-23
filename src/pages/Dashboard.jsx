import { useEffect, useState } from "react";
import Layout from "../components/Layout";
import { pipelinesApi, serversApi } from "../services/api";

export default function Dashboard() {
const [jenkins, setJenkins] = useState(null);
const [servers, setServers] = useState([]);
const [error, setError] = useState("");

useEffect(() => {
Promise.all([pipelinesApi.jenkinsStatus(), serversApi.list()])
  .then(([jRes, sRes]) => {
    setJenkins(jRes.data);
    setServers(Array.isArray(sRes.data) ? sRes.data : []);
  })
  .catch((err) => setError(err.response?.data?.detail || err.message || "Failed to load dashboard"));
}, []);

return (
<Layout>
  <h1 className="text-2xl font-semibold mb-4">DocBridge Dashboard</h1>
  {error && <p className="text-rose-400 mb-4">{error}</p>}
  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
    <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
      <div className="text-sm text-slate-400">Jenkins Status</div>
      <div className="text-xl font-medium mt-1">
        {jenkins ? `${jenkins.mode} (${jenkins.jobs} jobs)` : "Loading..."}
      </div>
    </div>
    <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
      <div className="text-sm text-slate-400">Registered Servers</div>
      <div className="text-xl font-medium mt-1">{servers.length}</div>
    </div>
  </div>
</Layout>
);
}

