// ============================================================
// CivilianRegisterPage.js (v62) — /civilian/register (PUBLIC)
// Full name + Phone + Password (+confirm) → OTP verify page
// ============================================================

import React, { useState } from 'react';
import { useNavigate, Link as RouterLink } from 'react-router-dom';
import {
  Box, Container, Paper, Typography, TextField, Button, Alert,
  InputAdornment, IconButton, Link, CircularProgress, Stack
} from '@mui/material';
import PersonAddIcon from '@mui/icons-material/PersonAdd';
import VisibilityIcon from '@mui/icons-material/Visibility';
import VisibilityOffIcon from '@mui/icons-material/VisibilityOff';
import PhoneIphoneIcon from '@mui/icons-material/PhoneIphone';
import BadgeIcon from '@mui/icons-material/Badge';
import { civilianAuthAPI, apiErrorMessage } from '../../services/civilianAuthApi';

export default function CivilianRegisterPage() {
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async () => {
    setError('');

    if (!fullName.trim() || fullName.trim().length < 3) {
      setError('Magacaaga oo dhamaystiran geli (ugu yaraan 3 xaraf).');
      return;
    }
    const digits = phone.replace(/\D/g, '');
    if (!digits || digits.length < 9) {
      setError('Lambar telefoon sax ah geli. Tusaale: 0615551234');
      return;
    }
    if (password.length < 6) {
      setError('Password-ku waa inuu ugu yaraan 6 xaraf ka koobnaadaa.');
      return;
    }
    if (password !== confirm) {
      setError('Labada password isma laha. Fadlan hubi.');
      return;
    }

    setLoading(true);
    try {
      const res = await civilianAuthAPI.register({
        full_name: fullName.trim(),
        phone,
        password
      });
      const normalizedPhone = res?.data?.phone || phone;
      // Pass phone to the verify page via router state
      navigate('/civilian/verify', { state: { phone: normalizedPhone } });
    } catch (err) {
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
              Samee Account Cusub
            </Typography>
            <Typography variant="body2" color="text.secondary" textAlign="center">
              Crime Intelligence Platform — Civilian Portal
            </Typography>
          </Stack>

          {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

          <TextField
            label="Magaca oo dhamaystiran"
            fullWidth
            margin="normal"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            onKeyDown={handleKeyDown}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start"><BadgeIcon fontSize="small" /></InputAdornment>
              )
            }}
          />

          <TextField
            label="Lambarka telefoonka"
            placeholder="0615551234"
            fullWidth
            margin="normal"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            onKeyDown={handleKeyDown}
            helperText="Lambar Soomaali ah: 06X / 07X ama +252"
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
            helperText="Ugu yaraan 6 xaraf"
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
            label="Ku celi password-ka"
            type={showPass ? 'text' : 'password'}
            fullWidth
            margin="normal"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            onKeyDown={handleKeyDown}
          />

          <Button
            variant="contained"
            fullWidth
            size="large"
            onClick={handleSubmit}
            disabled={loading}
            startIcon={loading ? <CircularProgress size={20} color="inherit" /> : <PersonAddIcon />}
            sx={{ mt: 3, bgcolor: '#0d1b2a', '&:hover': { bgcolor: '#1b2d44' }, py: 1.2, fontWeight: 700 }}
          >
            {loading ? 'Waa la diiwaangelinayaa...' : 'Is-diiwaangeli'}
          </Button>

          <Typography variant="body2" textAlign="center" sx={{ mt: 3 }}>
            Account horey ma u leedahay?{' '}
            <Link component={RouterLink} to="/civilian/login" fontWeight={600}>
              Halkan ka gal
            </Link>
          </Typography>
        </Paper>
      </Container>
    </Box>
  );
}
