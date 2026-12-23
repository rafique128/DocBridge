import axios from "axios";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:5000",
  timeout: 15000,
});

export const serversApi = {
  list: () => api.get("/api/servers"),
  create: (payload) => api.post("/api/servers", payload),
  testSsh: (serverId) => api.post(`/api/servers/${serverId}/test-ssh`),
  remove: (serverId) => api.delete(`/api/servers/${serverId}`),
};

export const pipelinesApi = {
  jenkinsStatus: () => api.get("/api/pipelines/jenkins/status"),
  list: () => api.get("/api/pipelines"),
  create: (payload) => api.post("/api/pipelines", payload),
  run: (pipelineId) => api.post(`/api/pipelines/${pipelineId}/run`),
  logs: (pipelineId, start = 0) =>
    api.get(`/api/pipelines/${pipelineId}/logs`, { params: { start } }),
};

export const containersApi = {
  list: (serverId) => api.get(`/api/containers/${serverId}`),
  action: (serverId, containerId, action) =>
    api.post(`/api/containers/${serverId}/${containerId}/action`, { action }),
};

export const firewallApi = {
  ufwStatus: (serverId) => api.get(`/api/firewall/ufw/${serverId}`),
  ufwUpdate: (serverId, payload) => api.post(`/api/firewall/ufw/${serverId}`, payload),
  awsRules: (serverId) => api.get(`/api/firewall/aws/${serverId}`),
  awsAuthorize: (serverId, payload) =>
    api.post(`/api/firewall/aws/${serverId}/authorize`, payload),
  awsRevoke: (serverId, payload) =>
    api.post(`/api/firewall/aws/${serverId}/revoke`, payload),
};

export const monitoringApi = {
  metrics: (serverId) => api.get(`/api/monitoring/${serverId}`),
};

export default api;
