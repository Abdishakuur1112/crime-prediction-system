import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { Box, CircularProgress } from '@mui/material';

import LoginPage from './pages/auth/LoginPage';
import DashboardLayout from './components/layout/DashboardLayout';
import CommandCenter from './pages/admin/CommandCenter';
import ReportsPage from './pages/admin/ReportsPage';
import TacticalMapPage from './pages/admin/TacticalMapPage';
import AIPredictionsPage from './pages/admin/AIPredictionsPage';
import PersonnelPage from './pages/admin/PersonnelPage';
import SendOrderPage from './pages/admin/SendOrderPage';
import SubmitReportPage from './pages/officer/SubmitReportPage';
import OfficerDashboard from './pages/officer/OfficerDashboard';
import OrdersInboxPage from './pages/officer/OrdersInboxPage';
import AlertsPage from './pages/AlertsPage';
import ChatPage from './pages/ChatPage';
import SettingsPage from './pages/SettingsPage';

const PrivateRoute = ({ children, adminOnly }) => {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh' }}>
        <CircularProgress />
      </Box>
    );
  }

  if (!user) return <Navigate to="/login" />;
  if (adminOnly && user.role !== 'admin') return <Navigate to="/officer/dashboard" />;
  return children;
};

const HomeRedirect = () => {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Navigate to="/login" />;
  return <Navigate to={user.role === 'admin' ? '/admin/command-center' : '/officer/dashboard'} />;
};

function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<HomeRedirect />} />
            <Route path="/login" element={<LoginPage />} />

            {/* Admin routes */}
            <Route path="/admin" element={<PrivateRoute adminOnly><DashboardLayout /></PrivateRoute>}>
              <Route path="command-center" element={<CommandCenter />} />
              <Route path="reports" element={<ReportsPage />} />
              <Route path="tactical-map" element={<TacticalMapPage />} />
              <Route path="ai-predictions" element={<AIPredictionsPage />} />
              <Route path="personnel" element={<PersonnelPage />} />
              <Route path="alerts" element={<AlertsPage />} />
              <Route path="send-order" element={<SendOrderPage />} />
              <Route path="messages" element={<ChatPage />} />
              <Route path="settings" element={<SettingsPage />} />
            </Route>

            {/* Officer routes */}
            <Route path="/officer" element={<PrivateRoute><DashboardLayout /></PrivateRoute>}>
              <Route path="dashboard" element={<OfficerDashboard />} />
              <Route path="submit-report" element={<SubmitReportPage />} />
              <Route path="my-reports" element={<ReportsPage />} />
              <Route path="district-map" element={<TacticalMapPage />} />
              <Route path="alerts" element={<AlertsPage />} />
              <Route path="orders" element={<OrdersInboxPage />} />
              <Route path="messages" element={<ChatPage />} />
              <Route path="settings" element={<SettingsPage />} />
            </Route>

            <Route path="*" element={<Navigate to="/" />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;
