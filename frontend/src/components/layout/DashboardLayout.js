import React, { useState, useEffect, useRef } from 'react';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useThemeMode } from '../../context/ThemeContext';
import { getSocket } from '../../services/socket';
import { alertsAPI } from '../../services/api';
import {
  Box, Drawer, AppBar, Toolbar, Typography, List, ListItem, ListItemButton,
  ListItemIcon, ListItemText, Avatar, IconButton, Badge, Tooltip, ToggleButtonGroup,
  ToggleButton, Divider, Snackbar, Alert, Button
} from '@mui/material';
import {
  Shield, Dashboard, Description, Map, NotificationsActive, Psychology,
  BarChart, People, Settings, LightMode, DarkMode, Notifications, Logout,
  AddCircle, MyLocation,
} from '@mui/icons-material';

const DRAWER_WIDTH = 220;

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
  { section: 'Administration', items: [
    { label: 'Personnel', icon: <People />, path: '/admin/personnel' },
  ]},
];

const officerMenu = [
  { section: 'Officer menu', items: [
    { label: 'My dashboard', icon: <Dashboard />, path: '/officer/dashboard' },
    { label: 'File new report', icon: <AddCircle />, path: '/officer/submit-report' },
    { label: 'My reports', icon: <Description />, path: '/officer/my-reports' },
    { label: 'District map', icon: <Map />, path: '/officer/district-map' },
    { label: 'Alerts', icon: <NotificationsActive />, path: '/officer/alerts' },
  ]},
];

