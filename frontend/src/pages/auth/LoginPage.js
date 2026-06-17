import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import {
  Box, Card, Typography, TextField, Button, Alert, CircularProgress,
  InputAdornment, IconButton,
} from '@mui/material';
import {
  Lock, Visibility, VisibilityOff, Fingerprint, Email, Warning,
} from '@mui/icons-material';

const SPF_NAVY = '#1B3A6B';
const SPF_NAVY_DARK = '#0F2547';
const SPF_NAVY_DEEP = '#08172E';
const SPF_GOLD = '#C9A961';

const LoginPage = () => {
  const navigate = useNavigate();
  const { login, user } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  React.useEffect(() => {
    if (user) {
      const dest =
        user.role === 'super_admin' ? '/admin/system-overview' :
        user.role === 'admin' ? '/admin/command-center' :
        user.role === 'commander' ? '/commander/dashboard' :
        '/officer/dashboard';
      navigate(dest);
    }
  }, [user, navigate]);

  const handleSubmit = async (e) => {
    e?.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await login(email, password);
    } catch (err) {
      setError(err.response?.data?.message || 'Authentication failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Box sx={{
      minHeight: '100vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      background: `linear-gradient(135deg, ${SPF_NAVY_DEEP} 0%, ${SPF_NAVY_DARK} 50%, ${SPF_NAVY} 100%)`,
      position: 'relative',
      overflow: 'hidden',
      p: 2,
    }}>
      {/* Decorative background pattern */}
      <Box sx={{
        position: 'absolute', inset: 0, opacity: 0.08,
        backgroundImage: 'radial-gradient(circle at 20% 20%, rgba(255,255,255,0.4) 0%, transparent 40%), radial-gradient(circle at 80% 80%, rgba(255,255,255,0.4) 0%, transparent 40%)',
        pointerEvents: 'none',
      }} />

      {/* Top "Classified" banner */}
      <Box sx={{
        position: 'absolute', top: 0, left: 0, right: 0,
        bgcolor: 'rgba(0,0,0,0.3)', color: SPF_GOLD,
        py: 0.6, px: 2, fontSize: 11, letterSpacing: 2,
        textAlign: 'center', fontFamily: 'JetBrains Mono, monospace',
        borderBottom: `1px solid ${SPF_GOLD}40`,
      }}>
        // RESTRICTED ACCESS // CRIME INTELLIGENCE PLATFORM // OFFICIAL USE ONLY //
      </Box>

      <Card sx={{
        width: '100%', maxWidth: 440,
        overflow: 'hidden', position: 'relative',
        borderRadius: 2, boxShadow: '0 25px 60px rgba(0,0,0,0.4)',
      }}>
        {/* Header band */}
        <Box sx={{
          py: 3.5, px: 3,
          background: `linear-gradient(135deg, ${SPF_NAVY} 0%, ${SPF_NAVY_DARK} 100%)`,
          textAlign: 'center', color: 'white',
          position: 'relative', overflow: 'hidden',
        }}>
          {/* Gold border bottom */}
          <Box sx={{
            position: 'absolute', bottom: 0, left: 0, right: 0, height: 3,
            background: `linear-gradient(90deg, transparent 0%, ${SPF_GOLD} 50%, transparent 100%)`,
          }} />

          {/* Logo */}
          <Box sx={{
            width: 90, height: 90, mx: 'auto', mb: 1.5,
            bgcolor: 'rgba(255,255,255,0.97)', borderRadius: '50%',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            boxShadow: '0 4px 12px rgba(0,0,0,0.3)',
            border: `3px solid ${SPF_GOLD}`,
          }}>
            <Box component="img" src="/cip_logo.png" alt="CIP"
              sx={{ width: 72, height: 72, objectFit: 'contain' }} />
          </Box>

          <Typography sx={{ fontSize: 18, fontWeight: 600, letterSpacing: 0.5, mb: 0.3 }}>
            Crime Intelligence Platform
          </Typography>
          <Typography sx={{
            fontSize: 11, letterSpacing: 2.5, textTransform: 'uppercase',
            color: SPF_GOLD, fontWeight: 500,
          }}>
            Crime Intelligence Platform · Operations
          </Typography>
        </Box>

        {/* Form */}
        <Box component="form" onSubmit={handleSubmit} sx={{ p: 3.5 }}>
          {error && (
            <Alert severity="error" icon={<Warning />} sx={{ mb: 2, fontSize: 13 }}>
              {error}
            </Alert>
          )}

          <Typography sx={{
            fontSize: 10, letterSpacing: 1.5, textTransform: 'uppercase',
            color: 'text.secondary', fontWeight: 500, mb: 0.5,
          }}>
            Service ID / Email
          </Typography>
          <TextField
            fullWidth size="small" required type="text"
            value={email} onChange={(e) => setEmail(e.target.value)}
            placeholder="officer@spf.gov.so"
            disabled={loading}
            InputProps={{
              startAdornment: <InputAdornment position="start"><Email sx={{ fontSize: 18, color: SPF_NAVY }} /></InputAdornment>,
            }}
            sx={{ mb: 2 }}
          />

          <Typography sx={{
            fontSize: 10, letterSpacing: 1.5, textTransform: 'uppercase',
            color: 'text.secondary', fontWeight: 500, mb: 0.5,
          }}>
            Password
          </Typography>
          <TextField
            fullWidth size="small" required
            type={showPwd ? 'text' : 'password'}
            value={password} onChange={(e) => setPassword(e.target.value)}
            disabled={loading}
            InputProps={{
              startAdornment: <InputAdornment position="start"><Lock sx={{ fontSize: 18, color: SPF_NAVY }} /></InputAdornment>,
              endAdornment: (
                <IconButton size="small" onClick={() => setShowPwd(v => !v)} edge="end">
                  {showPwd ? <VisibilityOff sx={{ fontSize: 18 }} /> : <Visibility sx={{ fontSize: 18 }} />}
                </IconButton>
              ),
            }}
            sx={{ mb: 1.5 }}
          />

          <Box sx={{
            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
            mb: 2.5, fontSize: 11, color: 'text.secondary',
          }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
              <Lock sx={{ fontSize: 12 }} />
              <span>Encrypted · TLS 1.3</span>
            </Box>
            <Typography sx={{ fontSize: 11, color: SPF_NAVY, cursor: 'pointer', '&:hover': { textDecoration: 'underline' } }}>
              Forgot credentials?
            </Typography>
          </Box>

          <Button
            type="submit" fullWidth variant="contained" disabled={loading}
            startIcon={loading ? <CircularProgress size={16} color="inherit" /> : <Fingerprint />}
            sx={{
              py: 1.2, fontSize: 14, fontWeight: 600, letterSpacing: 1,
              background: `linear-gradient(135deg, ${SPF_NAVY} 0%, ${SPF_NAVY_DARK} 100%)`,
              '&:hover': {
                background: `linear-gradient(135deg, ${SPF_NAVY_DARK} 0%, ${SPF_NAVY_DEEP} 100%)`,
              },
            }}
          >
            {loading ? 'AUTHENTICATING...' : 'AUTHENTICATE'}
          </Button>
        </Box>

        {/* Footer */}
        <Box sx={{
          py: 1.5, px: 3, bgcolor: '#F4F7FA',
          borderTop: '1px solid', borderColor: 'divider',
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, color: 'warning.main' }}>
            <Warning sx={{ fontSize: 14 }} />
            <Typography sx={{ fontSize: 10.5, letterSpacing: 0.5 }}>
              Authorized personnel only
            </Typography>
          </Box>
          <Typography sx={{ fontSize: 10, color: 'text.secondary', fontFamily: 'JetBrains Mono, monospace' }}>
            v1.0.0
          </Typography>
        </Box>
      </Card>

      {/* Bottom motto */}
      <Box sx={{
        position: 'absolute', bottom: 16, left: 0, right: 0,
        textAlign: 'center', color: SPF_GOLD,
        fontSize: 11, letterSpacing: 2, fontStyle: 'italic',
        textShadow: '0 2px 4px rgba(0,0,0,0.3)',
      }}>
        "Kahortag iyo U adeegid" — Protect &amp; Serve
      </Box>
    </Box>
  );
};

export default LoginPage;
