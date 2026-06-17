import React, { useState, useEffect } from 'react';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useThemeMode } from '../../context/ThemeContext';
import { getSocket } from '../../services/socket';
import api, { alertsAPI, ordersAPI, civilianReportsAPI } from '../../services/api';
import {
  Box, Drawer, AppBar, Toolbar, Typography, List, ListItem, ListItemButton,
  ListItemIcon, ListItemText, Avatar, IconButton, Badge, Tooltip, ToggleButtonGroup,
  ToggleButton, Snackbar, Alert, useMediaQuery, useTheme,
} from '@mui/material';
import {
  Dashboard, Description, Map, NotificationsActive, Psychology,
  People, Settings, LightMode, DarkMode, Notifications, Logout,
  Speed, Assessment as AssessmentIcon,
  AddCircle, Forum, Campaign, Inbox, Shield, AdminPanelSettings, History, ManageAccounts,
  Star, Groups, Inventory2, Menu as MenuIcon,
} from '@mui/icons-material';

const SPF_NAVY = '#1B3A6B';
const SPF_NAVY_DARK = '#0F2547';
const SPF_GOLD = '#C9A961';
const DRAWER_WIDTH = 220;

// ===== SUPER ADMIN MENU =====
const superAdminMenu = [
  { section: 'Super Admin', items: [
    { label: 'System Overview', icon: <Shield />, path: '/admin/system-overview' },
    { label: 'User Management', icon: <AdminPanelSettings />, path: '/admin/user-management' },
    { label: 'Civilian Management', icon: <ManageAccounts />, path: '/admin/civilian-management' },
    { label: 'Activity Logs', icon: <History />, path: '/admin/activity-logs' },
  ]},
  { section: 'Communication', items: [
    { label: 'Messages', icon: <Forum />, path: '/admin/messages' },
  ]},
  { section: 'Account', items: [
    { label: 'Settings', icon: <Settings />, path: '/admin/settings' },
  ]},
];

// ===== ADMIN MENU =====
const adminMenu = [
  { section: 'Operations', items: [
    { label: 'Command center', icon: <Dashboard />, path: '/admin/command-center' },
    { label: 'Reports', icon: <Description />, path: '/admin/reports' },
    { label: 'Tactical map', icon: <Map />, path: '/admin/tactical-map' },
  ]},
  { section: 'Intelligence', items: [
    { label: 'AI predictions', icon: <Psychology />, path: '/admin/ai-predictions' },
    { label: 'Alerts', icon: <NotificationsActive />, path: '/admin/alerts' },
  ]},
  { section: 'Communication', items: [
    { label: 'Send Order', icon: <Campaign />, path: '/admin/send-order' },
    { label: 'Messages', icon: <Forum />, path: '/admin/messages' },
  ]},
  { section: 'Administration', items: [
    { label: 'Personnel', icon: <People />, path: '/admin/personnel' },
    { label: 'Civilians', icon: <Groups />, path: '/admin/civilians' },
    { label: 'Evidence Archive', icon: <Inventory2 />, path: '/admin/evidence-archive' },
    { label: 'Commander Performance', icon: <Speed />, path: '/admin/commander-performance' },
    { label: 'Officer Performance', icon: <AssessmentIcon />, path: '/admin/officer-performance' },
    { label: 'Audit Trail', icon: <History />, path: '/admin/audit-trail' },
    { label: 'Settings', icon: <Settings />, path: '/admin/settings' },
  ]},
];

// ===== COMMANDER MENU =====
const commanderMenu = [
  { section: 'Commander menu', items: [
    { label: 'My Assignments', icon: <Star />, path: '/commander/dashboard' },
    { label: 'Settings', icon: <Settings />, path: '/commander/settings' },
  ]},
];

// ===== OFFICER MENU =====
const officerMenu = [
  { section: 'Officer menu', items: [
    { label: 'My dashboard', icon: <Dashboard />, path: '/officer/dashboard' },
    { label: 'File new report', icon: <AddCircle />, path: '/officer/submit-report' },
    { label: 'My reports', icon: <Description />, path: '/officer/my-reports' },
    { label: 'Incoming Reports', icon: <Inbox />, path: '/officer/incoming-reports', badgeKey: 'incoming' },
    { label: 'Manage Commanders', icon: <People />, path: '/officer/manage-commanders' },
    { label: 'Commander Performance', icon: <Speed />, path: '/officer/commander-performance' },
    { label: 'Evidence Archive', icon: <Inventory2 />, path: '/officer/evidence-archive' },
    { label: 'District map', icon: <Map />, path: '/officer/district-map' },
    { label: 'Alerts', icon: <NotificationsActive />, path: '/officer/alerts' },
    { label: 'Orders', icon: <Inbox />, path: '/officer/orders', badgeKey: 'orders' },
    { label: 'Messages', icon: <Forum />, path: '/officer/messages', badgeKey: 'messages' },
    { label: 'Settings', icon: <Settings />, path: '/officer/settings' },
  ]},
];

