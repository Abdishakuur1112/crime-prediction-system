// ============================================================
// CivilianLayout.js (v65) — VERTICAL sidebar shell for civilian portal
// Sidebar (logo + nav + user) | top bar (page title + avatar) | content
// Mobile: sidebar collapses into a temporary Drawer (hamburger).
// ============================================================

import React, { useState } from 'react';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import {
  AppBar, Toolbar, Box, Typography, Button, Avatar, Menu, MenuItem,
  IconButton, Drawer, List, ListItemButton, ListItemIcon,
  ListItemText, Divider, useMediaQuery, useTheme
} from '@mui/material';
import DashboardIcon from '@mui/icons-material/Dashboard';
import AddCircleIcon from '@mui/icons-material/AddCircle';
import ListAltIcon from '@mui/icons-material/ListAlt';
import SettingsIcon from '@mui/icons-material/Settings';
import LogoutIcon from '@mui/icons-material/Logout';
import MenuIcon from '@mui/icons-material/Menu';
import LightModeIcon from '@mui/icons-material/LightMode';
import DarkModeIcon from '@mui/icons-material/DarkMode';
import {
  getCivilianUser, clearCivilianSession, fileUrl
} from '../../services/civilianAuthApi';
import { useThemeMode } from '../../context/ThemeContext';

const NAVY = '#0d1b2a';
const NAVY_LIGHT = '#1b3a5c';
const SIDEBAR_W = 248;

const NAV = [
  { label: 'Dashboard', path: '/civilian/dashboard', icon: <DashboardIcon /> },
  { label: 'Samee Warbixin', path: '/civilian/submit', icon: <AddCircleIcon /> },
  { label: 'Warbixinnadayda', path: '/civilian/my-reports', icon: <ListAltIcon /> },
  { label: 'Settings', path: '/civilian/settings', icon: <SettingsIcon /> },
];

