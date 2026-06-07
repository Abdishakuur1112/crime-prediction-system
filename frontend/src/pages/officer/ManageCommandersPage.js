import React, { useState, useEffect } from 'react';
import {
  Box, Card, Typography, Button, Chip, IconButton, Tooltip,
  Dialog, DialogTitle, DialogContent, DialogActions, TextField,
  Alert, CircularProgress, Table, TableBody, TableCell, TableHead, TableRow,
  MenuItem, FormControl, InputLabel, Select,
} from '@mui/material';
import {
  Groups, PersonAdd, Delete, Key, Refresh, Circle,
} from '@mui/icons-material';
import api from '../../services/api';

const STATUS_STYLE = {
  available: { label: 'AVAILABLE', color: '#065F46', bg: '#D1FAE5' },
  busy:      { label: 'ON A CASE', color: '#9A3412', bg: '#FED7AA' },
  offline:   { label: 'OFFLINE',   color: '#6B7280', bg: '#F3F4F6' },
  inactive:  { label: 'INACTIVE',  color: '#991B1B', bg: '#FEE2E2' },
};

const RANKS = ['Constable', 'Sergeant', 'Inspector', 'Captain', 'Major', 'Colonel', 'General'];

const emptyForm = { full_name: '', email: '', rank: '', phone: '', password: '' };