let _alarmCtx = null;
const playAlarm = (urgent = true) => {
  try {
    _alarmCtx = _alarmCtx || new (window.AudioContext || window.webkitAudioContext)();
    if (_alarmCtx.state === 'suspended') _alarmCtx.resume();
    const ctx = _alarmCtx;
    const beep = (freq, start, dur) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.value = freq;
      const t0 = ctx.currentTime + start;
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(0.35, t0 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(gain); gain.connect(ctx.destination);
      osc.start(t0); osc.stop(t0 + dur + 0.02);
    };
    if (urgent) { beep(880, 0, 0.18); beep(880, 0.25, 0.18); beep(1100, 0.5, 0.28); }
    else { beep(660, 0, 0.22); beep(520, 0.28, 0.3); }
  } catch (e) { /* audio not available */ }
};

const DashboardLayout = () => {
  const { user, logout, isAdmin } = useAuth();
  const { mode, toggleTheme } = useThemeMode();
  const navigate = useNavigate();
  const muiTheme = useTheme();
  const isMobile = useMediaQuery(muiTheme.breakpoints.down('md'));
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const [unreadCount, setUnreadCount] = useState(0);
  const [unreadOrders, setUnreadOrders] = useState(0);
  const [unreadIncoming, setUnreadIncoming] = useState(0);
  const [unreadMessages, setUnreadMessages] = useState(0);
  const [snackbar, setSnackbar] = useState(null);

  const isSuperAdmin = user?.role === 'super_admin';
  const isCommander = user?.role === 'commander';

  // Pick menu based on role
  let menu;
  if (isSuperAdmin) {
    menu = superAdminMenu;
  } else if (isAdmin) {
    menu = adminMenu;
  } else if (isCommander) {
    menu = commanderMenu;
  } else {
    menu = officerMenu;
  }

  const badgeCounts = { orders: unreadOrders, incoming: unreadIncoming, messages: unreadMessages };

  useEffect(() => {
    const fetchCounts = async () => {
      if (isSuperAdmin || isCommander) return;
      try {
        const res = await alertsAPI.list({ limit: 1 });
        setUnreadCount(res.data.unread_count || 0);
      } catch {}
      if (!isAdmin) {
        try {
          const r = await ordersAPI.list();
          setUnreadOrders(r.data.unread_count || 0);
        } catch {}
        try {
          const [ci, rv] = await Promise.all([
            civilianReportsAPI.list({ status: 'pending' }),
            api.get('/commander/officer-cases', { params: { status: 'review' } }),
          ]);
          setUnreadIncoming((ci.data.reports || []).length + (rv.data.cases || []).length);
        } catch {}
      }
    };
    fetchCounts();
    const interval = setInterval(fetchCounts, 30000);
    return () => clearInterval(interval);
  }, [isAdmin, isSuperAdmin, isCommander]);

  useEffect(() => {
    if (location.pathname === '/officer/orders') {
      ordersAPI.list().then(r => setUnreadOrders(r.data.unread_count || 0)).catch(() => {});
    }
    if (location.pathname === '/officer/incoming-reports') {
      Promise.all([
        civilianReportsAPI.list({ status: 'pending' }),
        api.get('/commander/officer-cases', { params: { status: 'review' } }),
      ]).then(([r, rv]) => setUnreadIncoming((r.data.reports || []).length + (rv.data.cases || []).length))
        .catch(() => {});
    }
    if (location.pathname === '/officer/messages' || location.pathname === '/admin/messages') {
      setUnreadMessages(0);
    }
  }, [location.pathname]);

  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;
    const joinRooms = () => {
      if (isAdmin || isSuperAdmin) socket.emit('join_admin_room');
      if (user?.district_id) socket.emit('join_district', user.district_id);
      if (user?.id) socket.emit('join_user', user.id);
    };
    joinRooms();
    socket.on('connect', joinRooms);
    const handleCivilianNew = (data) => {
      if (isAdmin || isSuperAdmin || isCommander) return; // officer Incoming badge only
      setUnreadIncoming(c => c + 1);
      setSnackbar({ severity: data?.severity === 'CRITICAL' ? 'error' : 'info',
        message: data?.message || 'New incoming report' });
    };
    const handleNewReport = (data) => {
      if (isSuperAdmin || isCommander) return;
      setUnreadCount(c => c + 1);
      setUnreadIncoming(c => c + 1);
      setSnackbar({ severity: data.report?.severity === 'P1' ? 'error' : 'warning', message: data.message });
    };
    const handleChatMessage = (data) => {
      if (isSuperAdmin) return;
      if (data?.user_id && user?.id && data.user_id === user.id) return; // skip own messages
      const p = window.location.pathname;
      if (p === '/officer/messages' || p === '/admin/messages') return; // already viewing
      setUnreadMessages(c => c + 1);
    };
    const handleCriticalAlert = (data) => {
      if (isSuperAdmin) return;
      setUnreadCount(c => c + 1);
      if (data?.sound !== false) playAlarm(true);
      setSnackbar({ severity: 'error', message: data.message || 'Critical alert' });
    };
    const handleClusterAlert = (data) => {
      if (isSuperAdmin || isCommander) return;
      setUnreadCount(c => c + 1);
      playAlarm(false);
      setSnackbar({ severity: 'warning', message: data.message || 'Crime cluster detected' });    };
    const handlePendingReview = (data) => {
      if (isSuperAdmin || isCommander) return;
      setUnreadCount(c => c + 1);
      setSnackbar({ severity: 'info', message: data.message || `${data.officer_name} marked ${data.report_code} as resolved.` });
    };
    const handleNewOrder = (data) => {
      if (isCommander) return;
      setUnreadOrders(c => c + 1);
      setSnackbar({ severity: data.priority === 'urgent' ? 'error' : 'info',
        message: data.priority === 'urgent' ? `🚨 URGENT order from ${data.from}: ${data.subject}` : `New order from ${data.from}: ${data.subject}` });
    };
    const handleOrderReply = (data) => {
      const labelMap = { yes_sir: '✅ Yes Sir', acknowledged: '👍 Acknowledged', need_info: '❓ Needs info' };
      setSnackbar({ severity: data.reply_status === 'need_info' ? 'warning' : 'success',
        message: `${data.officer_name} → ${labelMap[data.reply_status] || data.reply_status}: ${data.order_subject}` });
    };
    const handleCommanderAssignment = (data) => {
      // Show only to the targeted commander
      if (!isCommander) return;
      if (data.commander_id && user?.id && data.commander_id !== user.id) return;
      setSnackbar({ severity: 'error', message: data.message });
    };
    const handleCommanderCompleted = (data) => {
      // Show to the dispatching officer
      if (!data.officer_id || data.officer_id !== user?.id) return;
      setSnackbar({ severity: 'success', message: data.message });
    };
    const handleReportSubmitted = (data) => {
      // Commander submitted an investigation report → dispatching officer reviews
      if (!data.officer_id || data.officer_id !== user?.id) return;
      setUnreadCount(c => c + 1);
      setUnreadIncoming(c => c + 1);
      playAlarm(false);
      setSnackbar({ severity: 'info', message: data.message || 'A commander submitted an investigation report for your review.' });
    };
    const handleEvidenceAdded = (data) => {
      // Commander added evidence to a case dispatched by this officer
      if (!data.officer_id || data.officer_id !== user?.id) return;
      setSnackbar({ severity: 'info', message: data.message || 'New evidence added to one of your cases.' });
    };
    const handleAssignmentOverdue = (data) => {
      // Recurring alarm to the dispatching officer until the case is resolved
      if (!data.officer_id || data.officer_id !== user?.id) return;
      setUnreadCount(c => c + 1);
      playAlarm(true);
      setSnackbar({ severity: 'error', message: data.message || 'A dispatched case is overdue.' });
    };
    const handleAssignmentReminder = (data) => {
      // Nudge shown to the targeted commander
      if (!isCommander) return;
      if (data.commander_id && user?.id && data.commander_id !== user.id) return;
      playAlarm(false);
      setSnackbar({ severity: 'warning', message: data.message || 'Reminder: open your assigned case.' });
    };
    socket.on('new_report', handleNewReport);
    socket.on('civilian_new_report', handleCivilianNew);
    socket.on('civilian_critical_alert', handleCivilianNew);
    socket.on('chat_message', handleChatMessage);
    socket.on('critical_alert', handleCriticalAlert);
    socket.on('cluster_alert', handleClusterAlert);
    socket.on('pending_review_alert', handlePendingReview);
    socket.on('new_order', handleNewOrder);
    socket.on('order_reply', handleOrderReply);
    socket.on('commander_assignment', handleCommanderAssignment);
    socket.on('commander_completed', handleCommanderCompleted);
    socket.on('assignment_overdue', handleAssignmentOverdue);
    socket.on('assignment_reminder', handleAssignmentReminder);
    socket.on('commander_report_submitted', handleReportSubmitted);
    socket.on('case_evidence_added', handleEvidenceAdded);
    return () => {
      socket.off('new_report', handleNewReport);
      socket.off('civilian_new_report', handleCivilianNew);
      socket.off('civilian_critical_alert', handleCivilianNew);
      socket.off('chat_message', handleChatMessage);
      socket.off('commander_report_submitted', handleReportSubmitted);
      socket.off('case_evidence_added', handleEvidenceAdded);
      socket.off('connect', joinRooms);
      socket.off('critical_alert', handleCriticalAlert);
      socket.off('cluster_alert', handleClusterAlert);
      socket.off('pending_review_alert', handlePendingReview);
      socket.off('new_order', handleNewOrder);
      socket.off('order_reply', handleOrderReply);
      socket.off('commander_assignment', handleCommanderAssignment);
      socket.off('commander_completed', handleCommanderCompleted);
      socket.off('assignment_overdue', handleAssignmentOverdue);
      socket.off('assignment_reminder', handleAssignmentReminder);
    };
  }, [isAdmin, isSuperAdmin, isCommander, user]);

  const initials = user?.full_name?.split(' ').slice(0, 2).map(n => n[0]).join('').toUpperCase() || '?';

  // Role label for header
  let roleLabel = 'Field Terminal';
  if (isSuperAdmin) roleLabel = 'System Administration';
  else if (isAdmin) roleLabel = 'Operations Command';
  else if (isCommander) roleLabel = 'Commander Console';

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh', bgcolor: 'background.default' }}>
      {/* Top status bar */}
      <Box sx={{
        position: 'fixed', top: 0, left: 0, right: 0, zIndex: 1300,
        bgcolor: mode === 'light' ? '#0F2547' : '#08172E',
        color: SPF_GOLD, borderBottom: `1px solid ${SPF_GOLD}40`,
        px: 2, py: 0.5, display: 'flex', justifyContent: 'space-between',
        fontSize: 10, letterSpacing: 0.5, fontFamily: 'JetBrains Mono, monospace',
      }}>
        <Box sx={{ display: 'flex', gap: 2 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
            <Box sx={{ width: 6, height: 6, borderRadius: '50%', bgcolor: '#22C55E' }} />
            System online
          </Box>
          {unreadCount > 0 && !isSuperAdmin && !isCommander && (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
              <Box sx={{ width: 6, height: 6, borderRadius: '50%', bgcolor: 'error.main' }} />
              {unreadCount} active alerts
            </Box>
          )}
        </Box>
        <Box sx={{ display: 'flex', gap: 2 }}>
          <Typography variant="caption" sx={{ color: SPF_GOLD, fontWeight: 500, letterSpacing: 1, display: { xs: 'none', md: 'block' } }}>
            // LAW ENFORCEMENT USE //
          </Typography>
          <span>{new Date().toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).toUpperCase()} EAT</span>
        </Box>
      </Box>

      {/* Main app bar */}
      <AppBar position="fixed" elevation={0} sx={{
        top: 28, width: '100%',
        background: `linear-gradient(135deg, ${SPF_NAVY} 0%, ${SPF_NAVY_DARK} 100%)`,
        color: 'white', borderBottom: `2px solid ${SPF_GOLD}`,
      }}>
        <Toolbar variant="dense" sx={{ minHeight: 60 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexGrow: 1 }}>
            {isMobile && (
              <IconButton onClick={() => setMobileOpen(true)} sx={{ color: 'white', mr: 0.5 }}>
                <MenuIcon />
              </IconButton>
            )}
            <Box sx={{
              width: 44, height: 44, borderRadius: '50%',
              bgcolor: 'rgba(255,255,255,0.95)', display: 'flex', alignItems: 'center', justifyContent: 'center',
              border: `2px solid ${SPF_GOLD}`, boxShadow: '0 2px 8px rgba(0,0,0,0.3)',
            }}>
              <Box component="img" src="/cip_logo.png" alt="CIP" sx={{ width: 34, height: 34, objectFit: 'contain' }} />
            </Box>
            <Box sx={{ display: { xs: 'none', sm: 'block' } }}>
              <Typography sx={{ fontSize: 14, fontWeight: 600, color: 'white' }}>
                Crime Intelligence Platform
              </Typography>
              <Typography sx={{ fontSize: 9, letterSpacing: 2, textTransform: 'uppercase', color: SPF_GOLD, fontWeight: 500 }}>
                {roleLabel}
              </Typography>
            </Box>
          </Box>

          <Box sx={{ display: 'flex', alignItems: 'center', gap: { xs: 0.5, md: 1.5 } }}>
            <ToggleButtonGroup value={mode} exclusive size="small"
              onChange={(e, val) => val && val !== mode && toggleTheme()}
              sx={{ display: { xs: 'none', sm: 'flex' }, '& .MuiToggleButton-root': { px: 1.2, py: 0.3, fontSize: 10,
                color: 'rgba(255,255,255,0.7)', borderColor: 'rgba(255,255,255,0.2)',
                '&.Mui-selected': { bgcolor: 'rgba(255,255,255,0.15)', color: 'white' } } }}>
              <ToggleButton value="light"><LightMode sx={{ fontSize: 14, mr: 0.5 }} /> Light</ToggleButton>
              <ToggleButton value="dark"><DarkMode sx={{ fontSize: 14, mr: 0.5 }} /> Dark</ToggleButton>
            </ToggleButtonGroup>

            <IconButton size="small" onClick={toggleTheme} sx={{ display: { xs: 'flex', sm: 'none' }, color: 'white' }}>
              {mode === 'dark' ? <LightMode sx={{ fontSize: 18 }} /> : <DarkMode sx={{ fontSize: 18 }} />}
            </IconButton>

            {!isSuperAdmin && !isCommander && (
              <Tooltip title={`${unreadCount} unread alerts`}>
                <IconButton size="small" onClick={() => navigate(isAdmin ? '/admin/alerts' : '/officer/alerts')} sx={{ color: 'white' }}>
                  <Badge badgeContent={unreadCount} color="error">
                    <Notifications sx={{ fontSize: 20 }} />
                  </Badge>
                </IconButton>
              </Tooltip>
            )}

            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, px: { xs: 0.5, md: 1.5 }, py: 0.5, borderRadius: 0.5,
              bgcolor: 'rgba(0,0,0,0.2)', border: `1px solid ${SPF_GOLD}40` }}>
              <Avatar sx={{ width: 26, height: 26, fontSize: 10, fontWeight: 600,
                bgcolor: SPF_GOLD, color: SPF_NAVY_DARK }}>
                {initials}
              </Avatar>
              <Box sx={{ display: { xs: 'none', sm: 'block' } }}>
                <Typography sx={{ fontSize: 11, fontWeight: 500, lineHeight: 1.2, color: 'white' }}>
                  {user?.rank} {user?.full_name?.split(' ')[0]}
                </Typography>
                <Typography sx={{ fontSize: 9, color: SPF_GOLD, lineHeight: 1.2, fontFamily: 'JetBrains Mono, monospace' }}>
                  {user?.service_id} {isSuperAdmin && '· SA'}{isCommander && '· CMD'}
                </Typography>
              </Box>
            </Box>

            <Tooltip title="Logout">
              <IconButton size="small" onClick={logout} sx={{ color: 'white' }}>
                <Logout sx={{ fontSize: 18 }} />
              </IconButton>
            </Tooltip>
          </Box>
        </Toolbar>
      </AppBar>

      {/* Sidebar — responsive: temporary on mobile, permanent on desktop */}
      {(() => {
        const drawerContent = (
          <>
            <List dense sx={{ p: 1 }}>
              {menu.map((section, si) => (
                <Box key={si}>
                  <Typography sx={{
                    fontSize: 9, letterSpacing: 1.2, textTransform: 'uppercase',
                    color: section.section === 'Super Admin' ? '#92400E'
                      : section.section === 'Commander menu' ? '#5B21B6'
                      : 'text.disabled',
                    fontWeight: (section.section === 'Super Admin' || section.section === 'Commander menu') ? 600 : 500,
                    px: 1.5, pt: 1.2, pb: 0.5,
                  }}>
                    {section.section}
                  </Typography>
                  {section.items.map((item) => {
                    const active = location.pathname === item.path;
                    const badge = item.badgeKey ? badgeCounts[item.badgeKey] : 0;
                    return (
                      <ListItem key={item.path} disablePadding>
                        <ListItemButton onClick={() => { navigate(item.path); setMobileOpen(false); }}
                          sx={{
                            borderRadius: 0.5,
                            borderLeft: '2px solid',
                            borderLeftColor: active ? SPF_GOLD : 'transparent',
                            bgcolor: active ? (mode === 'light' ? '#EEF2F8' : 'rgba(201, 169, 97, 0.08)') : 'transparent',
                            color: active ? SPF_NAVY : 'text.secondary',
                            '&:hover': { bgcolor: 'action.hover' },
                            py: 0.8, px: 1.2,
                          }}>
                          <ListItemIcon sx={{ minWidth: 32, color: 'inherit' }}>
                            {badge > 0 ? (
                              <Badge badgeContent={badge} color="error" overlap="circular"
                                sx={{ '& .MuiBadge-badge': { fontSize: 9, height: 16, minWidth: 16 } }}>
                                {React.cloneElement(item.icon, { sx: { fontSize: 18 } })}
                              </Badge>
                            ) : (
                              React.cloneElement(item.icon, { sx: { fontSize: 18 } })
                            )}
                          </ListItemIcon>
                          <ListItemText primary={item.label} primaryTypographyProps={{
                            fontSize: 12, fontWeight: active ? 600 : 400,
                          }} />
                        </ListItemButton>
                      </ListItem>
                    );
                  })}
                </Box>
              ))}
            </List>

            <Box sx={{
              position: 'absolute', bottom: 0, left: 0, right: 0,
              p: 1.5, borderTop: '1px solid', borderColor: 'divider',
              textAlign: 'center', bgcolor: mode === 'light' ? '#F4F7FA' : 'background.default',
            }}>
              <Typography sx={{ fontSize: 9, letterSpacing: 1, color: SPF_NAVY, fontStyle: 'italic', fontWeight: 500 }}>
                Kahortag iyo U adeegid
              </Typography>
              <Typography sx={{ fontSize: 8, color: 'text.disabled', mt: 0.2 }}>
                Protect &amp; Serve
              </Typography>
            </Box>
          </>
        );

        return isMobile ? (
          <Drawer
            variant="temporary"
            open={mobileOpen}
            onClose={() => setMobileOpen(false)}
            ModalProps={{ keepMounted: true }}
            sx={{
              '& .MuiDrawer-paper': {
                width: DRAWER_WIDTH, boxSizing: 'border-box',
                bgcolor: 'background.paper',
              },
            }}
          >
            {drawerContent}
          </Drawer>
        ) : (
          <Drawer variant="permanent" sx={{
            width: DRAWER_WIDTH, flexShrink: 0,
            '& .MuiDrawer-paper': {
              width: DRAWER_WIDTH, boxSizing: 'border-box',
              mt: '88px', height: 'calc(100% - 88px)',
              bgcolor: 'background.paper', borderRight: '1px solid', borderColor: 'divider',
            },
          }}>
            {drawerContent}
          </Drawer>
        );
      })()}

      <Box component="main" sx={{
        flexGrow: 1, p: { xs: 1.5, md: 3 }, mt: '88px',
        width: { md: `calc(100% - ${DRAWER_WIDTH}px)` },
        minHeight: 'calc(100vh - 88px)',
        overflowX: 'hidden',
      }}>
        <Outlet />
      </Box>

      <Snackbar open={!!snackbar} autoHideDuration={6000} onClose={() => setSnackbar(null)}
        anchorOrigin={{ vertical: 'top', horizontal: 'right' }} sx={{ mt: 6 }}>
        {snackbar && (
          <Alert severity={snackbar.severity} onClose={() => setSnackbar(null)} variant="filled">
            {snackbar.message}
          </Alert>
        )}
      </Snackbar>
    </Box>
  );
};

export default DashboardLayout;
