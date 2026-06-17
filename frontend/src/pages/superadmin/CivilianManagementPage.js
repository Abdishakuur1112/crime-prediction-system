// ============================================================
// CivilianManagementPage.js (v73) — /admin/civilian-management
// Super Admin: manage self-registered civilian accounts.
// Suspend/unsuspend · reset password · delete (reports → anonymous)
// ============================================================

import React, { useState, useEffect, useMemo } from 'react';
import {
  Box, Card, Typography, Table, TableHead, TableBody, TableRow, TableCell,
  TableContainer, Chip, IconButton, TextField, InputAdornment, CircularProgress,
  Dialog, DialogTitle, DialogContent, DialogActions, Button, Tooltip, Alert, Stack,
} from '@mui/material';
import {
  ManageAccounts, Search, Refresh, Block, CheckCircle, LockReset, Delete, Verified,
} from '@mui/icons-material';
import api from '../../services/api';

const CivilianManagementPage = () => {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [feedback, setFeedback] = useState(null);

  // dialogs
  const [pwDialog, setPwDialog] = useState({ open: false, user: null, value: '' });
  const [delDialog, setDelDialog] = useState({ open: false, user: null });
  const [busy, setBusy] = useState(false);

  const fetchData = async () => {
    setLoading(true);
    try {
      const res = await api.get('/civilian-management');
      setRows(res.data.civilians || []);
    } catch (err) {
      setFeedback({ severity: 'error', text: err.response?.data?.message || 'Failed to load.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, []);

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    if (!q) return rows;
    return rows.filter(r =>
      (r.full_name || '').toLowerCase().includes(q) ||
      (r.phone || '').toLowerCase().includes(q) ||
      (r.email || '').toLowerCase().includes(q)
    );
  }, [rows, search]);

  const counts = useMemo(() => ({
    total: rows.length,
    verified: rows.filter(r => r.is_verified).length,
    suspended: rows.filter(r => r.is_suspended).length,
  }), [rows]);

  const handleSuspend = async (user) => {
    setBusy(true);
    try {
      await api.put(`/civilian-management/${user.id}/suspend`, { suspend: !user.is_suspended });
      setFeedback({ severity: 'success', text: user.is_suspended ? 'Account waa la furay.' : 'Account waa la hakiyay.' });
      fetchData();
    } catch (err) {
      setFeedback({ severity: 'error', text: err.response?.data?.message || 'Failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleResetPassword = async () => {
    if (!pwDialog.value || pwDialog.value.length < 6) {
      setFeedback({ severity: 'warning', text: 'Password-ku waa inuu ugu yaraan 6 xaraf ka koobnaadaa.' });
      return;
    }
    setBusy(true);
    try {
      await api.put(`/civilian-management/${pwDialog.user.id}/reset-password`, { new_password: pwDialog.value });
      setFeedback({ severity: 'success', text: `Password-ka ${pwDialog.user.full_name} waa la beddelay.` });
      setPwDialog({ open: false, user: null, value: '' });
    } catch (err) {
      setFeedback({ severity: 'error', text: err.response?.data?.message || 'Failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    setBusy(true);
    try {
      await api.delete(`/civilian-management/${delDialog.user.id}`);
      setFeedback({ severity: 'success', text: 'Account waa la tirtiray. Warbixinnadii waxay noqdeen anonymous.' });
      setDelDialog({ open: false, user: null });
      fetchData();
    } catch (err) {
      setFeedback({ severity: 'error', text: err.response?.data?.message || 'Failed.' });
    } finally {
      setBusy(false);
    }
  };

  const fmtDate = (d) => d ? new Date(d).toLocaleString('en-GB') : '—';

  const stat = [
    { label: 'Total accounts', value: counts.total, color: '#1E3A8A' },
    { label: 'Verified', value: counts.verified, color: '#166534' },
    { label: 'Suspended', value: counts.suspended, color: '#991B1B' },
  ];

  return (
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 2, flexWrap: 'wrap', gap: 1 }}>
        <Box>
          <Typography variant="h5" sx={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: 1 }}>
            <ManageAccounts color="primary" /> Civilian Management
          </Typography>
          <Typography sx={{ fontSize: 12, color: 'text.secondary', textTransform: 'uppercase', letterSpacing: 0.5 }}>
            Maamulka accounts-ka civilian-ka is-diiwaangeliyay
          </Typography>
        </Box>
        <IconButton onClick={fetchData} title="Refresh"><Refresh /></IconButton>
      </Box>

      {feedback && <Alert severity={feedback.severity} sx={{ mb: 2 }} onClose={() => setFeedback(null)}>{feedback.text}</Alert>}

      {/* Summary */}
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(3, 1fr)' }, gap: 1.5, mb: 2 }}>
        {stat.map(s => (
          <Card key={s.label} sx={{ p: 1.8, borderLeft: `4px solid ${s.color}` }}>
            <Typography sx={{ fontSize: 10, letterSpacing: 0.5, textTransform: 'uppercase', color: 'text.secondary' }}>{s.label}</Typography>
            <Typography sx={{ fontSize: 26, fontWeight: 700, color: s.color, lineHeight: 1.2 }}>{s.value}</Typography>
          </Card>
        ))}
      </Box>

      <TextField
        fullWidth size="small" placeholder="Search by name, phone, email…"
        value={search} onChange={(e) => setSearch(e.target.value)} sx={{ mb: 2 }}
        InputProps={{ startAdornment: <InputAdornment position="start"><Search /></InputAdornment> }}
      />

      <Card>
        {loading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}><CircularProgress /></Box>
        ) : (
          <TableContainer>
            <Table size="small" sx={{ minWidth: 650 }}>
              <TableHead>
                <TableRow>
                  <TableCell>NAME</TableCell>
                  <TableCell>PHONE</TableCell>
                  <TableCell>EMAIL</TableCell>
                  <TableCell>REPORTS</TableCell>
                  <TableCell>STATUS</TableCell>
                  <TableCell>JOINED</TableCell>
                  <TableCell align="right">ACTIONS</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {filtered.map(r => (
                  <TableRow key={r.id} hover sx={r.is_suspended ? { bgcolor: 'rgba(153,27,27,0.04)' } : {}}>
                    <TableCell sx={{ fontWeight: 600, fontSize: 13 }}>
                      {r.full_name}
                      {r.is_verified
                        ? <Verified sx={{ fontSize: 14, color: '#16A34A', verticalAlign: 'middle', ml: 0.5 }} />
                        : null}
                    </TableCell>
                    <TableCell sx={{ fontSize: 12 }}>{r.phone}</TableCell>
                    <TableCell sx={{ fontSize: 12 }}>{r.email || '—'}</TableCell>
                    <TableCell sx={{ fontSize: 12 }}>{r.report_count}</TableCell>
                    <TableCell>
                      {r.is_suspended
                        ? <Chip label="Suspended" size="small" sx={{ bgcolor: '#FEE2E2', color: '#991B1B', fontWeight: 600, fontSize: 10 }} />
                        : <Chip label="Active" size="small" sx={{ bgcolor: '#DCFCE7', color: '#166534', fontWeight: 600, fontSize: 10 }} />}
                    </TableCell>
                    <TableCell sx={{ fontSize: 11, color: 'text.secondary' }}>{fmtDate(r.created_at)}</TableCell>
                    <TableCell align="right">
                      <Tooltip title={r.is_suspended ? 'Unsuspend' : 'Suspend'}>
                        <IconButton size="small" disabled={busy} onClick={() => handleSuspend(r)}
                          sx={{ color: r.is_suspended ? '#16A34A' : '#D97706' }}>
                          {r.is_suspended ? <CheckCircle sx={{ fontSize: 18 }} /> : <Block sx={{ fontSize: 18 }} />}
                        </IconButton>
                      </Tooltip>
                      <Tooltip title="Reset password">
                        <IconButton size="small" onClick={() => setPwDialog({ open: true, user: r, value: '' })}>
                          <LockReset sx={{ fontSize: 18 }} />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title="Delete account">
                        <IconButton size="small" sx={{ color: '#991B1B' }} onClick={() => setDelDialog({ open: true, user: r })}>
                          <Delete sx={{ fontSize: 18 }} />
                        </IconButton>
                      </Tooltip>
                    </TableCell>
                  </TableRow>
                ))}
                {filtered.length === 0 && (
                  <TableRow><TableCell colSpan={7} align="center" sx={{ py: 4, color: 'text.secondary' }}>No civilian accounts.</TableCell></TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Card>

      {/* Reset password dialog */}
      <Dialog open={pwDialog.open} onClose={() => setPwDialog({ open: false, user: null, value: '' })} maxWidth="xs" fullWidth>
        <DialogTitle>Reset Password — {pwDialog.user?.full_name}</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            Geli password cusub. Civilian-ka ayaad u sheegi doontaa.
          </Typography>
          <TextField
            autoFocus fullWidth label="Password cusub" type="text"
            value={pwDialog.value} onChange={(e) => setPwDialog(prev => ({ ...prev, value: e.target.value }))}
            helperText="Ugu yaraan 6 xaraf"
          />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setPwDialog({ open: false, user: null, value: '' })}>Cancel</Button>
          <Button variant="contained" disabled={busy} onClick={handleResetPassword}>Beddel Password</Button>
        </DialogActions>
      </Dialog>

      {/* Delete confirm dialog */}
      <Dialog open={delDialog.open} onClose={() => setDelDialog({ open: false, user: null })} maxWidth="xs" fullWidth>
        <DialogTitle>Tirtir Account?</DialogTitle>
        <DialogContent>
          <Alert severity="warning" sx={{ mb: 2 }}>
            Account-ka <strong>{delDialog.user?.full_name}</strong> waa la tirtirayaa.
            Warbixinnadiisii ({delDialog.user?.report_count}) waxay noqonayaan anonymous — taariikhda lama lumiyo.
          </Alert>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setDelDialog({ open: false, user: null })}>Cancel</Button>
          <Button variant="contained" color="error" disabled={busy} startIcon={<Delete />} onClick={handleDelete}>
            Tirtir
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default CivilianManagementPage;
