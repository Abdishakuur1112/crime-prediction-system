import axios from 'axios';

const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000';

const api = axios.create({
  baseURL: `${API_URL}/api`,
  headers: { 'Content-Type': 'application/json' }
});

// Attach token to every request
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Handle 401 globally
api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401) {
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
  logout: () => api.post('/auth/logout'),
};

// ===== USERS (admin only) =====
export const usersAPI = {
  list: (params) => api.get('/users', { params }),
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
  updateStatus: (id, status) => api.put(`/reports/${id}/status`, { status }),
  getCrimeTypes: () => api.get('/reports/meta/types'),
  getDistricts: () => api.get('/reports/meta/districts'),
};

// ===== PREDICTIONS =====
export const predictionsAPI = {
  riskLevels: () => api.get('/predictions/risk-levels'),
  hotspots: () => api.get('/predictions/hotspots'),
  peakHours: () => api.get('/predictions/peak-hours'),
  crimeTypes: () => api.get('/predictions/crime-types'),
  run: () => api.post('/predictions/run'),
};

// ===== ANALYTICS =====
export const analyticsAPI = {
  dashboard: () => api.get('/analytics/dashboard'),
  immediate: () => api.get('/analytics/immediate'),
  historical: (days = 30) => api.get('/analytics/historical', { params: { days } }),
  prediction: () => api.get('/analytics/prediction'),
  exportPDF: (days = 30, sections = 'all') => api.get('/analytics/export/pdf', {
    params: { days, sections },
    responseType: 'blob',
  }),
};

// ===== ALERTS =====
export const alertsAPI = {
  list: (params) => api.get('/alerts', { params }),
  markRead: (id) => api.put(`/alerts/${id}/read`),
  markAllRead: () => api.put('/alerts/read-all'),
};

export default api;
