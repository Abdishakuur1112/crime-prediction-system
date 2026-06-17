import React, { useState, useEffect } from 'react';
import { usersAPI, reportsAPI } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import {
  Box, Card, Typography, Table, TableHead, TableBody, TableRow, TableCell,
  TableContainer, Chip, Button, IconButton, Dialog, DialogTitle, DialogContent,
  DialogActions, TextField, Select, MenuItem, FormControl, InputLabel, Grid,
  CircularProgress, Tooltip, Alert, InputAdornment, Avatar, Switch,
  FormControlLabel,
} from '@mui/material';
import {
  Add, Edit, Delete, PersonAdd, Search, Refresh, People,
  CheckCircle, Cancel, Shield,
} from '@mui/icons-material';

const PersonnelPage = () => {
  const { user } = useAuth();
  const isSuperAdmin = user?.role === 'super_admin';
  const [users, setUsers] = useState([]);
  const [districts, setDistricts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [activeFilter, setActiveFilter] = useState('all');
  const [dialog, setDialog] = useState({ open: false, mode: null, user: null });
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const emptyForm = {
    service_id: '', full_name: '', email: '', phone: '', password: '',
    role: 'officer', rank: 'Officer', district_id: '', is_active: true,
  };
  const [form, setForm] = useState(emptyForm);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [uRes, dRes] = await Promise.all([
        usersAPI.list(),
        reportsAPI.getDistricts(),
      ]);
      setUsers(uRes.data.users);
      setDistricts(dRes.data.districts);
    } catch (err) {
      setError('Failed to load personnel.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, []);

  const openAdd = () => {
    setForm(emptyForm);
    setDialog({ open: true, mode: 'add', user: null });
  };

  const openEdit = (user) => {
    setForm({
      service_id: user.service_id,
      full_name: user.full_name,
      email: user.email,
      phone: user.phone || '',
      password: '',
      role: user.role,
      rank: user.rank || '',
      district_id: user.district_id || '',
      is_active: user.is_active,
    });
    setDialog({ open: true, mode: 'edit', user });
  };

  const handleSubmit = async () => {
    setError('');
    try {
      if (dialog.mode === 'add') {
        const payload = { ...form };
        if (payload.role === 'officer' || payload.role === 'commander') delete payload.service_id;
        await usersAPI.create(payload);
        setSuccess('User created successfully');
      } else {
        const data = { ...form };
        if (!data.password) delete data.password;
        await usersAPI.update(dialog.user.id, data);
        setSuccess('User updated successfully');
      }
      setDialog({ open: false, mode: null, user: null });
      await fetchData();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save user.');
    }
  };

  const handleDeactivate = async (user) => {
    if (!window.confirm(`Deactivate ${user.full_name}?`)) return;
    try {
      await usersAPI.delete(user.id);
      setSuccess('User deactivated');
      await fetchData();
    } catch (err) {
      setError('Failed to deactivate user.');
    }
  };

  const filteredUsers = users.filter(u => {
    if (search && !u.full_name.toLowerCase().includes(search.toLowerCase()) &&
        !u.email.toLowerCase().includes(search.toLowerCase()) &&
        !u.service_id.toLowerCase().includes(search.toLowerCase())) return false;
    if (roleFilter !== 'all' && u.role !== roleFilter) return false;
    if (activeFilter !== 'all' && u.is_active !== (activeFilter === 'active')) return false;
    return true;
  });

  if (loading) {
    return <Box sx={{ display: 'flex', justifyContent: 'center', mt: 10 }}><CircularProgress /></Box>;
  }

  return (
    <Box>
      <Box sx={{ mb: 3, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <Box>
          <Typography variant="h5" sx={{ fontWeight: 500 }}>
            <People sx={{ fontSize: 22, mr: 1, verticalAlign: 'middle', color: 'primary.main' }} />
            Personnel management
          </Typography>
          <Typography variant="caption" color="text.secondary" sx={{ letterSpacing: 1, textTransform: 'uppercase' }}>
            Administer admins, officers, and field personnel
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 1 }}>
          <Tooltip title="Refresh"><IconButton size="small" onClick={fetchData}><Refresh /></IconButton></Tooltip>
          <Button variant="contained" size="small" startIcon={<PersonAdd />} onClick={openAdd}>
            Add personnel
          </Button>
        </Box>
      </Box>

      {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>{error}</Alert>}
      {success && <Alert severity="success" sx={{ mb: 2 }} onClose={() => setSuccess('')}>{success}</Alert>}

      {/* Stats */}
      <Grid container spacing={2} sx={{ mb: 2 }}>
        <Grid item xs={6} md={3}>
          <Card sx={{ p: 1.8 }}>
            <Typography sx={{ fontSize: 10, letterSpacing: 1, textTransform: 'uppercase', color: 'text.secondary' }}>Total personnel</Typography>
            <Typography variant="h5" sx={{ fontWeight: 500, mt: 0.5 }}>{users.length}</Typography>
          </Card>
        </Grid>
        <Grid item xs={6} md={3}>
          <Card sx={{ p: 1.8 }}>
            <Typography sx={{ fontSize: 10, letterSpacing: 1, textTransform: 'uppercase', color: 'text.secondary' }}>Active</Typography>
            <Typography variant="h5" sx={{ fontWeight: 500, mt: 0.5, color: 'success.main' }}>
              {users.filter(u => u.is_active).length}
            </Typography>
          </Card>
        </Grid>
        {isSuperAdmin && (
        <Grid item xs={6} md={3}>
          <Card sx={{ p: 1.8 }}>
            <Typography sx={{ fontSize: 10, letterSpacing: 1, textTransform: 'uppercase', color: 'text.secondary' }}>Admins</Typography>
            <Typography variant="h5" sx={{ fontWeight: 500, mt: 0.5 }}>
              {users.filter(u => u.role === 'admin').length}
            </Typography>
          </Card>
        </Grid>
        )}
        <Grid item xs={6} md={3}>
          <Card sx={{ p: 1.8 }}>
            <Typography sx={{ fontSize: 10, letterSpacing: 1, textTransform: 'uppercase', color: 'text.secondary' }}>Officers</Typography>
            <Typography variant="h5" sx={{ fontWeight: 500, mt: 0.5 }}>
              {users.filter(u => u.role === 'officer').length}
            </Typography>
          </Card>
        </Grid>
      </Grid>

      {/* Filters */}
      <Card sx={{ p: 1.5, mb: 2, display: 'flex', gap: 1.5, flexWrap: 'wrap' }}>
        <TextField
          size="small" placeholder="Search by name, email, ID..."
          value={search} onChange={(e) => setSearch(e.target.value)}
          InputProps={{ startAdornment: <InputAdornment position="start"><Search sx={{ fontSize: 18 }} /></InputAdornment> }}
          sx={{ flex: 1, minWidth: 200 }}
        />
        <FormControl size="small" sx={{ minWidth: 130 }}>
          <InputLabel>Role</InputLabel>
          <Select value={roleFilter} label="Role" onChange={(e) => setRoleFilter(e.target.value)}>
            <MenuItem value="all">All roles</MenuItem>
            <MenuItem value="admin">Admins</MenuItem>
            <MenuItem value="officer">Officers</MenuItem>
          </Select>
        </FormControl>
        <FormControl size="small" sx={{ minWidth: 130 }}>
          <InputLabel>Status</InputLabel>
          <Select value={activeFilter} label="Status" onChange={(e) => setActiveFilter(e.target.value)}>
            <MenuItem value="all">All</MenuItem>
            <MenuItem value="active">Active</MenuItem>
            <MenuItem value="inactive">Inactive</MenuItem>
          </Select>
        </FormControl>
      </Card>

      {/* Table */}
      <Card>
        <TableContainer>
          <Table size="small" sx={{ minWidth: 650 }}>
            <TableHead>
              <TableRow sx={{ '& th': { fontSize: 10, letterSpacing: 1, textTransform: 'uppercase', color: 'text.secondary' } }}>
                <TableCell>Officer</TableCell>
                <TableCell>Service ID</TableCell>
                <TableCell>Role</TableCell>
                <TableCell>District</TableCell>
                <TableCell>Phone</TableCell>
                <TableCell>Reports</TableCell>
                <TableCell>Status</TableCell>
                <TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {filteredUsers.map(u => (
                <TableRow key={u.id} sx={{ '&:hover': { bgcolor: 'action.hover' } }}>
                  <TableCell>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                      <Avatar sx={{
                        width: 28, height: 28, fontSize: 11,
                        bgcolor: u.role === 'admin' ? '#FEF2F2' : '#EFF6FF',
                        color: u.role === 'admin' ? '#991B1B' : '#1E40AF',
                      }}>
                        {u.full_name?.split(' ').slice(0, 2).map(n => n[0]).join('').toUpperCase()}
                      </Avatar>
                      <Box>
                        <Typography sx={{ fontSize: 12, fontWeight: 500 }}>{u.full_name}</Typography>
                        <Typography variant="caption" sx={{ fontSize: 10 }} color="text.secondary">
                          {u.rank} · {u.email}
                        </Typography>
                      </Box>
                    </Box>
                  </TableCell>
                  <TableCell className="mono" sx={{ fontSize: 11 }}>{u.service_id}</TableCell>
                  <TableCell>
                    <Chip
                      label={u.role} size="small"
                      icon={u.role === 'admin' ? <Shield sx={{ fontSize: 12 }} /> : null}
                      sx={{
                        bgcolor: u.role === 'admin' ? '#FEF2F2' : '#EFF6FF',
                        color: u.role === 'admin' ? '#991B1B' : '#1E40AF',
                        fontSize: 10, height: 20, textTransform: 'capitalize',
                      }}
                    />
                  </TableCell>
                  <TableCell sx={{ fontSize: 12 }}>{u.district_name || '—'}</TableCell>
                  <TableCell sx={{ fontSize: 11 }} className="mono">{u.phone || '—'}</TableCell>
                  <TableCell sx={{ fontSize: 12 }}>{u.reports_count || 0}</TableCell>
                  <TableCell>
                    {u.is_active ? (
                      <Chip icon={<CheckCircle sx={{ fontSize: 12 }} />} label="Active" size="small" sx={{ bgcolor: '#F0FDF4', color: '#166534', fontSize: 10, height: 20 }} />
                    ) : (
                      <Chip icon={<Cancel sx={{ fontSize: 12 }} />} label="Inactive" size="small" sx={{ bgcolor: '#F1F5F9', color: '#475569', fontSize: 10, height: 20 }} />
                    )}
                  </TableCell>
                  <TableCell align="right">
                    <IconButton size="small" onClick={() => openEdit(u)}><Edit sx={{ fontSize: 16 }} /></IconButton>
                    {u.is_active && <IconButton size="small" color="error" onClick={() => handleDeactivate(u)}><Delete sx={{ fontSize: 16 }} /></IconButton>}
                  </TableCell>
                </TableRow>
              ))}
              {filteredUsers.length === 0 && (
                <TableRow><TableCell colSpan={8} align="center" sx={{ py: 4, color: 'text.secondary' }}>No personnel match the filters.</TableCell></TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Card>

      {/* Add/Edit Dialog */}
      <Dialog open={dialog.open} onClose={() => setDialog({ open: false })} maxWidth="sm" fullWidth>
        <DialogTitle>{dialog.mode === 'add' ? 'Add new personnel' : 'Edit personnel'}</DialogTitle>
        <DialogContent>
          <Grid container spacing={2} sx={{ mt: 0 }}>
            <Grid item xs={6}>
              {(dialog.mode === 'add' && (form.role === 'officer' || form.role === 'commander')) ? (
                <TextField fullWidth size="small" label="Service ID" disabled
                  value="Auto-generated"
                  helperText={form.role === 'officer' ? 'SPF-#### assigned automatically' : 'CMD-### assigned automatically'} />
              ) : (
                <TextField fullWidth size="small" label="Service ID" required
                  value={form.service_id} onChange={(e) => setForm({ ...form, service_id: e.target.value })}
                  placeholder="SPF-4471"
                />
              )}
            </Grid>
            <Grid item xs={6}>
              <FormControl fullWidth size="small">
                <InputLabel>Role</InputLabel>
                <Select value={form.role} label="Role" onChange={(e) => setForm({ ...form, role: e.target.value })}>
                  <MenuItem value="officer">Officer</MenuItem>
                  {isSuperAdmin && <MenuItem value="commander">Commander</MenuItem>}
                  {isSuperAdmin && <MenuItem value="admin">Admin</MenuItem>}
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12}>
              <TextField fullWidth size="small" label="Full name" required
                value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
            </Grid>
            <Grid item xs={6}>
              <TextField fullWidth size="small" type="email" label="Email" required
                value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </Grid>
            <Grid item xs={6}>
              <TextField fullWidth size="small" label="Phone"
                value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="+252615000000" />
            </Grid>
            <Grid item xs={6}>
              <TextField fullWidth size="small" label="Rank"
                value={form.rank} onChange={(e) => setForm({ ...form, rank: e.target.value })}
                placeholder="Sergeant" />
            </Grid>
            <Grid item xs={6}>
              <FormControl fullWidth size="small">
                <InputLabel>District</InputLabel>
                <Select value={form.district_id || ''} label="District"
                  onChange={(e) => setForm({ ...form, district_id: e.target.value })}>
                  <MenuItem value="">— None —</MenuItem>
                  {districts.map(d => <MenuItem key={d.id} value={d.id}>{d.name}</MenuItem>)}
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12}>
              <TextField
                fullWidth size="small" type="password"
                label={dialog.mode === 'add' ? 'Password (required)' : 'New password (leave empty to keep current)'}
                value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })}
                required={dialog.mode === 'add'}
              />
            </Grid>
            {dialog.mode === 'edit' && (
              <Grid item xs={12}>
                <FormControlLabel
                  control={<Switch checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} />}
                  label="Active account"
                />
              </Grid>
            )}
          </Grid>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDialog({ open: false })}>Cancel</Button>
          <Button variant="contained" onClick={handleSubmit}>
            {dialog.mode === 'add' ? 'Create' : 'Save changes'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default PersonnelPage;
