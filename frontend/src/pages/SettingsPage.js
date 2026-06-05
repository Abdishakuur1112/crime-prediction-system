import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { meAPI } from '../services/api';
import {
  Box, Card, Typography, TextField, Button, Grid, Alert, CircularProgress,
  Divider, Chip, Avatar, IconButton, InputAdornment,
} from '@mui/material';
import {
  Person, Lock, Save, Email, Phone, Badge, LocationCity, Visibility, VisibilityOff,
  CheckCircle, Settings as SettingsIcon,
} from '@mui/icons-material';

const SettingsPage = () => {
  const { user, setUser } = useAuth();

  // Profile state
  const [profile, setProfile] = useState({
    full_name: user?.full_name || '',
    phone: user?.phone || '',
  });
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState(null);

  // Password state
  const [pwd, setPwd] = useState({ current: '', next: '', confirm: '' });
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNext, setShowNext] = useState(false);
  const [savingPwd, setSavingPwd] = useState(false);
  const [pwdMsg, setPwdMsg] = useState(null);

  const initials = (user?.full_name || '?').split(' ').map(p => p[0]).slice(0, 2).join('').toUpperCase();
  const isAdmin = user?.role === 'admin';

  const handleSaveProfile = async () => {
    setProfileMsg(null);
    if (!profile.full_name.trim()) {
      setProfileMsg({ severity: 'error', text: 'Full name is required.' });
      return;
    }
    setSavingProfile(true);
    try {
      const res = await meAPI.updateProfile(profile);
      // Update auth context + localStorage
      if (setUser && res.data.user) {
        const updated = { ...user, ...res.data.user };
        setUser(updated);
        localStorage.setItem('user', JSON.stringify(updated));
      }
      setProfileMsg({ severity: 'success', text: res.data.message });
    } catch (err) {
      setProfileMsg({ severity: 'error', text: err.response?.data?.message || 'Failed to update profile.' });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async () => {
    setPwdMsg(null);
    if (!pwd.current || !pwd.next || !pwd.confirm) {
      setPwdMsg({ severity: 'error', text: 'All fields are required.' });
      return;
    }
    if (pwd.next.length < 8) {
      setPwdMsg({ severity: 'error', text: 'New password must be at least 8 characters.' });
      return;
    }
    if (pwd.next !== pwd.confirm) {
      setPwdMsg({ severity: 'error', text: 'Passwords do not match.' });
      return;
    }
    setSavingPwd(true);
    try {
      await meAPI.changePassword(pwd.current, pwd.next);
      setPwdMsg({ severity: 'success', text: 'Password changed successfully.' });
      setPwd({ current: '', next: '', confirm: '' });
    } catch (err) {
      setPwdMsg({ severity: 'error', text: err.response?.data?.message || 'Failed to change password.' });
    } finally {
      setSavingPwd(false);
    }
  };

  return (
    <Box sx={{ maxWidth: 800 }}>
      {/* Header */}
      <Box sx={{ mb: 3 }}>
        <Typography variant="h5" sx={{ fontWeight: 500 }}>
          <SettingsIcon sx={{ fontSize: 22, mr: 1, verticalAlign: 'middle', color: 'primary.main' }} />
          Settings
        </Typography>
        <Typography variant="caption" color="text.secondary" sx={{ letterSpacing: 1, textTransform: 'uppercase' }}>
          Manage your account &amp; preferences
        </Typography>
      </Box>

      {/* ===== ACCOUNT INFO (read-only) ===== */}
      <Card sx={{ p: 2.5, mb: 2.5 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 2 }}>
          <Avatar sx={{ bgcolor: 'primary.main', width: 56, height: 56, fontSize: 18, fontWeight: 600 }}>
            {initials}
          </Avatar>
          <Box sx={{ flex: 1 }}>
            <Typography variant="h6" sx={{ fontWeight: 500 }}>{user?.full_name}</Typography>
            <Box sx={{ display: 'flex', gap: 0.8, mt: 0.5, flexWrap: 'wrap' }}>
              <Chip
                size="small"
                label={isAdmin ? 'Administrator' : 'Officer'}
                sx={{
                  bgcolor: isAdmin ? '#FEF2F2' : '#EFF6FF',
                  color: isAdmin ? '#991B1B' : '#1E40AF',
                  fontWeight: 500, fontSize: 10, height: 20,
                }}
              />
              {user?.rank && (
                <Chip size="small" label={user.rank} sx={{ bgcolor: '#F1F5F9', fontSize: 10, height: 20 }} />
              )}
            </Box>
          </Box>
        </Box>

        <Divider sx={{ mb: 2 }} />

        <Grid container spacing={2}>
          <Grid item xs={12} sm={6}>
            <Typography sx={{ fontSize: 10, letterSpacing: 1, textTransform: 'uppercase', color: 'text.secondary', mb: 0.5 }}>
              <Badge sx={{ fontSize: 12, verticalAlign: 'middle', mr: 0.5 }} />
              Service ID
            </Typography>
            <Typography sx={{ fontSize: 13, fontFamily: 'JetBrains Mono, monospace' }}>{user?.service_id}</Typography>
          </Grid>
          <Grid item xs={12} sm={6}>
            <Typography sx={{ fontSize: 10, letterSpacing: 1, textTransform: 'uppercase', color: 'text.secondary', mb: 0.5 }}>
              <Email sx={{ fontSize: 12, verticalAlign: 'middle', mr: 0.5 }} />
              Email
            </Typography>
            <Typography sx={{ fontSize: 13 }}>{user?.email}</Typography>
          </Grid>
          {!isAdmin && (
            <Grid item xs={12} sm={6}>
              <Typography sx={{ fontSize: 10, letterSpacing: 1, textTransform: 'uppercase', color: 'text.secondary', mb: 0.5 }}>
                <LocationCity sx={{ fontSize: 12, verticalAlign: 'middle', mr: 0.5 }} />
                District
              </Typography>
              <Typography sx={{ fontSize: 13 }}>{user?.district_name || 'Not assigned'}</Typography>
            </Grid>
          )}
        </Grid>
      </Card>

      {/* ===== EDIT PROFILE ===== */}
      <Card sx={{ p: 2.5, mb: 2.5 }}>
        <Typography sx={{ fontSize: 11, letterSpacing: 1, textTransform: 'uppercase', color: 'text.secondary', fontWeight: 500, mb: 0.3 }}>
          <Person sx={{ fontSize: 13, verticalAlign: 'middle', mr: 0.5 }} />
          Edit Profile
        </Typography>
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 2 }}>
          Update your display name and phone number
        </Typography>

        {profileMsg && <Alert severity={profileMsg.severity} sx={{ mb: 2 }}>{profileMsg.text}</Alert>}

        <Grid container spacing={2}>
          <Grid item xs={12} sm={6}>
            <TextField
              fullWidth size="small" required
              label="Full name"
              value={profile.full_name}
              onChange={(e) => setProfile({ ...profile, full_name: e.target.value })}
            />
          </Grid>
          <Grid item xs={12} sm={6}>
            <TextField
              fullWidth size="small"
              label="Phone number"
              value={profile.phone}
              onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
              placeholder="+252 ..."
              InputProps={{
                startAdornment: <InputAdornment position="start"><Phone sx={{ fontSize: 16 }} /></InputAdornment>
              }}
            />
          </Grid>
        </Grid>

        <Box sx={{ display: 'flex', justifyContent: 'flex-end', mt: 2 }}>
          <Button
            variant="contained" size="small"
            startIcon={savingProfile ? <CircularProgress size={14} color="inherit" /> : <Save />}
            onClick={handleSaveProfile}
            disabled={savingProfile}
          >
            {savingProfile ? 'Saving...' : 'Save changes'}
          </Button>
        </Box>
      </Card>

      {/* ===== CHANGE PASSWORD ===== */}
      <Card sx={{ p: 2.5 }}>
        <Typography sx={{ fontSize: 11, letterSpacing: 1, textTransform: 'uppercase', color: 'text.secondary', fontWeight: 500, mb: 0.3 }}>
          <Lock sx={{ fontSize: 13, verticalAlign: 'middle', mr: 0.5 }} />
          Change Password
        </Typography>
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 2 }}>
          Use a strong password (minimum 8 characters)
        </Typography>

        {pwdMsg && <Alert severity={pwdMsg.severity} sx={{ mb: 2 }}>{pwdMsg.text}</Alert>}

        <Grid container spacing={2}>
          <Grid item xs={12}>
            <TextField
              fullWidth size="small" required
              type={showCurrent ? 'text' : 'password'}
              label="Current password"
              value={pwd.current}
              onChange={(e) => setPwd({ ...pwd, current: e.target.value })}
              InputProps={{
                endAdornment: (
                  <IconButton size="small" onClick={() => setShowCurrent(v => !v)}>
                    {showCurrent ? <VisibilityOff sx={{ fontSize: 18 }} /> : <Visibility sx={{ fontSize: 18 }} />}
                  </IconButton>
                ),
              }}
            />
          </Grid>
          <Grid item xs={12} sm={6}>
            <TextField
              fullWidth size="small" required
              type={showNext ? 'text' : 'password'}
              label="New password"
              value={pwd.next}
              onChange={(e) => setPwd({ ...pwd, next: e.target.value })}
              helperText="At least 8 characters"
              InputProps={{
                endAdornment: (
                  <IconButton size="small" onClick={() => setShowNext(v => !v)}>
                    {showNext ? <VisibilityOff sx={{ fontSize: 18 }} /> : <Visibility sx={{ fontSize: 18 }} />}
                  </IconButton>
                ),
              }}
            />
          </Grid>
          <Grid item xs={12} sm={6}>
            <TextField
              fullWidth size="small" required
              type={showNext ? 'text' : 'password'}
              label="Confirm new password"
              value={pwd.confirm}
              onChange={(e) => setPwd({ ...pwd, confirm: e.target.value })}
              error={pwd.confirm.length > 0 && pwd.confirm !== pwd.next}
              helperText={pwd.confirm.length > 0 && pwd.confirm !== pwd.next ? 'Passwords do not match' : ' '}
            />
          </Grid>
        </Grid>

        <Box sx={{ display: 'flex', justifyContent: 'flex-end', mt: 2 }}>
          <Button
            variant="contained" size="small" color="primary"
            startIcon={savingPwd ? <CircularProgress size={14} color="inherit" /> : <CheckCircle />}
            onClick={handleChangePassword}
            disabled={savingPwd}
          >
            {savingPwd ? 'Updating...' : 'Change password'}
          </Button>
        </Box>
      </Card>
    </Box>
  );
};

export default SettingsPage;
