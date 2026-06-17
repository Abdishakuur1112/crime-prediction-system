// ============================================================
// CivilianVerifyPage.js (v62) — /civilian/verify (PUBLIC)
// 6-digit OTP boxes + 5:00 countdown + resend (60s cooldown)
// Receives phone via router state (or manual entry fallback)
// ============================================================

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate, useLocation, Link as RouterLink } from 'react-router-dom';
import {
  Box, Container, Paper, Typography, TextField, Button, Alert,
  Link, CircularProgress, Stack, Chip
} from '@mui/material';
import SmsIcon from '@mui/icons-material/Sms';
import VerifiedUserIcon from '@mui/icons-material/VerifiedUser';
import ReplayIcon from '@mui/icons-material/Replay';
import { civilianAuthAPI, saveCivilianSession, apiErrorMessage } from '../../services/civilianAuthApi';

const OTP_LENGTH = 6;
const OTP_TTL_SECONDS = 300; // 5 daqiiqo
const RESEND_COOLDOWN = 60;

function formatTime(totalSeconds) {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export default function CivilianVerifyPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const statePhone = location.state?.phone || '';

  const [phone, setPhone] = useState(statePhone);
  const [digits, setDigits] = useState(Array(OTP_LENGTH).fill(''));
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [loading, setLoading] = useState(false);
  const [expiry, setExpiry] = useState(OTP_TTL_SECONDS);
  const [cooldown, setCooldown] = useState(0);
  const inputRefs = useRef([]);

  // Countdown timers (expiry + resend cooldown)
  useEffect(() => {
    const timer = setInterval(() => {
      setExpiry((v) => (v > 0 ? v - 1 : 0));
      setCooldown((v) => (v > 0 ? v - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const handleDigitChange = (index, value) => {
    const clean = value.replace(/\D/g, '');
    if (!clean) {
      setDigits((prev) => {
        const next = [...prev];
        next[index] = '';
        return next;
      });
      return;
    }
    // Support paste of full code into any box
    setDigits((prev) => {
      const next = [...prev];
      const chars = clean.split('');
      let i = index;
      for (const ch of chars) {
        if (i >= OTP_LENGTH) break;
        next[i] = ch;
        i += 1;
      }
      const focusIndex = Math.min(index + chars.length, OTP_LENGTH - 1);
      setTimeout(() => inputRefs.current[focusIndex]?.focus(), 0);
      return next;
    });
  };

  const handleKeyDown = (index, e) => {
    if (e.key === 'Backspace' && !digits[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  const handleVerify = useCallback(async () => {
    setError('');
    setInfo('');
    const otp = digits.join('');

    if (!phone) {
      setError('Lambarka telefoonka geli.');
      return;
    }
    if (otp.length !== OTP_LENGTH) {
      setError('Koodka oo dhamaystiran geli (6 lambar).');
      return;
    }

    setLoading(true);
    try {
      const res = await civilianAuthAPI.verifyOtp({ phone, otp });
      saveCivilianSession(res.data.token, res.data.user);
      setInfo(res.data.message || 'Waa la xaqiijiyay!');
      // Redirect to the public report page (logged in)
      setTimeout(() => navigate('/civilian/dashboard'), 1200);
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [digits, phone, navigate]);

  // Auto-submit when all 6 digits entered
  useEffect(() => {
    if (digits.every((d) => d !== '') && !loading) {
      handleVerify();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [digits]);

  const handleResend = async () => {
    setError('');
    setInfo('');
    if (!phone) {
      setError('Lambarka telefoonka geli.');
      return;
    }
    setLoading(true);
    try {
      const res = await civilianAuthAPI.resendOtp({ phone });
      setInfo(res.data.message || 'Kood cusub waa la diray.');
      setExpiry(res.data.otp_expires_in_seconds || OTP_TTL_SECONDS);
      setCooldown(RESEND_COOLDOWN);
      setDigits(Array(OTP_LENGTH).fill(''));
      inputRefs.current[0]?.focus();
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Box sx={{ minHeight: '100vh', bgcolor: '#0d1b2a', display: 'flex', alignItems: 'center', py: 4 }}>
      <Container maxWidth="xs">
        <Paper elevation={8} sx={{ p: 4, borderRadius: 3 }}>
          <Stack alignItems="center" spacing={1} sx={{ mb: 3 }}>
            <Box component="img" src="/cip_logo.png" alt="CIP" sx={{ width: 56, height: 56, objectFit: 'contain' }} />
            <SmsIcon sx={{ fontSize: 32, color: '#0d1b2a' }} />
            <Typography variant="h5" fontWeight={700} textAlign="center">
              Xaqiiji Lambarkaaga
            </Typography>
            <Typography variant="body2" color="text.secondary" textAlign="center">
              Kood 6-lambar ah ayaa SMS laguugu soo diray
            </Typography>
            {phone && <Chip label={phone} size="small" color="primary" variant="outlined" />}
          </Stack>

          {!statePhone && (
            <TextField
              label="Lambarka telefoonka"
              placeholder="0615551234"
              fullWidth
              margin="normal"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              sx={{ mb: 2 }}
            />
          )}

          {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
          {info && <Alert severity="success" sx={{ mb: 2 }}>{info}</Alert>}

          <Stack direction="row" spacing={1} justifyContent="center" sx={{ mb: 2 }}>
            {digits.map((d, i) => (
              <TextField
                key={i}
                value={d}
                onChange={(e) => handleDigitChange(i, e.target.value)}
                onKeyDown={(e) => handleKeyDown(i, e)}
                inputRef={(el) => { inputRefs.current[i] = el; }}
                inputProps={{
                  maxLength: OTP_LENGTH, // allow paste of full code
                  inputMode: 'numeric',
                  style: { textAlign: 'center', fontSize: 22, fontWeight: 700, padding: '10px 0' }
                }}
                sx={{ width: 48 }}
              />
            ))}
          </Stack>

          <Typography variant="body2" textAlign="center" color={expiry > 0 ? 'text.secondary' : 'error'} sx={{ mb: 2 }}>
            {expiry > 0
              ? `Koodku wuxuu dhacayaa: ${formatTime(expiry)}`
              : 'Koodku waa dhacay — fadlan kood cusub codso.'}
          </Typography>

          <Button
            variant="contained"
            fullWidth
            size="large"
            onClick={handleVerify}
            disabled={loading}
            startIcon={loading ? <CircularProgress size={20} color="inherit" /> : <VerifiedUserIcon />}
            sx={{ bgcolor: '#0d1b2a', '&:hover': { bgcolor: '#1b2d44' }, py: 1.2, fontWeight: 700 }}
          >
            {loading ? 'Waa la xaqiijinayaa...' : 'Xaqiiji'}
          </Button>

          <Button
            fullWidth
            onClick={handleResend}
            disabled={loading || cooldown > 0}
            startIcon={<ReplayIcon />}
            sx={{ mt: 1.5 }}
          >
            {cooldown > 0 ? `Dib u dir (${cooldown}s)` : 'Dib u dir koodka'}
          </Button>

          <Typography variant="body2" textAlign="center" sx={{ mt: 3 }}>
            <Link component={RouterLink} to="/civilian/register" color="text.secondary">
              ← Ku noqo is-diiwaangelinta
            </Link>
          </Typography>
        </Paper>
      </Container>
    </Box>
  );
}
