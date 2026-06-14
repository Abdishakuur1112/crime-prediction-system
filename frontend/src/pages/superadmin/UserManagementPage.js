import React, { useState, useEffect } from 'react';
import {
  Box, Card, Typography, Button, TextField, Table, TableBody, TableCell,
  TableHead, TableRow, Chip, IconButton, Dialog, DialogTitle, DialogContent,
  DialogActions, MenuItem, Select, FormControl, InputLabel, Alert,
  CircularProgress, Tooltip, ToggleButton, ToggleButtonGroup,
} from '@mui/material';
import {
  PersonAdd, Edit, Block, CheckCircle, Key, Delete,
  Search, Refresh, AdminPanelSettings, Shield,
} from '@mui/icons-material';
import api from '../../services/api';

const ROLE_COLORS = {
  super_admin: { bg: '#FEF3C7', color: '#92400E', label: 'Super Admin' },
  admin: { bg: '#DBEAFE', color: '#1E3A8A', label: 'Admin' },
  commander: { bg: '#E0E7FF', color: '#3730A3', label: 'Commander' },
  officer: { bg: '#D1FAE5', color: '#065F46', label: 'Officer' },
};

const UserManagementPage = () => {
  const [users, setUsers] = useState([]);
  const [districts, setDistricts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState(null);
  const [roleFilter, setRoleFilter] = useState('all');
  const [search, setSearch] = useState('');

  // Create dialog
  const [createOpen, setCreateOpen] = useState(false);
  const [newUser, setNewUser] = useState({
    service_id: '', full_name: '', email: '', password: '',
    role: 'officer', rank: '', district_id: '', phone: '',
  });

  // Reset password dialog
  const [pwdDialog, setPwdDialog] = useState({ open: false, user: null, password: '' });

  // Suspend dialog
  const [suspendDialog, setSuspendDialog] = useState({ open: false, user: null, reason: '' });

  const fetchUsers = async () => {
    setLoading(true);
    try {
      const params = {};
      if (roleFilter !== 'all') params.role = roleFilter;
      if (search) params.search = search;

      const res = await api.get('/super-admin/users', { params });
      setUsers(res.data.users || []);
    } catch (err) {
      setFeedback({ severity: 'error', text: 'Failed to load users.' });
    } finally {
      setLoading(false);
    }
  };

  const fetchDistricts = async () => {
    try {
      const res = await api.get('/reports/meta/districts');
      setDistricts(res.data.districts || []);
    } catch {}
  };

  useEffect(() => {
    fetchUsers();
    fetchDistricts();
  }, []);  // eslint-disable-line

  useEffect(() => {
    fetchUsers();
  }, [roleFilter]);  // eslint-disable-line

  const handleSearch = (e) => {
    if (e.key === 'Enter') fetchUsers();
  };

  const handleCreate = async () => {
    try {
      const res = await api.post('/super-admin/users', newUser);
      setFeedback({ severity: 'success', text: res.data.message });
      setCreateOpen(false);
      setNewUser({
        service_id: '', full_name: '', email: '', password: '',
        role: 'officer', rank: '', district_id: '', phone: '',
      });
      fetchUsers();
    } catch (err) {
      setFeedback({ severity: 'error', text: err.response?.data?.message || 'Failed to create user.' });
    }
  };

  // v75: auto-generate the Service ID for the chosen role
  const fetchNextServiceId = async (role) => {
    try {
      const res = await api.get('/super-admin/next-service-id', { params: { role } });
      setNewUser(prev => ({ ...prev, service_id: res.data.service_id }));
    } catch {
      setNewUser(prev => ({ ...prev, service_id: '' }));
    }
  };

  // When the dialog opens, prefill the Service ID for the default role
  useEffect(() => {
    if (createOpen) fetchNextServiceId(newUser.role);
    // eslint-disable-next-line
  }, [createOpen]);

  const handleSuspend = async () => {
    try {
      await api.post(`/super-admin/users/${suspendDialog.user.id}/suspend`, {
        reason: suspendDialog.reason,
      });
      setFeedback({ severity: 'success', text: 'User suspended.' });
      setSuspendDialog({ open: false, user: null, reason: '' });
      fetchUsers();
    } catch (err) {
      setFeedback({ severity: 'error', text: err.response?.data?.message || 'Failed.' });
    }
  };

  const handleUnsuspend = async (user) => {
    if (!window.confirm(`Reactivate ${user.full_name}?`)) return;
    try {
      await api.post(`/super-admin/users/${user.id}/unsuspend`);
      setFeedback({ severity: 'success', text: 'User reactivated.' });
      fetchUsers();
    } catch (err) {
      setFeedback({ severity: 'error', text: err.response?.data?.message || 'Failed.' });
    }
  };

  const handleResetPassword = async () => {
    try {
      await api.post(`/super-admin/users/${pwdDialog.user.id}/reset-password`, {
        new_password: pwdDialog.password,
      });
      setFeedback({ severity: 'success', text: 'Password reset. User must change on next login.' });
      setPwdDialog({ open: false, user: null, password: '' });
    } catch (err) {
      setFeedback({ severity: 'error', text: err.response?.data?.message || 'Failed.' });
    }
  };

  const handleDelete = async (user) => {
    if (!window.confirm(`Delete ${user.full_name}? This cannot be undone.`)) return;
    try {
      await api.delete(`/super-admin/users/${user.id}`);
      setFeedback({ severity: 'success', text: 'User deleted.' });
      fetchUsers();
    } catch (err) {
      setFeedback({ severity: 'error', text: err.response?.data?.message || 'Failed.' });
    }
  };

  return (
    <Box>
      {/* Header */}
      <Box sx={{ mb: 3, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <Box>
          <Typography variant="h5" sx={{ fontWeight: 500, display: 'flex', alignItems: 'center', gap: 1 }}>
            <AdminPanelSettings sx={{ color: '#1B3A6B' }} />
            User Management
          </Typography>
          <Typography variant="caption" color="text.secondary" sx={{ letterSpacing: 1, textTransform: 'uppercase' }}>
            Super admin control panel · {users.length} users
          </Typography>
        </Box>
        <Button
          variant="contained" startIcon={<PersonAdd />}
          onClick={() => setCreateOpen(true)}
        >
          Create User
        </Button>
      </Box>

      {feedback && (
        <Alert severity={feedback.severity} onClose={() => setFeedback(null)} sx={{ mb: 2 }}>
          {feedback.text}
        </Alert>
      )}

      {/* Filters */}
      <Card sx={{ p: 2, mb: 2, display: 'flex', gap: 2, alignItems: 'center', flexWrap: 'wrap' }}>
        <ToggleButtonGroup
          exclusive size="small" value={roleFilter}
          onChange={(e, val) => val && setRoleFilter(val)}
        >
          <ToggleButton value="all">All</ToggleButton>
          <ToggleButton value="super_admin">
            <Shield sx={{ fontSize: 14, mr: 0.5 }} /> Super
          </ToggleButton>
          <ToggleButton value="admin">Admin</ToggleButton>
          <ToggleButton value="commander">Commander</ToggleButton>
          <ToggleButton value="officer">Officer</ToggleButton>
        </ToggleButtonGroup>

        <TextField
          size="small" placeholder="Search name/email/service ID..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyPress={handleSearch}
          InputProps={{ startAdornment: <Search sx={{ fontSize: 18, mr: 0.5, color: 'text.secondary' }} /> }}
          sx={{ flex: 1, minWidth: 200 }}
        />

        <IconButton onClick={fetchUsers}><Refresh /></IconButton>
      </Card>

      {/* Users Table */}
      <Card sx={{ overflow: 'auto' }}>
        {loading ? (
          <Box sx={{ p: 4, textAlign: 'center' }}>
            <CircularProgress />
          </Box>
        ) : (
          <Table size="small">
            <TableHead>
              <TableRow sx={{ bgcolor: 'action.hover' }}>
                <TableCell sx={{ fontSize: 10, letterSpacing: 1, textTransform: 'uppercase' }}>Service ID</TableCell>
                <TableCell sx={{ fontSize: 10, letterSpacing: 1, textTransform: 'uppercase' }}>Name</TableCell>
                <TableCell sx={{ fontSize: 10, letterSpacing: 1, textTransform: 'uppercase' }}>Role</TableCell>
                <TableCell sx={{ fontSize: 10, letterSpacing: 1, textTransform: 'uppercase' }}>District</TableCell>
                <TableCell sx={{ fontSize: 10, letterSpacing: 1, textTransform: 'uppercase' }}>Email</TableCell>
                <TableCell sx={{ fontSize: 10, letterSpacing: 1, textTransform: 'uppercase' }}>Status</TableCell>
                <TableCell sx={{ fontSize: 10, letterSpacing: 1, textTransform: 'uppercase' }} align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {users.map(u => {
                const rc = ROLE_COLORS[u.role] || ROLE_COLORS.officer;
                return (
                  <TableRow key={u.id} hover>
                    <TableCell sx={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 12 }}>
                      {u.service_id}
                    </TableCell>
                    <TableCell sx={{ fontSize: 13, fontWeight: 500 }}>
                      {u.full_name}
                      {u.rank && (
                        <Typography sx={{ fontSize: 10, color: 'text.secondary' }}>{u.rank}</Typography>
                      )}
                    </TableCell>
                    <TableCell>
                      <Chip label={rc.label} size="small" sx={{
                        bgcolor: rc.bg, color: rc.color,
                        fontSize: 10, height: 18, fontWeight: 600,
                      }} />
                    </TableCell>
                    <TableCell sx={{ fontSize: 12 }}>
                      {u.district_name || '—'}
                    </TableCell>
                    <TableCell sx={{ fontSize: 12 }}>{u.email}</TableCell>
                    <TableCell>
                      {u.is_suspended ? (
                        <Chip label="SUSPENDED" size="small" sx={{ bgcolor: '#FEE2E2', color: '#991B1B', fontSize: 9, height: 18 }} />
                      ) : (
                        <Chip label="ACTIVE" size="small" sx={{ bgcolor: '#D1FAE5', color: '#065F46', fontSize: 9, height: 18 }} />
                      )}
                    </TableCell>
                    <TableCell align="right">
                      <Tooltip title="Reset password">
                        <IconButton size="small" onClick={() => setPwdDialog({ open: true, user: u, password: '' })}>
                          <Key sx={{ fontSize: 16 }} />
                        </IconButton>
                      </Tooltip>
                      {u.is_suspended ? (
                        <Tooltip title="Reactivate">
                          <IconButton size="small" onClick={() => handleUnsuspend(u)} sx={{ color: 'success.main' }}>
                            <CheckCircle sx={{ fontSize: 16 }} />
                          </IconButton>
                        </Tooltip>
                      ) : (
                        <Tooltip title="Suspend">
                          <IconButton size="small" onClick={() => setSuspendDialog({ open: true, user: u, reason: '' })} sx={{ color: 'warning.main' }}>
                            <Block sx={{ fontSize: 16 }} />
                          </IconButton>
                        </Tooltip>
                      )}
                      <Tooltip title="Delete">
                        <IconButton size="small" onClick={() => handleDelete(u)} sx={{ color: 'error.main' }}>
                          <Delete sx={{ fontSize: 16 }} />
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

      {/* ===== Create User Dialog ===== */}
      <Dialog open={createOpen} onClose={() => setCreateOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Create New User</DialogTitle>
        <DialogContent>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, mt: 1 }}>
            <FormControl size="small" fullWidth>
              <InputLabel>Role *</InputLabel>
              <Select
                value={newUser.role} label="Role *"
                onChange={(e) => {
                  const role = e.target.value;
                  setNewUser({ ...newUser, role });
                  fetchNextServiceId(role);
                }}
              >
                <MenuItem value="super_admin">Super Admin</MenuItem>
                <MenuItem value="admin">Admin</MenuItem>
                <MenuItem value="commander">Commander</MenuItem>
                <MenuItem value="officer">Officer</MenuItem>
              </Select>
            </FormControl>

            <TextField label="Service ID (auto)" size="small" fullWidth disabled
              value={newUser.service_id}
              helperText="Si toos ah ayaa loo abuuray role-ka ku saleysan"
              placeholder="—" />

            <TextField label="Full Name *" size="small" fullWidth
              value={newUser.full_name}
              onChange={(e) => setNewUser({ ...newUser, full_name: e.target.value })} />

            <Box sx={{ display: 'flex', gap: 2 }}>
              <TextField label="Email *" size="small" fullWidth type="email"
                value={newUser.email}
                onChange={(e) => setNewUser({ ...newUser, email: e.target.value })} />
              <TextField label="Phone" size="small" fullWidth
                value={newUser.phone}
                onChange={(e) => setNewUser({ ...newUser, phone: e.target.value })} />
            </Box>

            <Box sx={{ display: 'flex', gap: 2 }}>
              <TextField label="Rank" size="small" fullWidth
                value={newUser.rank}
                onChange={(e) => setNewUser({ ...newUser, rank: e.target.value })}
                placeholder="Captain, Lt., etc." />
              <FormControl size="small" fullWidth>
                <InputLabel>District</InputLabel>
                <Select
                  value={newUser.district_id} label="District"
                  onChange={(e) => setNewUser({ ...newUser, district_id: e.target.value })}
                >
                  <MenuItem value="">— None —</MenuItem>
                  {districts.map(d => (
                    <MenuItem key={d.id} value={d.id}>{d.name}</MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Box>

            <TextField label="Initial Password *" size="small" fullWidth type="password"
              value={newUser.password}
              onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
              helperText="Minimum 8 characters. User will be required to change on first login." />
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setCreateOpen(false)}>Cancel</Button>
          <Button variant="contained" onClick={handleCreate}>Create User</Button>
        </DialogActions>
      </Dialog>

      {/* ===== Reset Password Dialog ===== */}
      <Dialog open={pwdDialog.open} onClose={() => setPwdDialog({ open: false, user: null, password: '' })} maxWidth="xs" fullWidth>
        <DialogTitle>Reset Password</DialogTitle>
        <DialogContent>
          <Typography sx={{ mb: 2 }}>
            Set a new password for <strong>{pwdDialog.user?.full_name}</strong>.
            They will be required to change it on next login.
          </Typography>
          <TextField label="New Password" size="small" fullWidth type="password" autoFocus
            value={pwdDialog.password}
            onChange={(e) => setPwdDialog({ ...pwdDialog, password: e.target.value })}
            helperText="Minimum 8 characters" />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPwdDialog({ open: false, user: null, password: '' })}>Cancel</Button>
          <Button variant="contained" onClick={handleResetPassword}>Reset Password</Button>
        </DialogActions>
      </Dialog>

      {/* ===== Suspend Dialog ===== */}
      <Dialog open={suspendDialog.open} onClose={() => setSuspendDialog({ open: false, user: null, reason: '' })} maxWidth="xs" fullWidth>
        <DialogTitle>Suspend User</DialogTitle>
        <DialogContent>
          <Typography sx={{ mb: 2 }}>
            Suspending <strong>{suspendDialog.user?.full_name}</strong>. They will not be able to log in.
          </Typography>
          <TextField label="Reason (optional)" size="small" fullWidth multiline rows={2} autoFocus
            value={suspendDialog.reason}
            onChange={(e) => setSuspendDialog({ ...suspendDialog, reason: e.target.value })} />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setSuspendDialog({ open: false, user: null, reason: '' })}>Cancel</Button>
          <Button variant="contained" color="warning" onClick={handleSuspend}>Suspend</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default UserManagementPage;
