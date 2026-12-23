import axios from "axios";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:5000",
  timeout: 15000,
});

export const serversApi = {
  list: () => api.get("/api/servers"),
  create: (payload) => api.post("/api/servers", payload),
  update: (serverId, payload) => api.put(`/api/servers/${serverId}`, payload),
  testSsh: (serverId) => api.post(`/api/servers/${serverId}/test-ssh`),
  remove: (serverId) => api.delete(`/api/servers/${serverId}`),
};

export const pipelinesApi = {
  jenkinsStatus: () => api.get("/api/pipelines/jenkins/status"),
  list: () => api.get("/api/pipelines"),
  create: (payload) => api.post("/api/pipelines", payload),
  update: (pipelineId, payload) => api.put(`/api/pipelines/${pipelineId}`, payload),
  remove: (pipelineId) => api.delete(`/api/pipelines/${pipelineId}`),
  run: (pipelineId) => api.post(`/api/pipelines/${pipelineId}/run`),
  status: (pipelineId) => api.get(`/api/pipelines/${pipelineId}/status`),
  logs: (pipelineId, start = 0) =>
    api.get(`/api/pipelines/${pipelineId}/logs`, { params: { start } }),
};

export const containersApi = {
  list: (serverId) => api.get(`/api/containers/${serverId}`),
  action: (serverId, containerId, action) =>
    api.post(`/api/containers/${serverId}/${containerId}/action`, { action }),
  logs: (serverId, containerId) => api.get(`/api/containers/${serverId}/${containerId}/logs`),
};

export const firewallApi = {
  ufwStatus: (serverId) => api.get(`/api/firewall/ufw/${serverId}`),
  ufwUpdate: (serverId, payload) => api.post(`/api/firewall/ufw/${serverId}`, payload),
  awsRules: (serverId) => api.get(`/api/firewall/aws/${serverId}`),
  awsAuthorize: (serverId, payload) =>
    api.post(`/api/firewall/aws/${serverId}/authorize`, payload),
  awsRevoke: (serverId, payload) => api.post(`/api/firewall/aws/${serverId}/revoke`, payload),
  awsEdit: (serverId, payload) => api.post(`/api/firewall/aws/${serverId}/edit`, payload),
};

export const monitoringApi = {
  metrics: (serverId) => api.get(`/api/monitoring/${serverId}`),
};

export default api;
