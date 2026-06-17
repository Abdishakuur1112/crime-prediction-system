import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { Box, CircularProgress } from '@mui/material';

import LoginPage from './pages/auth/LoginPage';
import DashboardLayout from './components/layout/DashboardLayout';
import CommandCenter from './pages/admin/CommandCenter';
import ReportsPage from './pages/admin/ReportsPage';
import OfficerPerformancePage from './pages/admin/OfficerPerformancePage';
import AuditTrailPage from './pages/admin/AuditTrailPage';
import TacticalMapPage from './pages/admin/TacticalMapPage';
import AIPredictionsPage from './pages/admin/AIPredictionsPage';
import PersonnelPage from './pages/admin/PersonnelPage';
import CivilianRegistryPage from './pages/admin/CivilianRegistryPage';
import SendOrderPage from './pages/admin/SendOrderPage';
import SubmitReportPage from './pages/officer/SubmitReportPage';
import OfficerDashboard from './pages/officer/OfficerDashboard';
import OrdersInboxPage from './pages/officer/OrdersInboxPage';
import IncomingPublicReportsPage from './pages/officer/IncomingPublicReportsPage';
import ManageCommandersPage from './pages/officer/ManageCommandersPage';
import CommanderPerformancePage from './pages/officer/CommanderPerformancePage';
import AlertsPage from './pages/AlertsPage';
import OfficerAlertsPage from './pages/officer/OfficerAlertsPage';
import EvidenceArchivePage from './pages/officer/EvidenceArchivePage';
import ChatPage from './pages/ChatPage';
import SettingsPage from './pages/SettingsPage';

// Super Admin pages
import UserManagementPage from './pages/superadmin/UserManagementPage';
import ActivityLogsPage from './pages/superadmin/ActivityLogsPage';
import SystemOverviewPage from './pages/superadmin/SystemOverviewPage';
import CivilianManagementPage from './pages/superadmin/CivilianManagementPage';

// Commander pages
import CommanderDashboard from './pages/commander/CommanderDashboard';

// Public pages (no auth)
import PublicReportPage from './pages/public/PublicReportPage';
import TrackStatusPage from './pages/public/TrackStatusPage';

// Civilian account pages (v62 — public, no staff auth)
import CivilianRegisterPage from './pages/public/CivilianRegisterPage';
import CivilianVerifyPage from './pages/public/CivilianVerifyPage';
import CivilianLoginPage from './pages/public/CivilianLoginPage';

// Civilian portal (v63 — token-protected)
import CivilianPrivateRoute from './components/civilian/CivilianPrivateRoute';
import CivilianLayout from './components/civilian/CivilianLayout';
import CivilianDashboardPage from './pages/public/CivilianDashboardPage';
import CivilianMyReportsPage from './pages/public/CivilianMyReportsPage';
import CivilianSettingsPage from './pages/public/CivilianSettingsPage';
import CivilianReportDetailPage from './pages/public/CivilianReportDetailPage';

const PrivateRoute = ({ children, adminOnly, superAdminOnly }) => {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh' }}>
        <CircularProgress />
      </Box>
    );
  }

  if (!user) return <Navigate to="/login" />;
  if (superAdminOnly && user.role !== 'super_admin') return <Navigate to="/" />;
  if (adminOnly && !['admin', 'super_admin'].includes(user.role)) return <Navigate to="/" />;
  return children;
};

const HomeRedirect = () => {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Navigate to="/login" />;
  if (user.role === 'super_admin') return <Navigate to="/admin/system-overview" />;
  if (user.role === 'admin') return <Navigate to="/admin/command-center" />;
  if (user.role === 'commander') return <Navigate to="/commander/dashboard" />;
  return <Navigate to="/officer/dashboard" />;
};

function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<HomeRedirect />} />

            {/* PUBLIC routes — no authentication */}
            <Route path="/report-crime" element={<PublicReportPage />} />
            <Route path="/track" element={<TrackStatusPage />} />
            <Route path="/track/:code" element={<TrackStatusPage />} />

            {/* Civilian accounts (v62) — public */}
            <Route path="/civilian/register" element={<CivilianRegisterPage />} />
            <Route path="/civilian/verify" element={<CivilianVerifyPage />} />
            <Route path="/civilian/login" element={<CivilianLoginPage />} />

            {/* Civilian portal (v63) — token-protected, app-style layout */}
            <Route
              path="/civilian"
              element={<CivilianPrivateRoute><CivilianLayout /></CivilianPrivateRoute>}
            >
              <Route path="dashboard" element={<CivilianDashboardPage />} />
              <Route path="submit" element={<PublicReportPage embedded />} />
              <Route path="my-reports" element={<CivilianMyReportsPage />} />
              <Route path="report/:code" element={<CivilianReportDetailPage />} />
              <Route path="settings" element={<CivilianSettingsPage />} />
            </Route>

            <Route path="/login" element={<LoginPage />} />

            {/* Admin + Super Admin routes */}
            <Route path="/admin" element={<PrivateRoute adminOnly><DashboardLayout /></PrivateRoute>}>
              <Route path="command-center" element={<CommandCenter />} />
              <Route path="reports" element={<ReportsPage />} />
              <Route path="tactical-map" element={<TacticalMapPage />} />
              <Route path="ai-predictions" element={<AIPredictionsPage />} />
              <Route path="personnel" element={<PersonnelPage />} />
              <Route path="civilians" element={<CivilianRegistryPage />} />
              <Route path="evidence-archive" element={<EvidenceArchivePage />} />
              <Route path="commander-performance" element={<CommanderPerformancePage />} />
              <Route path="officer-performance" element={<OfficerPerformancePage />} />
              <Route path="audit-trail" element={<AuditTrailPage />} />
              <Route path="alerts" element={<AlertsPage />} />
              <Route path="send-order" element={<SendOrderPage />} />
              <Route path="messages" element={<ChatPage />} />
              <Route path="settings" element={<SettingsPage />} />
              <Route path="incoming-public-reports" element={<IncomingPublicReportsPage />} />
              {/* Super Admin only */}
              <Route path="system-overview" element={<SystemOverviewPage />} />
              <Route path="user-management" element={<UserManagementPage />} />
              <Route path="civilian-management" element={<CivilianManagementPage />} />
              <Route path="activity-logs" element={<ActivityLogsPage />} />
            </Route>

            {/* Officer routes */}
            <Route path="/officer" element={<PrivateRoute><DashboardLayout /></PrivateRoute>}>
              <Route path="dashboard" element={<OfficerDashboard />} />
              <Route path="submit-report" element={<SubmitReportPage />} />
              <Route path="my-reports" element={<ReportsPage />} />
              <Route path="district-map" element={<TacticalMapPage />} />
              <Route path="alerts" element={<OfficerAlertsPage />} />
              <Route path="evidence-archive" element={<EvidenceArchivePage />} />
              <Route path="orders" element={<OrdersInboxPage />} />
              <Route path="incoming-reports" element={<IncomingPublicReportsPage />} />
              <Route path="manage-commanders" element={<ManageCommandersPage />} />
              <Route path="commander-performance" element={<CommanderPerformancePage />} />
              <Route path="messages" element={<ChatPage />} />
              <Route path="settings" element={<SettingsPage />} />
            </Route>

            {/* Commander routes — separate parallel route block */}
            <Route path="/commander" element={<PrivateRoute><DashboardLayout /></PrivateRoute>}>
              <Route path="dashboard" element={<CommanderDashboard />} />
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