const DashboardLayout = () => {
  const { user, logout, isAdmin } = useAuth();
  const { mode, toggleTheme } = useThemeMode();
  const navigate = useNavigate();
  const location = useLocation();
  const [unreadCount, setUnreadCount] = useState(0);
  const [snackbar, setSnackbar] = useState(null);
  const [alarmActive, setAlarmActive] = useState(false);

  // Web Audio refs for the alarm sound
  const audioCtxRef = useRef(null);
  const alarmTimerRef = useRef(null);
  const alarmStopRef = useRef(null);

  const menu = isAdmin ? adminMenu : officerMenu;

  /**
   * Play a repeating two-tone alarm beep.
   * Auto-stops after 60 seconds (1 minute), per requirements.
   */
  const playAlarm = () => {
    try {
      if (!audioCtxRef.current) {
        audioCtxRef.current = new (window.AudioContext || window.webkitAudioContext)();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') ctx.resume();

      setAlarmActive(true);
      let stopped = false;

      const beep = () => {
        if (stopped) return;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.type = 'square';
        osc.frequency.setValueAtTime(880, ctx.currentTime);
        osc.frequency.setValueAtTime(660, ctx.currentTime + 0.25);
        gain.gain.setValueAtTime(0.25, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.5);
        osc.start(ctx.currentTime);
        osc.stop(ctx.currentTime + 0.5);
      };

      // Beep immediately, then every 1.2 seconds
      beep();
      const interval = setInterval(beep, 1200);

      // Function to stop the alarm
      const stop = () => {
        stopped = true;
        clearInterval(interval);
        setAlarmActive(false);
      };
      alarmStopRef.current = stop;

      // Clear any previous auto-stop timer, set a fresh 60s timer
      if (alarmTimerRef.current) clearTimeout(alarmTimerRef.current);
      alarmTimerRef.current = setTimeout(stop, 60000);
    } catch (err) {
      console.warn('Could not play alarm sound:', err.message);
    }
  };

  const stopAlarm = () => {
    if (alarmStopRef.current) alarmStopRef.current();
    if (alarmTimerRef.current) clearTimeout(alarmTimerRef.current);
  };

  useEffect(() => {
    const fetchAlerts = async () => {
      try {
        const res = await alertsAPI.list({ limit: 1 });
        setUnreadCount(res.data.unread_count || 0);
      } catch {}
    };
    fetchAlerts();
    const interval = setInterval(fetchAlerts, 30000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;

    // P1 Critical alert — red snackbar + alarm sound
    const handleCriticalAlert = (data) => {
      setUnreadCount(c => c + 1);
      setSnackbar({
        severity: 'error',
        message: data.message,
      });
      if (data.sound) playAlarm();
    };

    // Crime cluster alert — orange snackbar + alarm sound (admins only get sound)
    const handleClusterAlert = (data) => {
      setUnreadCount(c => c + 1);
      setSnackbar({
        severity: 'warning',
        message: data.message,
      });
      if (data.sound) playAlarm();
    };

    // Non-critical report stored — silent, just bump the badge
    const handleReportStored = () => {
      setUnreadCount(c => c + 1);
    };

    socket.on('critical_alert', handleCriticalAlert);
    socket.on('cluster_alert', handleClusterAlert);
    socket.on('report_stored', handleReportStored);

    return () => {
      socket.off('critical_alert', handleCriticalAlert);
      socket.off('cluster_alert', handleClusterAlert);
      socket.off('report_stored', handleReportStored);
    };
  }, []);

  const initials = user?.full_name
    ?.split(' ').slice(0, 2).map(n => n[0]).join('').toUpperCase() || '?';

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh', bgcolor: 'background.default' }}>
      {/* Top status bar */}
      <Box sx={{
        position: 'fixed', top: 0, left: 0, right: 0, zIndex: 1300,
        bgcolor: mode === 'light' ? '#F0F4F9' : '#060A0E',
        color: 'text.secondary',
        borderBottom: '1px solid', borderColor: 'divider',
        px: 2, py: 0.5,
        display: 'flex', justifyContent: 'space-between', fontSize: 10, letterSpacing: 0.5,
      }}>
        <Box sx={{ display: 'flex', gap: 2 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
            <Box sx={{ width: 6, height: 6, borderRadius: '50%', bgcolor: 'success.main' }} />
            System online
          </Box>
          {unreadCount > 0 && (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
              <Box sx={{ width: 6, height: 6, borderRadius: '50%', bgcolor: 'error.main' }} />
              {unreadCount} active alerts
            </Box>
          )}
        </Box>
        <Box sx={{ display: 'flex', gap: 2 }}>
          <Typography variant="caption" sx={{ color: 'warning.main', fontWeight: 500, letterSpacing: 1 }}>
            // LAW ENFORCEMENT USE //
          </Typography>
          <span className="mono">{new Date().toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).toUpperCase()} EAT</span>
        </Box>
      </Box>

      {/* Main app bar */}
      <AppBar position="fixed" elevation={0} sx={{
        top: 28, width: '100%', bgcolor: 'background.paper',
        borderBottom: '1px solid', borderColor: 'divider', color: 'text.primary',
      }}>
        <Toolbar variant="dense" sx={{ minHeight: 56 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexGrow: 1 }}>
            <Box sx={{
              width: 34, height: 34, borderRadius: 1,
              bgcolor: mode === 'light' ? '#EFF6FF' : '#1E3A5F',
              color: 'primary.dark', display: 'flex',
              alignItems: 'center', justifyContent: 'center',
              border: '1px solid', borderColor: mode === 'light' ? '#BFDBFE' : '#2A4A6B',
            }}>
              <Shield sx={{ fontSize: 18 }} />
            </Box>
            <Box>
              <Typography sx={{ fontSize: 13, fontWeight: 500 }}>
                Crime intelligence platform
              </Typography>
              <Typography sx={{ fontSize: 9, letterSpacing: 1.5, textTransform: 'uppercase', color: 'text.secondary' }}>
                SPF · {isAdmin ? 'Operations command' : 'Field terminal'}
              </Typography>
            </Box>
          </Box>

          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
            <ToggleButtonGroup
              value={mode} exclusive size="small"
              onChange={(e, val) => val && val !== mode && toggleTheme()}
              sx={{ '& .MuiToggleButton-root': { px: 1.2, py: 0.3, fontSize: 10 } }}
            >
              <ToggleButton value="light"><LightMode sx={{ fontSize: 14, mr: 0.5 }} /> Light</ToggleButton>
              <ToggleButton value="dark"><DarkMode sx={{ fontSize: 14, mr: 0.5 }} /> Dark</ToggleButton>
            </ToggleButtonGroup>

            <Tooltip title={`${unreadCount} unread alerts — click to view`}>
              <IconButton
                size="small"
                onClick={() => navigate(isAdmin ? '/admin/alerts' : '/officer/alerts')}
              >
                <Badge badgeContent={unreadCount} color="error">
                  <Notifications sx={{ fontSize: 20, color: unreadCount > 0 ? 'warning.main' : 'text.secondary' }} />
                </Badge>
              </IconButton>
            </Tooltip>

            <Box sx={{
              display: 'flex', alignItems: 'center', gap: 1,
              px: 1.5, py: 0.5, borderRadius: 0.5,
              bgcolor: mode === 'light' ? '#F8FAFC' : '#1A2530',
              border: '1px solid', borderColor: 'divider',
            }}>
              <Avatar sx={{
                width: 24, height: 24, fontSize: 10, fontWeight: 500,
                bgcolor: mode === 'light' ? '#EFF6FF' : '#1E3A5F',
                color: 'primary.dark', borderRadius: 0.5,
              }}>
                {initials}
              </Avatar>
              <Box>
                <Typography sx={{ fontSize: 11, fontWeight: 500, lineHeight: 1.2 }}>
                  {user?.rank} {user?.full_name?.split(' ')[0]}
                </Typography>
                <Typography sx={{ fontSize: 9, color: 'text.secondary', lineHeight: 1.2 }}>
                  {user?.service_id}
                </Typography>
              </Box>
            </Box>

            <Tooltip title="Logout">
              <IconButton size="small" onClick={logout}>
                <Logout sx={{ fontSize: 18 }} />
              </IconButton>
            </Tooltip>
          </Box>
        </Toolbar>
      </AppBar>

      {/* Sidebar */}
      <Drawer
        variant="permanent"
        sx={{
          width: DRAWER_WIDTH,
          flexShrink: 0,
          '& .MuiDrawer-paper': {
            width: DRAWER_WIDTH, boxSizing: 'border-box',
            mt: '84px', height: 'calc(100% - 84px)',
            bgcolor: 'background.paper', borderRight: '1px solid', borderColor: 'divider',
          },
        }}
      >
        <List dense sx={{ p: 1 }}>
          {menu.map((section, si) => (
            <Box key={si}>
              <Typography sx={{
                fontSize: 9, letterSpacing: 1.2, textTransform: 'uppercase',
                color: 'text.disabled', fontWeight: 500, px: 1.5, pt: 1.2, pb: 0.5,
              }}>
                {section.section}
              </Typography>
              {section.items.map((item) => {
                const active = location.pathname === item.path;
                return (
                  <ListItem key={item.path} disablePadding>
                    <ListItemButton
                      onClick={() => navigate(item.path)}
                      sx={{
                        borderRadius: 0.5,
                        borderLeft: '2px solid',
                        borderLeftColor: active ? 'primary.main' : 'transparent',
                        bgcolor: active ? (mode === 'light' ? '#EFF6FF' : '#131F2B') : 'transparent',
                        color: active ? 'primary.dark' : 'text.secondary',
                        '&:hover': { bgcolor: 'action.hover' },
                        py: 0.8, px: 1.2,
                      }}
                    >
                      <ListItemIcon sx={{ minWidth: 32, color: 'inherit' }}>
                        {React.cloneElement(item.icon, { sx: { fontSize: 18 } })}
                      </ListItemIcon>
                      <ListItemText primary={item.label} primaryTypographyProps={{
                        fontSize: 12, fontWeight: active ? 500 : 400
                      }} />
                    </ListItemButton>
                  </ListItem>
                );
              })}
            </Box>
          ))}
        </List>
      </Drawer>

      {/* Content */}
      <Box component="main" sx={{
        flexGrow: 1, p: 3, mt: '84px',
        width: { sm: `calc(100% - ${DRAWER_WIDTH}px)` },
        minHeight: 'calc(100vh - 84px)',
      }}>
        <Outlet />
      </Box>

      {/* Real-time alert snackbar */}
      <Snackbar
        open={!!snackbar}
        autoHideDuration={alarmActive ? null : 8000}
        onClose={(e, reason) => { if (reason !== 'clickaway') setSnackbar(null); }}
        anchorOrigin={{ vertical: 'top', horizontal: 'right' }}
        sx={{ mt: 6 }}
      >
        {snackbar && (
          <Alert
            severity={snackbar.severity}
            variant="filled"
            onClose={() => setSnackbar(null)}
            action={
              alarmActive ? (
                <Button
                  size="small" color="inherit" variant="outlined"
                  onClick={() => { stopAlarm(); }}
                  sx={{ borderColor: 'rgba(255,255,255,0.6)', fontSize: 11 }}
                >
                  Stop alarm
                </Button>
              ) : null
            }
            sx={{ maxWidth: 420 }}
          >
            {snackbar.message}
          </Alert>
        )}
      </Snackbar>
    </Box>
  );
};

export default DashboardLayout;
