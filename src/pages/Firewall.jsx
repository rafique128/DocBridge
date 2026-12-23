import { useEffect, useState } from "react";
import Layout from "../components/Layout";
import { firewallApi, serversApi } from "../services/api";

function getError(err, fallback) {
  const detail = err.response?.data?.detail;
  if (typeof detail === "string") return detail;
  if (detail) return JSON.stringify(detail);
  return err.message || fallback;
}

export default function Firewall() {
  const [servers, setServers] = useState([]);
  const [serverId, setServerId] = useState("");
  const [ufw, setUfw] = useState(null);
  const [ufwLoading, setUfwLoading] = useState(true);
  const [ufwForm, setUfwForm] = useState({ action: "allow", port: "", protocol: "tcp" });
  const [ufwSaving, setUfwSaving] = useState(false);
  const [aws, setAws] = useState(null);
  const [awsLoading, setAwsLoading] = useState(true);
  const [awsForm, setAwsForm] = useState({ port: "", cidr: "0.0.0.0/0", protocol: "tcp" });
  const [awsSaving, setAwsSaving] = useState(false);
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

  const selectedServer = servers.find((s) => String(s.id) === serverId) || null;

  async function loadUfw(id) {
    if (!id) return;
    try {
      const res = await firewallApi.ufwStatus(id);
      setUfw(res.data || null);
      setError("");
    } catch (err) {
      setUfw(null);
      setError(getError(err, "Failed to load UFW status."));
    } finally {
      setUfwLoading(false);
    }
  }

  async function loadAws(id, server) {
    if (!id) return;
    if (!server?.aws_security_group_id) {
      return;
    }
    try {
      const res = await firewallApi.awsRules(id);
      setAws(res.data || null);
      setError("");
    } catch (err) {
      setAws(null);
      setError(getError(err, "Failed to load AWS security group rules."));
    } finally {
      setAwsLoading(false);
    }
  }

  function handleServerChange(id) {
    const server = servers.find((s) => String(s.id) === id) || null;
    setServerId(id);
    setNotice("");
    setError("");
    setUfw(null);
    setAws(null);
    setUfwLoading(true);
    setAwsLoading(Boolean(server?.aws_security_group_id));
  }

  useEffect(() => {
    if (!serverId) return;
    let cancelled = false;
    firewallApi
      .ufwStatus(serverId)
      .then((res) => {
        if (cancelled) return;
        setUfw(res.data || null);
      })
      .catch((err) => {
        if (cancelled) return;
        setUfw(null);
        setError(getError(err, "Failed to load UFW status."));
      })
      .finally(() => {
        if (!cancelled) setUfwLoading(false);
      });

    if (selectedServer?.aws_security_group_id) {
      firewallApi
        .awsRules(serverId)
        .then((res) => {
          if (cancelled) return;
          setAws(res.data || null);
        })
        .catch((err) => {
          if (cancelled) return;
          setAws(null);
          setError(getError(err, "Failed to load AWS security group rules."));
        })
        .finally(() => {
          if (!cancelled) setAwsLoading(false);
        });
    }
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serverId]);

  async function handleUfwSubmit(e) {
    e.preventDefault();
    setUfwSaving(true);
    setError("");
    setNotice("");
    try {
      await firewallApi.ufwUpdate(serverId, {
        action: ufwForm.action,
        port: Number(ufwForm.port),
        protocol: ufwForm.protocol,
      });
      setNotice(`UFW rule "${ufwForm.action} ${ufwForm.port}/${ufwForm.protocol}" applied.`);
      setUfwForm((prev) => ({ ...prev, port: "" }));
      await loadUfw(serverId);
    } catch (err) {
      setError(getError(err, "Failed to update UFW rule."));
    } finally {
      setUfwSaving(false);
    }
  }

  async function handleAwsSubmit(e) {
    e.preventDefault();
    setAwsSaving(true);
    setError("");
    setNotice("");
    try {
      await firewallApi.awsAuthorize(serverId, {
        port: Number(awsForm.port),
        cidr: awsForm.cidr.trim(),
        protocol: awsForm.protocol,
      });
      setNotice(`AWS rule port ${awsForm.port} from ${awsForm.cidr} added.`);
      setAwsForm((prev) => ({ ...prev, port: "" }));
      await loadAws(serverId, selectedServer);
    } catch (err) {
      setError(getError(err, "Failed to add AWS rule."));
    } finally {
      setAwsSaving(false);
    }
  }

  async function handleRevoke(rule) {
    setAwsSaving(true);
    setError("");
    setNotice("");
    try {
      const port = rule.from_port ?? 0;
      await firewallApi.awsRevoke(serverId, {
        port,
        cidr: rule.cidrs[0],
        protocol: rule.protocol,
      });
      setNotice(`AWS rule port ${port} from ${rule.cidrs[0]} removed.`);
      await loadAws(serverId, selectedServer);
    } catch (err) {
      setError(getError(err, "Failed to revoke AWS rule."));
    } finally {
      setAwsSaving(false);
    }
  }

  return (
    <Layout>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-semibold">Firewall</h1>
          <p className="text-sm text-slate-400">
            Inspect and change UFW rules and AWS security group ingress rules.
          </p>
        </div>
        <button
          type="button"
          disabled={!serverId}
          onClick={() => {
            setUfwLoading(true);
            setAwsLoading(Boolean(selectedServer?.aws_security_group_id));
            setError("");
            loadUfw(serverId);
            loadAws(serverId, selectedServer);
          }}
          className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm hover:bg-slate-800 disabled:opacity-50"
        >
          Refresh
        </button>
      </div>

      <div className="mb-6 flex items-center gap-3">
        <label className="text-sm text-slate-400" htmlFor="firewall-server">
          Server
        </label>
        <select
          id="firewall-server"
          value={serverId}
          onChange={(e) => handleServerChange(e.target.value)}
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

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-lg font-medium">UFW</h2>
            {ufw && (
              <span
                className={
                  ufw.active
                    ? "rounded bg-emerald-950 px-2 py-1 text-xs text-emerald-300"
                    : "rounded bg-slate-800 px-2 py-1 text-xs text-slate-300"
                }
              >
                {ufw.active ? "Active" : "Inactive"}
              </span>
            )}
          </div>

          <form onSubmit={handleUfwSubmit} className="mb-4 grid grid-cols-1 sm:grid-cols-4 gap-2">
            <select
              value={ufwForm.action}
              onChange={(e) => setUfwForm((p) => ({ ...p, action: e.target.value }))}
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
            >
              <option value="allow">allow</option>
              <option value="deny">deny</option>
              <option value="delete">delete</option>
            </select>
            <input
              type="number"
              required
              min="1"
              max="65535"
              placeholder="Port"
              value={ufwForm.port}
              onChange={(e) => setUfwForm((p) => ({ ...p, port: e.target.value }))}
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
            />
            <select
              value={ufwForm.protocol}
              onChange={(e) => setUfwForm((p) => ({ ...p, protocol: e.target.value }))}
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
            >
              <option value="tcp">tcp</option>
              <option value="udp">udp</option>
            </select>
            <button
              type="submit"
              disabled={!serverId || ufwSaving}
              className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-500 disabled:opacity-50"
            >
              {ufwSaving ? "Applying..." : "Apply"}
            </button>
          </form>

          <pre className="max-h-72 overflow-auto rounded-lg bg-slate-950 p-3 text-xs text-slate-200 whitespace-pre-wrap">
            {ufwLoading
              ? "Loading UFW status..."
              : ufw?.raw || "No UFW output."}
          </pre>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-lg font-medium">AWS Security Group</h2>
            {aws && (
              <span className="font-mono text-xs text-slate-400">{aws.group_id}</span>
            )}
          </div>

          {!selectedServer?.aws_security_group_id ? (
            <p className="text-sm text-slate-400">
              This server has no AWS security group ID. Set one on the server record to manage
              AWS rules.
            </p>
          ) : (
            <>
              <form
                onSubmit={handleAwsSubmit}
                className="mb-4 grid grid-cols-2 sm:grid-cols-4 gap-2"
              >
                <input
                  type="number"
                  required
                  min="0"
                  max="65535"
                  placeholder="Port"
                  value={awsForm.port}
                  onChange={(e) => setAwsForm((p) => ({ ...p, port: e.target.value }))}
                  className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  required
                  placeholder="CIDR"
                  value={awsForm.cidr}
                  onChange={(e) => setAwsForm((p) => ({ ...p, cidr: e.target.value }))}
                  className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
                />
                <select
                  value={awsForm.protocol}
                  onChange={(e) => setAwsForm((p) => ({ ...p, protocol: e.target.value }))}
                  className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
                >
                  <option value="tcp">tcp</option>
                  <option value="udp">udp</option>
                </select>
                <button
                  type="submit"
                  disabled={awsSaving}
                  className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-500 disabled:opacity-50"
                >
                  {awsSaving ? "Saving..." : "Add Rule"}
                </button>
              </form>

              {awsLoading ? (
                <p className="text-sm text-slate-400">Loading rules...</p>
              ) : aws && aws.ingress?.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-800 text-slate-400">
                      <tr>
                        <th className="px-3 py-2">Protocol</th>
                        <th className="px-3 py-2">Ports</th>
                        <th className="px-3 py-2">CIDR</th>
                        <th className="px-3 py-2 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800">
                      {aws.ingress.map((rule, idx) => (
                        <tr key={`${rule.protocol}-${rule.from_port}-${idx}`}>
                          <td className="px-3 py-2">{rule.protocol}</td>
                          <td className="px-3 py-2">
                            {rule.from_port === rule.to_port
                              ? rule.from_port
                              : `${rule.from_port}-${rule.to_port}`}
                          </td>
                          <td className="px-3 py-2 font-mono text-xs">
                            {rule.cidrs?.join(", ") || "-"}
                          </td>
                          <td className="px-3 py-2 text-right">
                            <button
                              type="button"
                              disabled={awsSaving || !rule.cidrs?.length}
                              onClick={() => handleRevoke(rule)}
                              className="rounded-lg border border-rose-700 px-3 py-1.5 text-xs text-rose-300 hover:bg-rose-950 disabled:opacity-50"
                            >
                              Revoke
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-sm text-slate-400">No ingress rules found.</p>
              )}
            </>
          )}
        </div>
      </div>
    </Layout>
  );
}
