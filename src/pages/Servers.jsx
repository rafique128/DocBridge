import { useEffect, useState } from "react";
import Layout from "../components/Layout";
import { serversApi } from "../services/api";

const INITIAL_FORM = {
  name: "",
  cloud_type: "private",
  provider: "VirtualBox",
  ip_address: "",
  ssh_username: "ubuntu",
  ssh_port: 22,
  ssh_key_path: "",
  aws_security_group_id: "",
};

function getError(err, fallback) {
  const detail = err.response?.data?.detail;
  if (typeof detail === "string") return detail;
  if (detail) return JSON.stringify(detail);
  return err.message || fallback;
}

export default function Servers() {
  const [servers, setServers] = useState([]);
  const [form, setForm] = useState(INITIAL_FORM);
  const [editingId, setEditingId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [testingId, setTestingId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [sshResults, setSshResults] = useState({});
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function loadServers() {
    try {
      const res = await serversApi.list();
      setServers(Array.isArray(res.data) ? res.data : []);
      setError("");
    } catch (err) {
      setError(getError(err, "Failed to load servers."));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    serversApi
      .list()
      .then((res) => {
        if (cancelled) return;
        setServers(Array.isArray(res.data) ? res.data : []);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(getError(err, "Failed to load servers."));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  function updateField(field, value) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  function handleEdit(server) {
    setEditingId(server.id);
    setForm({
      name: server.name || "",
      cloud_type: server.cloud_type || "private",
      provider: server.provider || "VirtualBox",
      ip_address: server.ip_address || "",
      ssh_username: server.ssh_username || "",
      ssh_port: server.ssh_port || 22,
      ssh_key_path: server.ssh_key_path || "",
      aws_security_group_id: server.aws_security_group_id || "",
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
    const payload = {
      name: form.name.trim(),
      cloud_type: form.cloud_type,
      provider: form.provider,
      ip_address: form.ip_address.trim(),
      ssh_username: form.ssh_username.trim(),
      ssh_port: Number(form.ssh_port) || 22,
      ssh_key_path: form.ssh_key_path.trim() || null,
      aws_security_group_id: form.aws_security_group_id.trim() || null,
    };
    try {
      if (editingId) {
        await serversApi.update(editingId, payload);
        setNotice(`Updated server "${payload.name}".`);
      } else {
        await serversApi.create(payload);
        setNotice(`Added server "${payload.name}".`);
      }
      setEditingId(null);
      setForm(INITIAL_FORM);
      await loadServers();
    } catch (err) {
      setError(getError(err, editingId ? "Failed to update server." : "Failed to create server."));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleTestSsh(server) {
    setTestingId(server.id);
    setError("");
    try {
      const res = await serversApi.testSsh(server.id);
      const data = res.data || {};
      setSshResults((prev) => ({
        ...prev,
        [server.id]: {
          reachable: Boolean(data.reachable),
          message: data.detail || (data.reachable ? "SSH reachable" : "SSH failed"),
        },
      }));
    } catch (err) {
      setSshResults((prev) => ({
        ...prev,
        [server.id]: { reachable: false, message: getError(err, "SSH test failed") },
      }));
    } finally {
      setTestingId(null);
    }
  }

  async function handleDelete(server) {
    if (!window.confirm(`Delete server "${server.name}"?`)) return;
    setDeletingId(server.id);
    setError("");
    setNotice("");
    try {
      await serversApi.remove(server.id);
      setSshResults((prev) => {
        const next = { ...prev };
        delete next[server.id];
        return next;
      });
      if (editingId === server.id) {
        setEditingId(null);
        setForm(INITIAL_FORM);
      }
      setNotice(`Deleted server "${server.name}".`);
      await loadServers();
    } catch (err) {
      setError(getError(err, "Failed to delete server."));
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <Layout>
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Servers</h1>
          <p className="text-sm text-slate-400">
            Register servers, test SSH access, edit or remove old server records.
          </p>
        </div>
        <button
          type="button"
          disabled={loading}
          onClick={() => {
            setLoading(true);
            setError("");
            loadServers();
          }}
          className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm hover:bg-slate-800 disabled:opacity-50"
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

      <form
        onSubmit={handleSubmit}
        className="mb-6 rounded-xl border border-slate-800 bg-slate-900 p-4 grid grid-cols-1 md:grid-cols-4 gap-3"
      >
        {editingId && (
          <div className="md:col-span-4 text-sm text-amber-300">
            Editing server #{editingId}. Change the values and click Save Changes.
          </div>
        )}
        <input
          type="text"
          required
          placeholder="Server name"
          value={form.name}
          onChange={(e) => updateField("name", e.target.value)}
          className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
        />
        <select
          value={form.cloud_type}
          onChange={(e) => updateField("cloud_type", e.target.value)}
          className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
        >
          <option value="private">Private cloud</option>
          <option value="public">Public cloud</option>
        </select>
        <select
          value={form.provider}
          onChange={(e) => updateField("provider", e.target.value)}
          className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
        >
          <option value="VirtualBox">VirtualBox</option>
          <option value="AWS EC2">AWS EC2</option>
        </select>
        <input
          type="text"
          required
          placeholder="IP address"
          value={form.ip_address}
          onChange={(e) => updateField("ip_address", e.target.value)}
          className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
        />
        <input
          type="text"
          required
          placeholder="SSH username"
          value={form.ssh_username}
          onChange={(e) => updateField("ssh_username", e.target.value)}
          className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
        />
        <input
          type="number"
          required
          min="1"
          max="65535"
          placeholder="SSH port"
          value={form.ssh_port}
          onChange={(e) => updateField("ssh_port", e.target.value)}
          className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
        />
        <input
          type="text"
          placeholder="SSH key path (optional)"
          value={form.ssh_key_path}
          onChange={(e) => updateField("ssh_key_path", e.target.value)}
          className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
        />
        <input
          type="text"
          placeholder="AWS security group ID (optional)"
          value={form.aws_security_group_id}
          onChange={(e) => updateField("aws_security_group_id", e.target.value)}
          className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
        />
        <div className="md:col-span-4 flex justify-end gap-2">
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
                : "Adding..."
              : editingId
                ? "Save Changes"
                : "Add Server"}
          </button>
        </div>
      </form>

      <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-800 text-slate-400">
            <tr>
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Cloud</th>
              <th className="px-4 py-3">Provider</th>
              <th className="px-4 py-3">IP Address</th>
              <th className="px-4 py-3">SSH User</th>
              <th className="px-4 py-3">SSH Check</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800">
            {loading ? (
              <tr>
                <td colSpan="7" className="px-4 py-6 text-center text-slate-400">
                  Loading servers...
                </td>
              </tr>
            ) : servers.length === 0 ? (
              <tr>
                <td colSpan="7" className="px-4 py-6 text-center text-slate-400">
                  No servers registered yet.
                </td>
              </tr>
            ) : (
              servers.map((server) => {
                const ssh = sshResults[server.id];
                return (
                  <tr key={server.id}>
                    <td className="px-4 py-3 font-medium">{server.name}</td>
                    <td className="px-4 py-3 capitalize">{server.cloud_type}</td>
                    <td className="px-4 py-3">{server.provider}</td>
                    <td className="px-4 py-3 font-mono text-xs">{server.ip_address}</td>
                    <td className="px-4 py-3">
                      <span className="font-mono text-xs">
                        {server.ssh_username}@{server.ssh_port}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {ssh ? (
                        <span
                          title={ssh.message}
                          className={
                            ssh.reachable
                              ? "rounded bg-emerald-950 px-2 py-1 text-xs text-emerald-300"
                              : "rounded bg-rose-950 px-2 py-1 text-xs text-rose-300"
                          }
                        >
                          {ssh.reachable ? "Reachable" : "Failed"}
                        </span>
                      ) : (
                        <span className="text-xs text-slate-500">Not tested</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right space-x-2">
                      <button
                        type="button"
                        disabled={testingId === server.id}
                        onClick={() => handleTestSsh(server)}
                        className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs hover:bg-slate-800 disabled:opacity-50"
                      >
                        {testingId === server.id ? "Testing..." : "Test SSH"}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleEdit(server)}
                        className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs hover:bg-slate-800"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        disabled={deletingId === server.id}
                        onClick={() => handleDelete(server)}
                        className="rounded-lg border border-rose-700 px-3 py-1.5 text-xs text-rose-300 hover:bg-rose-950 disabled:opacity-50"
                      >
                        {deletingId === server.id ? "Deleting..." : "Delete"}
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </Layout>
  );
}
