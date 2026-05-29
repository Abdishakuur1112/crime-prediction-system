import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import {
  Box, Card, TextField, Button, Typography, Alert, InputAdornment, CircularProgress
} from '@mui/material';
import { Shield, Lock, Fingerprint, ErrorOutline } from '@mui/icons-material';

const LoginPage = () => {
  const { login, user } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('admin@spf.gov.so');
  const [password, setPassword] = useState('Password123!');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  React.useEffect(() => {
    if (user) navigate('/');
  }, [user, navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const userData = await login(email, password);
      navigate(userData.role === 'admin' ? '/admin/command-center' : '/officer/dashboard');
    } catch (err) {
      setError(err.response?.data?.message || 'Login failed. Please check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Box sx={{
      minHeight: '100vh',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: 'linear-gradient(135deg, #EFF6FF 0%, #F0F4F9 100%)',
      p: 2,
    }}>
      <Card sx={{ width: '100%', maxWidth: 440, overflow: 'hidden' }}>
        {/* Banner */}
        <Box sx={{
          background: 'linear-gradient(135deg, #1E40AF, #2563EB)',
          color: 'white', p: 4, position: 'relative',
        }}>
          <Box sx={{
            width: 56, height: 56, borderRadius: 1.5,
            background: 'rgba(255,255,255,0.15)',
            border: '1px solid rgba(255,255,255,0.25)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            mb: 1.5,
          }}>
            <Shield sx={{ fontSize: 28 }} />
          </Box>
          <Typography variant="h6" sx={{ fontWeight: 500 }}>
            Crime intelligence platform
          </Typography>
          <Typography variant="caption" sx={{ opacity: 0.85, letterSpacing: 1.5, textTransform: 'uppercase' }}>
            Somali police force · operations
          </Typography>
        </Box>

        {/* Form */}
        <Box component="form" onSubmit={handleSubmit} sx={{ p: 3.5 }}>
          {error && (
            <Alert severity="error" icon={<ErrorOutline />} sx={{ mb: 2 }}>
              {error}
            </Alert>
          )}

          <Typography variant="caption" sx={{
            color: 'text.secondary', letterSpacing: 1, textTransform: 'uppercase',
            display: 'block', mb: 0.5, fontWeight: 500
          }}>
            Service ID / Email
          </Typography>
          <TextField
            fullWidth size="small" value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="officer.bashiir@spf.gov.so"
            required disabled={loading}
            sx={{ mb: 2 }}
          />

          <Typography variant="caption" sx={{
            color: 'text.secondary', letterSpacing: 1, textTransform: 'uppercase',
            display: 'block', mb: 0.5, fontWeight: 500
          }}>
            Password
          </Typography>
          <TextField
            fullWidth size="small" type="password" value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••••••"
            required disabled={loading}
            sx={{ mb: 2 }}
          />

          <Box sx={{
            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
            fontSize: 11, color: 'text.secondary', mb: 2,
          }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
              <Lock sx={{ fontSize: 14 }} />
              Encrypted · TLS 1.3
            </Box>
            <Typography variant="caption" sx={{ color: 'primary.main', cursor: 'pointer' }}>
              Forgot credentials?
            </Typography>
          </Box>

          <Button
            type="submit" variant="contained" fullWidth disabled={loading}
            startIcon={loading ? <CircularProgress size={16} color="inherit" /> : <Fingerprint />}
            sx={{ py: 1.2, letterSpacing: 1, textTransform: 'uppercase', fontSize: 12 }}
          >
            {loading ? 'Authenticating...' : 'Authenticate'}
          </Button>
        </Box>

        <Box sx={{
          p: 1.5, px: 3.5, background: '#F8FAFC',
          borderTop: '1px solid', borderColor: 'divider',
          display: 'flex', justifyContent: 'space-between',
          fontSize: 11, color: 'text.disabled',
        }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
            <ErrorOutline sx={{ fontSize: 13, color: 'warning.main' }} />
            Authorized personnel only
          </Box>
          <span>v1.0.0</span>
        </Box>
      </Card>
    </Box>
  );
};

export default LoginPage;
