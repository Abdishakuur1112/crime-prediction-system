// ============================================================
// CivilianSettingsPage.js (v63) — /civilian/settings
// Profile photo upload + edit name/email + change password
// ============================================================

import React, { useEffect, useState, useRef } from 'react';
import {
  Box, Grid, Paper, Typography, TextField, Button, Avatar, Alert,
  Divider, CircularProgress, InputAdornment, IconButton, Stack
} from '@mui/material';
import PhotoCameraIcon from '@mui/icons-material/PhotoCamera';
import SaveIcon from '@mui/icons-material/Save';
import LockResetIcon from '@mui/icons-material/LockReset';
import VisibilityIcon from '@mui/icons-material/Visibility';
import VisibilityOffIcon from '@mui/icons-material/VisibilityOff';
import {
  civilianAuthAPI, getCivilianUser, updateCivilianUser, fileUrl, apiErrorMessage
} from '../../services/civilianAuthApi';

const NAVY = '#0d1b2a';

export default function CivilianSettingsPage() {
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState(getCivilianUser() || {});
  const fileRef = useRef(null);

  // Profile form
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileMsg, setProfileMsg] = useState({ type: '', text: '' });

  // Avatar
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [avatarMsg, setAvatarMsg] = useState({ type: '', text: '' });

  // Password form
  const [curPass, setCurPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [passSaving, setPassSaving] = useState(false);
  const [passMsg, setPassMsg] = useState({ type: '', text: '' });

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const res = await civilianAuthAPI.getMe();
        if (mounted) {
          const u = res.data.user;
          setUser(u);
          setFullName(u.full_name || '');
          setEmail(u.email || '');
          updateCivilianUser(u);
        }
      } catch (err) {
        if (mounted) setProfileMsg({ type: 'error', text: apiErrorMessage(err) });
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => { mounted = false; };
  }, []);

  const handleAvatarSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAvatarMsg({ type: '', text: '' });
    setAvatarUploading(true);
    try {
      const form = new FormData();
      form.append('avatar', file);
      const res = await civilianAuthAPI.uploadAvatar(form);
      const updated = updateCivilianUser({ avatar_path: res.data.avatar_path });
      setUser(updated);
      setAvatarMsg({ type: 'success', text: res.data.message || 'Sawirka waa la cusboonaysiiyay.' });
    } catch (err) {
      setAvatarMsg({ type: 'error', text: apiErrorMessage(err) });
    } finally {
      setAvatarUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleSaveProfile = async () => {
    setProfileMsg({ type: '', text: '' });
    if (!fullName.trim() || fullName.trim().length < 3) {
      setProfileMsg({ type: 'error', text: 'Magaca oo dhamaystiran geli (ugu yaraan 3 xaraf).' });
      return;
    }
    setProfileSaving(true);
    try {
      const res = await civilianAuthAPI.updateProfile({ full_name: fullName.trim(), email: email.trim() });
      const updated = updateCivilianUser(res.data.user);
      setUser(updated);
      setProfileMsg({ type: 'success', text: res.data.message || 'Waa la cusboonaysiiyay.' });
    } catch (err) {
      setProfileMsg({ type: 'error', text: apiErrorMessage(err) });
    } finally {
      setProfileSaving(false);
    }
  };

  const handleChangePassword = async () => {
    setPassMsg({ type: '', text: '' });
    if (!curPass || !newPass) {
      setPassMsg({ type: 'error', text: 'Dhammaan goobaha buuxi.' });
      return;
    }
    if (newPass.length < 6) {
      setPassMsg({ type: 'error', text: 'Password-ka cusubi waa inuu ugu yaraan 6 xaraf ka koobnaadaa.' });
      return;
    }
    if (newPass !== confirmPass) {
      setPassMsg({ type: 'error', text: 'Labada password cusub isma laha.' });
      return;
    }
    setPassSaving(true);
    try {
      const res = await civilianAuthAPI.changePassword({ current_password: curPass, new_password: newPass });
      setPassMsg({ type: 'success', text: res.data.message || 'Password-ka waa la beddelay.' });
      setCurPass(''); setNewPass(''); setConfirmPass('');
    } catch (err) {
      setPassMsg({ type: 'error', text: apiErrorMessage(err) });
    } finally {
      setPassSaving(false);
    }
  };

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
        <CircularProgress />
      </Box>
    );
  }

  const initials = (user.full_name || '?')
    .split(' ').map(s => s[0]).slice(0, 2).join('').toUpperCase();

  return (
    <Box>
      <Typography variant="h5" fontWeight={700} sx={{ mb: 3 }}>Settings</Typography>

      <Grid container spacing={3}>
        {/* LEFT: avatar + identity */}
        <Grid item xs={12} md={4}>
          <Paper elevation={2} sx={{ p: 3, borderRadius: 3, textAlign: 'center' }}>
            <Box sx={{ position: 'relative', display: 'inline-block' }}>
              <Avatar
                src={fileUrl(user.avatar_path)}
                sx={{ width: 110, height: 110, mx: 'auto', bgcolor: '#1b3a5c', fontSize: 36, fontWeight: 700 }}
              >
                {initials}
              </Avatar>
              <IconButton
                onClick={() => fileRef.current?.click()}
                disabled={avatarUploading}
                sx={{
                  position: 'absolute', bottom: 0, right: 0, bgcolor: NAVY, color: 'white',
                  '&:hover': { bgcolor: '#1b2d44' }
                }}
                size="small"
              >
                {avatarUploading ? <CircularProgress size={18} color="inherit" /> : <PhotoCameraIcon fontSize="small" />}
              </IconButton>
            </Box>
            <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={handleAvatarSelect} />

            <Typography variant="h6" fontWeight={700} sx={{ mt: 2 }}>{user.full_name}</Typography>
            <Typography variant="body2" color="text.secondary">{user.phone}</Typography>

            {avatarMsg.text && (
              <Alert severity={avatarMsg.type} sx={{ mt: 2, textAlign: 'left' }}>{avatarMsg.text}</Alert>
            )}
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 2 }}>
              JPG, PNG ama WebP · ugu badan 5MB
            </Typography>
          </Paper>
        </Grid>

        {/* RIGHT: profile + password */}
        <Grid item xs={12} md={8}>
          <Paper elevation={2} sx={{ p: 3, borderRadius: 3, mb: 3 }}>
            <Typography variant="h6" fontWeight={700} gutterBottom>Macluumaadka Shakhsiga</Typography>
            <Divider sx={{ mb: 2 }} />
            {profileMsg.text && <Alert severity={profileMsg.type} sx={{ mb: 2 }}>{profileMsg.text}</Alert>}

            <TextField
              label="Magaca oo dhamaystiran" fullWidth margin="normal"
              value={fullName} onChange={(e) => setFullName(e.target.value)}
            />
            <TextField
              label="Email (ikhtiyaari)" type="email" fullWidth margin="normal"
              value={email} onChange={(e) => setEmail(e.target.value)}
            />
            <TextField
              label="Lambarka telefoonka" fullWidth margin="normal"
              value={user.phone || ''} disabled
              helperText="Lambarka lama beddeli karo (waa lagu xaqiijiyay)."
            />
            <Button
              variant="contained" startIcon={profileSaving ? <CircularProgress size={18} color="inherit" /> : <SaveIcon />}
              onClick={handleSaveProfile} disabled={profileSaving}
              sx={{ mt: 2, bgcolor: NAVY, '&:hover': { bgcolor: '#1b2d44' } }}
            >
              Kaydi Isbeddelka
            </Button>
          </Paper>

          <Paper elevation={2} sx={{ p: 3, borderRadius: 3 }}>
            <Typography variant="h6" fontWeight={700} gutterBottom>Beddel Password-ka</Typography>
            <Divider sx={{ mb: 2 }} />
            {passMsg.text && <Alert severity={passMsg.type} sx={{ mb: 2 }}>{passMsg.text}</Alert>}

            <TextField
              label="Password-ka hadda" type={showPass ? 'text' : 'password'} fullWidth margin="normal"
              value={curPass} onChange={(e) => setCurPass(e.target.value)}
              InputProps={{
                endAdornment: (
                  <InputAdornment position="end">
                    <IconButton onClick={() => setShowPass(!showPass)} edge="end" size="small">
                      {showPass ? <VisibilityOffIcon /> : <VisibilityIcon />}
                    </IconButton>
                  </InputAdornment>
                )
              }}
            />
            <TextField
              label="Password cusub" type={showPass ? 'text' : 'password'} fullWidth margin="normal"
              value={newPass} onChange={(e) => setNewPass(e.target.value)}
              helperText="Ugu yaraan 6 xaraf"
            />
            <TextField
              label="Ku celi password cusub" type={showPass ? 'text' : 'password'} fullWidth margin="normal"
              value={confirmPass} onChange={(e) => setConfirmPass(e.target.value)}
            />
            <Button
              variant="contained" startIcon={passSaving ? <CircularProgress size={18} color="inherit" /> : <LockResetIcon />}
              onClick={handleChangePassword} disabled={passSaving}
              sx={{ mt: 2, bgcolor: NAVY, '&:hover': { bgcolor: '#1b2d44' } }}
            >
              Beddel Password-ka
            </Button>
          </Paper>
        </Grid>
      </Grid>
    </Box>
  );
}
