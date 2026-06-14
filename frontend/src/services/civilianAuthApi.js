// ============================================================
// civilianAuthApi.js (v62 + v63) — civilian account API + session helpers
// Self-contained. Token stored under SEPARATE key 'civilianToken'.
// ============================================================

import axios from 'axios';

const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000/api';
const TOKEN_KEY = 'civilianToken';
const USER_KEY = 'civilianUser';

// API origin without the trailing /api (for building avatar/photo URLs)
export const API_ORIGIN = API_URL.replace(/\/api\/?$/, '');

const client = axios.create({
  baseURL: `${API_URL}/public/civilian`,
  headers: { 'Content-Type': 'application/json' }
});

// Attach civilian token automatically to every request
client.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// ---------- API calls ----------
export const civilianAuthAPI = {
  // public
  register: (data) => client.post('/register', data),       // { full_name, phone, password }
  verifyOtp: (data) => client.post('/verify-otp', data),    // { phone, otp }
  resendOtp: (data) => client.post('/resend-otp', data),    // { phone }
  login: (data) => client.post('/login', data),             // { phone, password }
  // protected (v63)
  getMe: () => client.get('/me'),
  updateProfile: (data) => client.put('/update-profile', data), // { full_name, email }
  changePassword: (data) => client.put('/change-password', data), // { current_password, new_password }
  uploadAvatar: (formData) => client.post('/upload-avatar', formData, {
    headers: { 'Content-Type': 'multipart/form-data' }
  }),
  myReports: () => client.get('/my-reports'),
  // v69: report detail (track) + feedback — uses the public endpoints
  trackReport: (code) => axios.get(`${API_URL}/public/track/${code}`),
  submitFeedback: (code, data) => axios.post(`${API_URL}/public/feedback/${code}`, data)
};

// Helper: build a full URL for a stored avatar/photo path
export function fileUrl(storedPath) {
  if (!storedPath) return null;
  if (storedPath.startsWith('http')) return storedPath;
  return `${API_ORIGIN}${storedPath}`;
}

// ---------- Session helpers ----------
export function saveCivilianSession(token, user) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user || {}));
}

export function getCivilianToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function getCivilianUser() {
  try {
    return JSON.parse(localStorage.getItem(USER_KEY) || 'null');
  } catch {
    return null;
  }
}

export function updateCivilianUser(partial) {
  const current = getCivilianUser() || {};
  const merged = { ...current, ...partial };
  localStorage.setItem(USER_KEY, JSON.stringify(merged));
  return merged;
}

export function clearCivilianSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

export function isCivilianLoggedIn() {
  return !!getCivilianToken();
}

export function apiErrorMessage(err, fallback = 'Khalad ayaa dhacay. Mar kale isku day.') {
  return err?.response?.data?.message || fallback;
}
