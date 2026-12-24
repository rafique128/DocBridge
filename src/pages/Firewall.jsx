import { useEffect, useState } from "react";
import Layout from "../components/Layout";
import { firewallApi, serversApi } from "../services/api";

function getError(err, fallback) {
  const detail = err.response?.data?.detail;
  if (typeof detail === "string") return detail;
  if (detail) return JSON.stringify(detail);
  return err.message || fallback;
}

function ruleProtocol(rule) {
  const to = (rule.to || "").replace("(v6)", "").trim();
  if (to.endsWith("/udp")) return "udp";
  if (to.endsWith("/tcp")) return "tcp";
  return "tcp";
}

function ruleFrom(rule) {
  const from = (rule.from || "").replace("(v6)", "").trim();
  return from.startsWith("Anywhere") ? "" : from;
}

export default function Firewall() {
  const [servers, setServers] = useState([]);
  const [serverId, setServerId] = useState("");
  const [ufw, setUfw] = useState(null);
  const [ufwLoading, setUfwLoading] = useState(true);
  const [ufwForm, setUfwForm] = useState({ action: "allow", port: "", protocol: "tcp", from_ip: "" });
  const [ufwEditing, setUfwEditing] = useState(null);
  const [ufwSaving, setUfwSaving] = useState(false);
  const [aws, setAws] = useState(null);
  const [awsLoading, setAwsLoading] = useState(true);
  const [awsForm, setAwsForm] = useState({ port: "", cidr: "0.0.0.0/0", protocol: "tcp" });
  const [awsEditing, setAwsEditing] = useState(null);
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
    setUfwEditing(null);
    setAwsEditing(null);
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
    const newRule = {
      port: Number(ufwForm.port),
      protocol: ufwForm.protocol,
      from_ip: ufwForm.from_ip.trim() || null,
    };
    try {
      if (ufwEditing) {
        await firewallApi.ufwUpdate(serverId, {
          action: "delete",
          port: ufwEditing.port,
          protocol: ruleProtocol(ufwEditing),
          from_ip: ruleFrom(ufwEditing) || null,
        });
        await firewallApi.ufwUpdate(serverId, { action: ufwForm.action, ...newRule });
        setNotice(`UFW rule #${ufwEditing.num} replaced with "${ufwForm.action} ${newRule.port}/${newRule.protocol}".`);
        setUfwEditing(null);
      } else {
        await firewallApi.ufwUpdate(serverId, { action: ufwForm.action, ...newRule });
        setNotice(`UFW rule "${ufwForm.action} ${newRule.port}/${newRule.protocol}" applied.`);
      }
      setUfwForm((prev) => ({ ...prev, port: "", from_ip: "" }));
      await loadUfw(serverId);
    } catch (err) {
      setError(getError(err, ufwEditing ? "Failed to edit UFW rule." : "Failed to update UFW rule."));
    } finally {
      setUfwSaving(false);
    }
  }

  async function handleRuleDelete(rule) {
    if (!window.confirm(`Delete UFW rule #${rule.num} (${rule.to} from ${rule.from})?`)) return;
    setUfwSaving(true);
    setError("");
    setNotice("");
    try {
      await firewallApi.ufwUpdate(serverId, {
        action: "delete",
        port: rule.port,
        protocol: ruleProtocol(rule),
        from_ip: ruleFrom(rule) || null,
      });
      setNotice(`UFW rule #${rule.num} deleted.`);
      await loadUfw(serverId);
    } catch (err) {
      setError(getError(err, "Failed to delete UFW rule."));
    } finally {
      setUfwSaving(false);
    }
  }

  function handleEditRule(rule) {
    setUfwEditing(rule);
    setUfwForm({
      action: "allow",
      port: String(rule.port),
      protocol: ruleProtocol(rule),
      from_ip: ruleFrom(rule),
    });
    setError("");
    setNotice("");
  }

  function cancelUfwEdit() {
    setUfwEditing(null);
    setUfwForm({ action: "allow", port: "", protocol: "tcp", from_ip: "" });
  }

  async function handleAwsSubmit(e) {
    e.preventDefault();
    setAwsSaving(true);
    setError("");
    setNotice("");
    const newRule = {
      port: Number(awsForm.port),
      cidr: awsForm.cidr.trim(),
      protocol: awsForm.protocol,
    };
    try {
      if (awsEditing) {
        await firewallApi.awsEdit(serverId, {
          old_port: awsEditing.rule.from_port,
          old_cidr: awsEditing.cidr,
          old_protocol: awsEditing.rule.protocol,
          ...newRule,
        });
        setNotice(
          `AWS rule changed from port ${awsEditing.rule.from_port} (${awsEditing.cidr}) to port ${newRule.port} (${newRule.cidr}).`
        );
        setAwsEditing(null);
      } else {
        await firewallApi.awsAuthorize(serverId, newRule);
        setNotice(`AWS rule port ${newRule.port} from ${newRule.cidr} added.`);
      }
      setAwsForm((prev) => ({ ...prev, port: "" }));
      await loadAws(serverId, selectedServer);
    } catch (err) {
      setError(getError(err, awsEditing ? "Failed to edit AWS rule." : "Failed to add AWS rule."));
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

  function handleEditAws(rule) {
    setAwsEditing({ rule, cidr: rule.cidrs[0] });
    setAwsForm({
      port: String(rule.from_port),
      cidr: rule.cidrs[0],
      protocol: rule.protocol,
    });
    setError("");
    setNotice("");
  }

  function cancelAwsEdit() {
    setAwsEditing(null);
    setAwsForm({ port: "", cidr: "0.0.0.0/0", protocol: "tcp" });
  }

  return (
    <Layout>
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Firewall</h1>
          <p className="text-sm text-slate-400">
            Inspect and change UFW rules and AWS security group ingress rules. Changes apply to
            the real server or security group.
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

          <p className="mb-3 text-xs text-slate-400">
            Protected ports: 22, 8080, 8000. DocBridge needs them for SSH, Jenkins, and app health
            checks, so delete is blocked for these ports.
          </p>

          {ufwEditing && (
            <div className="mb-3 rounded-lg border border-amber-500/40 bg-amber-950/30 px-3 py-2 text-xs text-amber-200">
              Editing rule #{ufwEditing.num} ({ufwEditing.to} from {ufwEditing.from}). Apply deletes
              the old rule and adds the new one.
            </div>
          )}

          <form onSubmit={handleUfwSubmit} className="mb-4 grid grid-cols-2 sm:grid-cols-5 gap-2">
            <select
              value={ufwForm.action}
              onChange={(e) => setUfwForm((p) => ({ ...p, action: e.target.value }))}
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
            >
              <option value="allow">allow</option>
              <option value="deny">deny</option>
              {!ufwEditing && <option value="delete">delete</option>}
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
            <input
              type="text"
              placeholder="Source IP (optional)"
              value={ufwForm.from_ip}
              onChange={(e) => setUfwForm((p) => ({ ...p, from_ip: e.target.value }))}
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
            />
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={!serverId || ufwSaving}
                className="flex-1 rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-500 disabled:opacity-50"
              >
                {ufwSaving ? "Applying..." : ufwEditing ? "Save Rule" : "Apply"}
              </button>
              {ufwEditing && (
                <button
                  type="button"
                  onClick={cancelUfwEdit}
                  className="rounded-lg border border-slate-700 px-3 py-2 text-sm hover:bg-slate-800"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>

          {ufwLoading ? (
            <p className="text-sm text-slate-400">Loading UFW status...</p>
          ) : ufw?.rules?.length > 0 ? (
            <div className="mb-4 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-800 text-slate-400">
                  <tr>
                    <th className="px-3 py-2">#</th>
                    <th className="px-3 py-2">To</th>
                    <th className="px-3 py-2">Action</th>
                    <th className="px-3 py-2">From</th>
                    <th className="px-3 py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {ufw.rules.map((rule) => (
                    <tr key={rule.num}>
                      <td className="px-3 py-2">{rule.num}</td>
                      <td className="px-3 py-2 font-mono text-xs">
                        {rule.to}
                        {rule.protected && (
                          <span
                            title="DocBridge needs this port. Delete is blocked."
                            className="ml-2 rounded bg-amber-950 px-2 py-0.5 text-xs text-amber-300"
                          >
                            protected
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        {rule.action} {rule.direction}
                      </td>
                      <td className="px-3 py-2 font-mono text-xs">{rule.from}</td>
                      <td className="px-3 py-2 text-right space-x-2">
                        <button
                          type="button"
                          disabled={ufwSaving || rule.port == null}
                          onClick={() => handleEditRule(rule)}
                          className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs hover:bg-slate-800 disabled:opacity-40"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          disabled={ufwSaving || rule.protected || rule.port == null}
                          title={
                            rule.protected
                              ? "Protected port: delete is blocked"
                              : "Delete this UFW rule"
                          }
                          onClick={() => handleRuleDelete(rule)}
                          className="rounded-lg border border-rose-700 px-3 py-1.5 text-xs text-rose-300 hover:bg-rose-950 disabled:opacity-40"
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}

          <pre className="max-h-60 overflow-auto rounded-lg bg-slate-950 p-3 text-xs text-slate-200 whitespace-pre-wrap">
            {ufwLoading ? "Loading UFW status..." : ufw?.raw || "No UFW output."}
          </pre>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-lg font-medium">AWS Security Group</h2>
            {aws && <span className="font-mono text-xs text-slate-400">{aws.group_id}</span>}
          </div>

          {!selectedServer?.aws_security_group_id ? (
            <p className="text-sm text-slate-400">
              This server has no AWS security group ID. Set one on the server record to manage AWS
              rules.
            </p>
          ) : (
            <>
              {awsEditing && (
                <div className="mb-3 rounded-lg border border-amber-500/40 bg-amber-950/30 px-3 py-2 text-xs text-amber-200">
                  Editing AWS rule: port {awsEditing.rule.from_port} from {awsEditing.cidr}. Save
                  revokes the old rule and adds the new rule.
                </div>
              )}
              <form onSubmit={handleAwsSubmit} className="mb-4 grid grid-cols-2 sm:grid-cols-4 gap-2">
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
                <div className="flex gap-2">
                  <button
                    type="submit"
                    disabled={awsSaving}
                    className="flex-1 rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-500 disabled:opacity-50"
                  >
                    {awsSaving ? "Saving..." : awsEditing ? "Save Rule" : "Add Rule"}
                  </button>
                  {awsEditing && (
                    <button
                      type="button"
                      onClick={cancelAwsEdit}
                      className="rounded-lg border border-slate-700 px-3 py-2 text-sm hover:bg-slate-800"
                    >
                      Cancel
                    </button>
                  )}
                </div>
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
                        <th className="px-3 py-2 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800">
                      {aws.ingress.map((rule, idx) => {
                        const canEdit =
                          Boolean(rule.cidrs?.length) &&
                          rule.from_port !== null &&
                          rule.from_port === rule.to_port &&
                          ["tcp", "udp"].includes(rule.protocol);
                        return (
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
                            <td className="px-3 py-2 text-right space-x-2">
                              <button
                                type="button"
                                disabled={awsSaving || !canEdit}
                                title={
                                  canEdit
                                    ? "Edit this rule"
                                    : "Only single-port tcp or udp rules can be edited"
                                }
                                onClick={() => handleEditAws(rule)}
                                className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs hover:bg-slate-800 disabled:opacity-40"
                              >
                                Edit
                              </button>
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
                        );
                      })}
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