export default function ManageCommandersPage() {
  const [commanders, setCommanders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState(null);

  const [resetDialog, setResetDialog] = useState({ open: false, commander: null, password: '' });
  const [deleteDialog, setDeleteDialog] = useState({ open: false, commander: null });

  const fetchData = async () => {
    setLoading(true);
    try {
      const res = await api.get('/commander/district-commanders');
      setCommanders(res.data.commanders || []);
    } catch (err) {
      setFeedback({ severity: 'error', text: err.response?.data?.message || 'Failed to load commanders.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, []);

  const handleCreate = async () => {
    setFormError(null);
    if (!form.full_name || !form.email || !form.password) {
      setFormError('Name, email and password are required.');
      return;
    }
    if (form.password.length < 8) {
      setFormError('Password must be at least 8 characters.');
      return;
    }
    setSaving(true);
    try {
      const res = await api.post('/commander/district-commanders', form);
      setFeedback({ severity: 'success', text: res.data.message });
      setCreateOpen(false);
      setForm(emptyForm);
      fetchData();
    } catch (err) {
      setFormError(err.response?.data?.message || 'Failed to create commander.');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    if (!resetDialog.password || resetDialog.password.length < 8) {
      setFeedback({ severity: 'error', text: 'New password must be at least 8 characters.' });
      return;
    }
    try {
      const res = await api.post(`/commander/district-commanders/${resetDialog.commander.id}/reset-password`, {
        new_password: resetDialog.password,
      });
      setFeedback({ severity: 'success', text: res.data.message });
      setResetDialog({ open: false, commander: null, password: '' });
    } catch (err) {
      setFeedback({ severity: 'error', text: err.response?.data?.message || 'Failed to reset password.' });
    }
  };

  const handleDelete = async () => {
    try {
      const res = await api.delete(`/commander/district-commanders/${deleteDialog.commander.id}`);
      setFeedback({ severity: 'success', text: res.data.message });
      setDeleteDialog({ open: false, commander: null });
      fetchData();
    } catch (err) {
      setFeedback({ severity: 'error', text: err.response?.data?.message || 'Failed to delete commander.' });
    }
  };

  return (
    <Box>
      <Box sx={{ mb: 3, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <Box>
          <Typography variant="h5" sx={{ fontWeight: 500, display: 'flex', alignItems: 'center', gap: 1 }}>
            <Groups sx={{ color: '#1B3A6B' }} /> Manage Commanders
          </Typography>
          <Typography variant="caption" color="text.secondary" sx={{ letterSpacing: 1, textTransform: 'uppercase' }}>
            Your district · Create · Reset · Remove · Status
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 1 }}>
          <IconButton onClick={fetchData}><Refresh /></IconButton>
          <Button variant="contained" startIcon={<PersonAdd />} onClick={() => { setForm(emptyForm); setFormError(null); setCreateOpen(true); }}
            sx={{ bgcolor: '#1B3A6B', '&:hover': { bgcolor: '#0F2547' } }}>
            Create Commander
          </Button>
        </Box>
      </Box>

      {feedback && <Alert severity={feedback.severity} sx={{ mb: 2 }} onClose={() => setFeedback(null)}>{feedback.text}</Alert>}

      <Card>
        {loading ? (
          <Box sx={{ textAlign: 'center', py: 4 }}><CircularProgress /></Box>
        ) : commanders.length === 0 ? (
          <Box sx={{ p: 4, textAlign: 'center', color: 'text.secondary' }}>
            <Groups sx={{ fontSize: 48, opacity: 0.3, mb: 1 }} />
            <Typography>No commanders in your district yet.</Typography>
          </Box>
        ) : (
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Service ID</TableCell>
                <TableCell>Name</TableCell>
                <TableCell>Rank</TableCell>
                <TableCell>Status</TableCell>
                <TableCell>Active Case</TableCell>
                <TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {commanders.map(c => {
                const st = STATUS_STYLE[c.status] || STATUS_STYLE.offline;
                return (
                  <TableRow key={c.id} hover>
                    <TableCell sx={{ fontFamily: 'monospace', fontSize: 12 }}>{c.service_id}</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>{c.full_name}</TableCell>
                    <TableCell sx={{ fontSize: 12, color: 'text.secondary' }}>{c.rank || '—'}</TableCell>
                    <TableCell>
                      <Chip
                        icon={<Circle sx={{ fontSize: '10px !important', color: `${st.color} !important` }} />}
                        label={st.label} size="small"
                        sx={{ bgcolor: st.bg, color: st.color, fontWeight: 600, fontSize: 10, height: 22 }}
                      />
                    </TableCell>
                    <TableCell sx={{ fontFamily: 'monospace', fontSize: 11, color: 'text.secondary' }}>
                      {c.active_report_code || '—'}
                    </TableCell>
                    <TableCell align="right">
                      <Tooltip title="Reset password">
                        <IconButton size="small" onClick={() => setResetDialog({ open: true, commander: c, password: '' })}>
                          <Key sx={{ fontSize: 18 }} />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title="Delete commander">
                        <IconButton size="small" color="error" onClick={() => setDeleteDialog({ open: true, commander: c })}>
                          <Delete sx={{ fontSize: 18 }} />
                        </IconButton>
                      </Tooltip>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </Card>

      {/* Create dialog */}
      <Dialog open={createOpen} onClose={() => setCreateOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Create Commander</DialogTitle>
        <DialogContent>
          {formError && <Alert severity="error" sx={{ mb: 2 }}>{formError}</Alert>}
          <Typography variant="caption" color="text.secondary">
            Created in your district. Service ID is assigned automatically (CMD-NNN).
          </Typography>
          <TextField label="Full name *" fullWidth size="small" sx={{ mt: 2, mb: 2 }}
            value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
          <TextField label="Email *" type="email" fullWidth size="small" sx={{ mb: 2 }}
            value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          <FormControl fullWidth size="small" sx={{ mb: 2 }}>
            <InputLabel>Rank</InputLabel>
            <Select label="Rank" value={form.rank} onChange={(e) => setForm({ ...form, rank: e.target.value })}>
              <MenuItem value=""><em>None</em></MenuItem>
              {RANKS.map(r => <MenuItem key={r} value={r}>{r}</MenuItem>)}
            </Select>
          </FormControl>
          <TextField label="Phone" fullWidth size="small" sx={{ mb: 2 }}
            value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          <TextField label="Password *" type="password" fullWidth size="small"
            value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })}
            helperText="At least 8 characters" />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setCreateOpen(false)} disabled={saving}>Cancel</Button>
          <Button variant="contained" onClick={handleCreate} disabled={saving}
            startIcon={saving ? <CircularProgress size={16} color="inherit" /> : <PersonAdd />}
            sx={{ bgcolor: '#1B3A6B' }}>
            {saving ? 'Creating...' : 'Create'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Reset password dialog */}
      <Dialog open={resetDialog.open} onClose={() => setResetDialog({ open: false, commander: null, password: '' })} maxWidth="xs" fullWidth>
        <DialogTitle>Reset Password</DialogTitle>
        <DialogContent>
          <Typography variant="body2" sx={{ mb: 2 }}>
            New password for <strong>{resetDialog.commander?.full_name}</strong>.
          </Typography>
          <TextField label="New password" type="password" fullWidth size="small" autoFocus
            value={resetDialog.password} onChange={(e) => setResetDialog({ ...resetDialog, password: e.target.value })}
            helperText="At least 8 characters" />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setResetDialog({ open: false, commander: null, password: '' })}>Cancel</Button>
          <Button variant="contained" onClick={handleReset} startIcon={<Key />} sx={{ bgcolor: '#1B3A6B' }}>
            Reset
          </Button>
        </DialogActions>
      </Dialog>

      {/* Delete confirmation */}
      <Dialog open={deleteDialog.open} onClose={() => setDeleteDialog({ open: false, commander: null })} maxWidth="xs" fullWidth>
        <DialogTitle>Delete Commander</DialogTitle>
        <DialogContent>
          <Typography variant="body2">
            Delete <strong>{deleteDialog.commander?.full_name}</strong>? Their assignment records will be removed.
            This cannot be undone.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteDialog({ open: false, commander: null })}>Cancel</Button>
          <Button variant="contained" color="error" onClick={handleDelete} startIcon={<Delete />}>
            Delete
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
