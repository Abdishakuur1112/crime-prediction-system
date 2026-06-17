// ============================================================
// CivilianLoginPage.js (v62) — /civilian/login (PUBLIC)
// Phone + Password → token; unverified → redirected to /civilian/verify
// ============================================================

import React, { useState } from 'react';
import { useNavigate, Link as RouterLink } from 'react-router-dom';
import {
  Box, Container, Paper, Typography, TextField, Button, Alert,
  InputAdornment, IconButton, Link, CircularProgress, Stack
} from '@mui/material';
import LoginIcon from '@mui/icons-material/Login';
import VisibilityIcon from '@mui/icons-material/Visibility';
import VisibilityOffIcon from '@mui/icons-material/VisibilityOff';
import PhoneIphoneIcon from '@mui/icons-material/PhoneIphone';

import { civilianAuthAPI, saveCivilianSession, apiErrorMessage } from '../../services/civilianAuthApi';

export default function CivilianLoginPage() {
  const navigate = useNavigate();

  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async () => {
    setError('');

    if (!phone.trim() || !password) {
      setError('Lambarka iyo password-ka labadaba geli.');
      return;
    }

    setLoading(true);
    try {
      const res = await civilianAuthAPI.login({ phone, password });
      saveCivilianSession(res.data.token, res.data.user);
      navigate('/civilian/dashboard');
    } catch (err) {
      // Unverified account → backend already sent a fresh OTP
      if (err?.response?.status === 403 && err?.response?.data?.needs_verification) {
        navigate('/civilian/verify', {
          state: { phone: err.response.data.phone || phone }
        });
        return;
      }
      setError(apiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !loading) handleSubmit();
  };

  return (
    <Box sx={{ minHeight: '100vh', bgcolor: '#0d1b2a', display: 'flex', alignItems: 'center', py: 4 }}>
      <Container maxWidth="xs">
        <Paper elevation={8} sx={{ p: 4, borderRadius: 3 }}>
          <Stack alignItems="center" spacing={1} sx={{ mb: 3 }}>
            <Box component="img" src="/cip_logo.png" alt="CIP" sx={{ width: 64, height: 64, objectFit: 'contain' }} />
            <Typography variant="h5" fontWeight={700} textAlign="center">
              Gal Account-kaaga
            </Typography>
            <Typography variant="body2" color="text.secondary" textAlign="center">
              Crime Intelligence Platform — Civilian Portal
            </Typography>
          </Stack>

          {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

          <TextField
            label="Lambarka telefoonka"
            placeholder="0615551234"
            fullWidth
            margin="normal"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            onKeyDown={handleKeyDown}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start"><PhoneIphoneIcon fontSize="small" /></InputAdornment>
              )
            }}
          />

          <TextField
            label="Password"
            type={showPass ? 'text' : 'password'}
            fullWidth
            margin="normal"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            onKeyDown={handleKeyDown}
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

          <Button
            variant="contained"
            fullWidth
            size="large"
            onClick={handleSubmit}
            disabled={loading}
            startIcon={loading ? <CircularProgress size={20} color="inherit" /> : <LoginIcon />}
            sx={{ mt: 3, bgcolor: '#0d1b2a', '&:hover': { bgcolor: '#1b2d44' }, py: 1.2, fontWeight: 700 }}
          >
            {loading ? 'Waa la galayaa...' : 'Gal'}
          </Button>

          <Typography variant="body2" textAlign="center" sx={{ mt: 3 }}>
            Account ma lihid?{' '}
            <Link component={RouterLink} to="/civilian/register" fontWeight={600}>
              Halkan ka samee
            </Link>
          </Typography>

          <Typography variant="body2" textAlign="center" sx={{ mt: 1 }}>
            <Link component={RouterLink} to="/report-crime" color="text.secondary">
              ← Ku noqo gudbinta warbixinta (account la'aan)
            </Link>
          </Typography>
        </Paper>
      </Container>
    </Box>
  );
}