export default function CivilianLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));

  const user = getCivilianUser() || {};
  const [anchorEl, setAnchorEl] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const { mode, toggleTheme } = useThemeMode();

  const handleLogout = () => {
    clearCivilianSession();
    navigate('/civilian/login', { replace: true });
  };

  const initials = (user.full_name || '?')
    .split(' ').map(s => s[0]).slice(0, 2).join('').toUpperCase();

  const isActive = (path) => location.pathname === path;
  const currentTitle = NAV.find(n => isActive(n.path))?.label || 'SPF Civilian Portal';

  // ---------- Sidebar content (shared by permanent + drawer) ----------
  const sidebarContent = (
    <Box sx={{ height: '100%', display: 'flex', flexDirection: 'column', bgcolor: NAVY, color: 'white' }}>
      {/* Brand */}
      <Box sx={{ p: 2.5, display: 'flex', alignItems: 'center', gap: 1.5 }}>
        <Box component="img" src="/spf_logo.png" alt="SPF" sx={{ width: 42, height: 42, objectFit: 'contain' }} />
        <Box>
          <Typography variant="subtitle1" fontWeight={700} lineHeight={1.1}>
            SPF Portal
          </Typography>
          <Typography variant="caption" sx={{ opacity: 0.7 }}>
            Civilian Portal
          </Typography>
        </Box>
      </Box>

      <Divider sx={{ borderColor: 'rgba(255,255,255,0.1)' }} />

      {/* Nav */}
      <List sx={{ flexGrow: 1, px: 1.5, py: 2 }}>
        {NAV.map((item) => (
          <ListItemButton
            key={item.path}
            onClick={() => { setDrawerOpen(false); navigate(item.path); }}
            sx={{
              borderRadius: 2, mb: 0.5, color: 'white',
              bgcolor: isActive(item.path) ? NAVY_LIGHT : 'transparent',
              '&:hover': { bgcolor: isActive(item.path) ? NAVY_LIGHT : 'rgba(255,255,255,0.08)' },
            }}
          >
            <ListItemIcon sx={{ color: isActive(item.path) ? '#4dabf7' : 'rgba(255,255,255,0.7)', minWidth: 40 }}>
              {item.icon}
            </ListItemIcon>
            <ListItemText
              primary={item.label}
              primaryTypographyProps={{ fontWeight: isActive(item.path) ? 700 : 500, fontSize: 14 }}
            />
          </ListItemButton>
        ))}
      </List>

      <Divider sx={{ borderColor: 'rgba(255,255,255,0.1)' }} />

      {/* User footer */}
      <Box sx={{ p: 2 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 1.5 }}>
          <Avatar src={fileUrl(user.avatar_path)} sx={{ width: 38, height: 38, bgcolor: NAVY_LIGHT, fontSize: 14, fontWeight: 700 }}>
            {initials}
          </Avatar>
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="body2" fontWeight={600} noWrap>{user.full_name}</Typography>
            <Typography variant="caption" sx={{ opacity: 0.7 }} noWrap>{user.phone}</Typography>
          </Box>
        </Box>
        <Button
          fullWidth size="small" startIcon={<LogoutIcon />} onClick={handleLogout}
          sx={{ color: 'white', borderColor: 'rgba(255,255,255,0.3)', justifyContent: 'flex-start' }}
          variant="outlined"
        >
          Ka bax
        </Button>
      </Box>
    </Box>
  );

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh', bgcolor: 'background.default' }}>
      {/* Permanent sidebar (desktop) */}
      {!isMobile && (
        <Box
          component="nav"
          sx={{
            width: SIDEBAR_W, flexShrink: 0,
            position: 'fixed', top: 0, left: 0, bottom: 0,
            pt: 'env(safe-area-inset-top)',
          }}
        >
          {sidebarContent}
        </Box>
      )}

      {/* Mobile drawer */}
      <Drawer anchor="left" open={drawerOpen} onClose={() => setDrawerOpen(false)}
        PaperProps={{ sx: { width: SIDEBAR_W, border: 'none' } }}>
        {sidebarContent}
      </Drawer>

      {/* Main column */}
      <Box sx={{ flexGrow: 1, ml: isMobile ? 0 : `${SIDEBAR_W}px`, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
        {/* Top bar */}
        <AppBar
          position="sticky"
          elevation={0}
          sx={{
            bgcolor: 'background.paper', color: 'text.primary',
            borderBottom: 1, borderColor: 'divider',
            pt: 'env(safe-area-inset-top)',
          }}
        >
          <Toolbar>
            {isMobile && (
              <IconButton edge="start" onClick={() => setDrawerOpen(true)} sx={{ mr: 1 }}>
                <MenuIcon />
              </IconButton>
            )}
            <Typography variant="h6" fontWeight={700} sx={{ flexGrow: 1 }}>
              {currentTitle}
            </Typography>
            <IconButton onClick={toggleTheme} sx={{ mr: 0.5 }} title={mode === 'dark' ? 'Light mode' : 'Dark mode'}>
              {mode === 'dark' ? <LightModeIcon /> : <DarkModeIcon />}
            </IconButton>
            <Typography variant="body2" sx={{ mr: 1.5, color: 'text.secondary', display: { xs: 'none', sm: 'block' } }}>
              Ku soo dhawoow, {user.full_name?.split(' ')[0] || ''}
            </Typography>
            <IconButton onClick={(e) => setAnchorEl(e.currentTarget)} size="small">
              <Avatar src={fileUrl(user.avatar_path)} sx={{ width: 36, height: 36, bgcolor: NAVY_LIGHT, fontSize: 14, fontWeight: 700 }}>
                {initials}
              </Avatar>
            </IconButton>
            <Menu anchorEl={anchorEl} open={!!anchorEl} onClose={() => setAnchorEl(null)}>
              <MenuItem onClick={() => { setAnchorEl(null); navigate('/civilian/settings'); }}>
                <SettingsIcon fontSize="small" sx={{ mr: 1 }} /> Settings
              </MenuItem>
              <Divider />
              <MenuItem onClick={handleLogout}>
                <LogoutIcon fontSize="small" sx={{ mr: 1 }} /> Ka bax
              </MenuItem>
            </Menu>
          </Toolbar>
        </AppBar>

        {/* Page content */}
        <Box sx={{ flexGrow: 1, p: { xs: 2, md: 4 } }}>
          <Outlet />
        </Box>
      </Box>
    </Box>
  );
}
