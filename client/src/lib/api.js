const RAW_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');
const API_BASE = RAW_BASE ? `${RAW_BASE}/api` : '/api';

function getToken() {
  return localStorage.getItem('collabe_token');
}

async function request(path, options = {}) {
  const token = getToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers,
  };

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  // Auth
  register: (body) => request('/auth/register', { method: 'POST', body: JSON.stringify(body) }),
  login: (body) => request('/auth/login', { method: 'POST', body: JSON.stringify(body) }),
  forgotPassword: (email) => request('/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email }) }),
  verifyResetToken: (token) => request('/auth/verify-reset-token', { method: 'POST', body: JSON.stringify({ token }) }),
  resetPassword: (token, newPassword) =>
    request('/auth/reset-password', { method: 'POST', body: JSON.stringify({ token, newPassword }) }),
  me: () => request('/auth/me'),
  updateProfile: (body) => request('/auth/me', { method: 'PUT', body: JSON.stringify(body) }),
  listUsers: () => request('/auth/users'),

  // Workspaces
  getWorkspaces: () => request('/workspaces'),
  createWorkspace: (body) => request('/workspaces', { method: 'POST', body: JSON.stringify(body) }),
  updateWorkspace: (id, body) => request(`/workspaces/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteWorkspace: (id) => request(`/workspaces/${id}`, { method: 'DELETE' }),
  addWorkspaceMember: (id, body) => request(`/workspaces/${id}/members`, { method: 'POST', body: JSON.stringify(body) }),
  updateWorkspaceMemberRole: (id, userId, role) =>
    request(`/workspaces/${id}/members/${userId}`, { method: 'PUT', body: JSON.stringify({ role }) }),
  removeWorkspaceMember: (id, userId) => request(`/workspaces/${id}/members/${userId}`, { method: 'DELETE' }),

  // Projects / Spaces
  getProjects: (workspaceId, withStats = false) =>
    request(`/projects?workspaceId=${workspaceId}${withStats ? '&withStats=true' : ''}`),
  createProject: (body) => request('/projects', { method: 'POST', body: JSON.stringify(body) }),
  updateProject: (id, body) => request(`/projects/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  duplicateProject: (id) => request(`/projects/${id}/duplicate`, { method: 'POST' }),
  deleteProject: (id) => request(`/projects/${id}`, { method: 'DELETE' }),

  // Tasks
  getTasks: (projectId) => request(`/tasks?projectId=${projectId}`),
  createTask: (body) => request('/tasks', { method: 'POST', body: JSON.stringify(body) }),
  updateTask: (id, body) => request(`/tasks/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteTask: (id) => request(`/tasks/${id}`, { method: 'DELETE' }),
  addComment: (taskId, text) => request(`/tasks/${taskId}/comments`, { method: 'POST', body: JSON.stringify({ text }) }),
  deleteComment: (taskId, commentId) => request(`/tasks/${taskId}/comments/${commentId}`, { method: 'DELETE' }),

  // Canvases (Figma Boards)
  getCanvases: (projectId) => request(`/canvases?projectId=${projectId}`),
  getCanvas: (id) => request(`/canvases/${id}`),
  createCanvas: (body) => request('/canvases', { method: 'POST', body: JSON.stringify(body) }),
  updateCanvas: (id, body) => request(`/canvases/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteCanvas: (id) => request(`/canvases/${id}`, { method: 'DELETE' }),

  // Docs
  getDocs: (projectId) => request(`/docs?projectId=${projectId}`),
  createDoc: (body) => request('/docs', { method: 'POST', body: JSON.stringify(body) }),
  updateDoc: (id, body) => request(`/docs/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  restoreDocVersion: (id, versionId) => request(`/docs/${id}/versions/${versionId}/restore`, { method: 'POST' }),
  deleteDoc: (id) => request(`/docs/${id}`, { method: 'DELETE' }),

  // Docs Boards
  getDocsBoards: (projectId) => request(`/docs-boards?projectId=${projectId}`),
  createDocsBoard: (body) => request('/docs-boards', { method: 'POST', body: JSON.stringify(body) }),
  updateDocsBoard: (id, body) => request(`/docs-boards/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteDocsBoard: (id) => request(`/docs-boards/${id}`, { method: 'DELETE' }),

  // Chats
  getChatChannels: (workspaceId) => request(`/chats/channels?workspaceId=${workspaceId}`),
  searchChats: (workspaceId, q) =>
    request(`/chats/search?workspaceId=${workspaceId}&q=${encodeURIComponent(q)}`),
  createChatChannel: (body) => request('/chats/channels', { method: 'POST', body: JSON.stringify(body) }),
  updateChatChannel: (id, body) => request(`/chats/channels/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteChatChannel: (id) => request(`/chats/channels/${id}`, { method: 'DELETE' }),
  getChatMessages: (channelId) => request(`/chats/channels/${channelId}/messages`),
  getChatThreadReplies: (messageId) => request(`/chats/messages/${messageId}/replies`),
  markChatChannelRead: (channelId) =>
    request(`/chats/channels/${channelId}/read`, { method: 'POST' }),
  sendChatMessage: (channelId, body) =>
    request(`/chats/channels/${channelId}/messages`, { method: 'POST', body: JSON.stringify(body) }),
  editChatMessage: (id, text) => request(`/chats/messages/${id}`, { method: 'PUT', body: JSON.stringify({ text }) }),
  togglePinChatMessage: (id) => request(`/chats/messages/${id}/pin`, { method: 'POST' }),
  reactChatMessage: (id, emoji) =>
    request(`/chats/messages/${id}/react`, { method: 'POST', body: JSON.stringify({ emoji }) }),
  deleteChatMessage: (id) => request(`/chats/messages/${id}`, { method: 'DELETE' }),

  // Notifications
  getNotifications: () => request('/notifications'),
  markNotificationRead: (id) => request(`/notifications/${id}/read`, { method: 'PUT' }),
  markAllNotificationsRead: () => request('/notifications/read-all', { method: 'PUT' }),
  deleteNotification: (id) => request(`/notifications/${id}`, { method: 'DELETE' }),
  clearNotifications: () => request('/notifications', { method: 'DELETE' }),
};
