import axios from 'axios';

const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000/api';

const api = axios.create({
  baseURL: API_URL,
  timeout: 30000,
});

// Attach token
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Handle auth errors globally — auto-logout on expired/invalid token
api.interceptors.response.use(
  (res) => res,
  (err) => {
    const status = err.response?.status;
    const isAuthError = status === 401 ||
      (status === 403 && /token|expired|invalid|jwt/i.test(err.response?.data?.message || ''));

    if (isAuthError) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      if (window.location.pathname !== '/login') {
        window.location.href = '/login';
      }
    }
    return Promise.reject(err);
  }
);

// ===== AUTH =====
export const authAPI = {
  login: (email, password) => api.post('/auth/login', { email, password }),
  me: () => api.get('/auth/me'),
};

// ===== USERS (admin) =====
export const usersAPI = {
  list: () => api.get('/users'),
  get: (id) => api.get(`/users/${id}`),
  create: (data) => api.post('/users', data),
  update: (id, data) => api.put(`/users/${id}`, data),
  delete: (id) => api.delete(`/users/${id}`),
};

// ===== REPORTS =====
export const reportsAPI = {
  list: (params) => api.get('/reports', { params }),
  get: (id) => api.get(`/reports/${id}`),
  create: (data) => api.post('/reports', data),
  updateStatus: (id, status, resolution_notes) =>
    api.put(`/reports/${id}/status`, { status, resolution_notes }),
  getCrimeTypes: () => api.get('/reports/meta/types'),
  getDistricts: () => api.get('/reports/meta/districts'),
  evidence: (id) => api.get(`/reports/${id}/evidence`),
  evidenceArchive: () => api.get('/reports/evidence-archive'),
};

// ===== PREDICTIONS / ANALYTICS =====
export const predictionsAPI = {
  riskLevels: () => api.get('/predictions/risk-levels'),
  hotspots: () => api.get('/predictions/hotspots'),
  activeClusters: () => api.get('/predictions/active-clusters'),
  peakHours: () => api.get('/predictions/peak-hours'),
  crimeTypes: () => api.get('/predictions/crime-types'),
  run: () => api.post('/predictions/run'),
};

export const analyticsAPI = {
  dashboard: () => api.get('/analytics/dashboard'),
  dailyTrend: (days = 7) => api.get('/analytics/daily-trend', { params: { days } }),
  officerDashboard: () => api.get('/analytics/officer-dashboard'),
  immediate: () => api.get('/analytics/immediate'),
  historical: (days = 30) => api.get('/analytics/historical', { params: { days } }),
  prediction: () => api.get('/analytics/prediction'),
  exportPDF: (days = 30, sections = 'all') => api.get('/analytics/export/pdf', {
    params: { days, sections },
    responseType: 'blob',
  }),
  exportCommanderPerformancePDF: ({ district, commander } = {}) => api.get('/analytics/export/pdf', {
    params: { sections: 'commander_performance', district, commander },
    responseType: 'blob',
  }),
};

// ===== ALERTS =====
export const alertsAPI = {
  list: (params) => api.get('/alerts', { params }),
  markRead: (id) => api.put(`/alerts/${id}/read`),
  markAllRead: () => api.put('/alerts/read-all'),
  remove: (id) => api.delete(`/alerts/${id}`),
  clearAll: () => api.delete('/alerts/clear'),
};

// ===== CHAT =====
export const chatAPI = {
  list: (params) => api.get('/chat/messages', { params }),
  send: (message) => api.post('/chat/messages', { message }),
};

// ===== USER SELF-SERVICE =====
export const meAPI = {
  updateProfile: (data) => api.put('/users/me', data),
  changePassword: (current_password, new_password) =>
    api.put('/users/me/password', { current_password, new_password }),
};

// ===== ORDERS (admin sends, officer receives & replies) =====
export const ordersAPI = {
  list: () => api.get('/orders'),
  get: (id) => api.get(`/orders/${id}`),
  send: (data) => api.post('/orders', data),
  markRead: (id) => api.post(`/orders/${id}/read`),
  reply: (id, reply_status, reply_message) =>
    api.post(`/orders/${id}/reply`, { reply_status, reply_message }),
};
// ===== CIVILIAN REPORTS (officer/admin/super_admin) =====
export const civilianReportsAPI = {
  list: (params) => api.get('/civilian-reports', { params }),
  get: (id) => api.get(`/civilian-reports/${id}`),
  accept: (id) => api.post(`/civilian-reports/${id}/accept`),
  reject: (id, reason) => api.post(`/civilian-reports/${id}/reject`, { reason }),
  resolve: (id, notes) => api.post(`/civilian-reports/${id}/resolve`, { notes }),
  getPII: (id) => api.get(`/civilian-reports/${id}/pii`),
  evidence: (id) => api.get(`/civilian-reports/${id}/evidence`),
};

// ===== COMMANDER =====
export const commanderAPI = {
  // Officer-side
  listAvailable: (districtId) => api.get(`/commander/available-commanders/${districtId}`),
  dispatch: (data) => api.post('/commander/dispatch', data),
  getPendingConfirmations: () => api.get('/commander/officer-pending-confirmations'),
  caseHistory: (reportId) => api.get(`/commander/case-history/${reportId}`),
  officerConfirm: (assignmentId, notes) => api.post(`/commander/officer-confirm/${assignmentId}`, { notes }),
  
  // Commander-side
  myAssignments: () => api.get('/commander/my-assignments'),
  acknowledge: (id) => api.post(`/commander/assignments/${id}/acknowledge`),
  complete: (id, completion_notes) => api.post(`/commander/assignments/${id}/complete`, { completion_notes }),
  toggleAvailability: (is_available) => api.post('/commander/toggle-availability', { is_available }),
  performance: () => api.get('/commander/performance'),
  teamPerformance: () => api.get('/commander/team-performance'),
  officerPerformance: (params) => api.get('/commander/officer-performance', { params }),
  officerPerformancePdf: (params) => api.get('/commander/officer-performance/pdf', { params, responseType: 'blob' }),
  officerPerformancePdfOne: (officerId, params = {}) => api.get('/commander/officer-performance/pdf', { params: { ...params, officer_id: officerId }, responseType: 'blob' }),
  auditTrail: (params) => api.get('/commander/audit-trail', { params }),
  
  // Admin
  leaderboard: () => api.get('/commander/leaderboard'),
};

export default api;
