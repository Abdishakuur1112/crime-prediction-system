import React, { useState, useEffect } from 'react';
import {
  Box, Card, Typography, Grid, CircularProgress, Chip, Divider,
} from '@mui/material';
import {
  AdminPanelSettings, Shield, People, Person, Description,
  CheckCircle, HourglassBottom, History,
} from '@mui/icons-material';
import api from '../../services/api';

const StatCard = ({ icon, label, value, color, sub }) => (
  <Card sx={{ p: 2.5, height: '100%' }}>
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.5 }}>
      <Box sx={{
        width: 36, height: 36, borderRadius: 1, bgcolor: `${color}15`,
        color, display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}>
        {icon}
      </Box>
      <Typography sx={{ fontSize: 10, letterSpacing: 1.5, textTransform: 'uppercase', color: 'text.secondary' }}>
        {label}
      </Typography>
    </Box>
    <Typography variant="h4" sx={{ fontWeight: 600, mb: 0.5 }}>
      {value}
    </Typography>
    {sub && (
      <Typography sx={{ fontSize: 11, color: 'text.secondary' }}>{sub}</Typography>
    )}
  </Card>
);

const ROLE_LABELS = {
  super_admin: { label: 'Super Admins', icon: <Shield />, color: '#92400E' },
  admin: { label: 'Admins', icon: <AdminPanelSettings />, color: '#1E3A8A' },
  commander: { label: 'Commanders', icon: <Person />, color: '#3730A3' },
  officer: { label: 'Officers', icon: <People />, color: '#065F46' },
};

const SystemOverviewPage = () => {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/super-admin/stats')
      .then(res => setStats(res.data))
      .catch(err => console.error(err))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <Box sx={{ display: 'flex', justifyContent: 'center', mt: 4 }}><CircularProgress /></Box>;
  }

  if (!stats) {
    return <Typography color="error">Failed to load stats.</Typography>;
  }

  const totalUsers = stats.users.reduce((acc, u) => acc + parseInt(u.count), 0);
  const activeNow = stats.users.reduce((acc, u) => acc + parseInt(u.active_now || 0), 0);
  const suspendedTotal = stats.users.reduce((acc, u) => acc + parseInt(u.suspended || 0), 0);

  return (
    <Box>
      <Box sx={{ mb: 3 }}>
        <Typography variant="h5" sx={{ fontWeight: 500, display: 'flex', alignItems: 'center', gap: 1 }}>
          <Shield sx={{ color: '#92400E' }} />
          Super Admin Overview
        </Typography>
        <Typography variant="caption" color="text.secondary" sx={{ letterSpacing: 1, textTransform: 'uppercase' }}>
          Full system view · Real-time activity
        </Typography>
      </Box>

      {/* Top stats */}
      <Grid container spacing={2} sx={{ mb: 3 }}>
        <Grid item xs={12} sm={6} md={3}>
          <StatCard icon={<People />} label="Total users" value={totalUsers}
            color="#1B3A6B" sub={`${activeNow} active in last 30min`} />
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <StatCard icon={<Description />} label="Total reports" value={stats.reports.total || 0}
            color="#3B5F9C" sub={`${stats.reports.today || 0} today`} />
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <StatCard icon={<CheckCircle />} label="Resolved" value={stats.reports.resolved || 0}
            color="#16A34A" />
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <StatCard icon={<History />} label="Activity (24h)" value={stats.activity_24h}
            color="#C9A961" sub="Audit log entries" />
        </Grid>
      </Grid>

      {/* User breakdown by role */}
      <Card sx={{ p: 3, mb: 3 }}>
        <Typography sx={{ fontSize: 12, letterSpacing: 1.5, textTransform: 'uppercase', color: 'text.secondary', mb: 2 }}>
          User Distribution by Role
        </Typography>
        <Grid container spacing={2}>
          {['super_admin', 'admin', 'commander', 'officer'].map(role => {
            const u = stats.users.find(x => x.role === role) || { count: 0, suspended: 0, active_now: 0 };
            const meta = ROLE_LABELS[role];
            return (
              <Grid item xs={6} md={3} key={role}>
                <Box sx={{
                  p: 2, border: '1px solid', borderColor: 'divider', borderRadius: 1,
                }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
                    <Box sx={{ color: meta.color, display: 'flex' }}>{meta.icon}</Box>
                    <Typography sx={{ fontSize: 11, color: 'text.secondary' }}>
                      {meta.label}
                    </Typography>
                  </Box>
                  <Typography variant="h5" sx={{ fontWeight: 600 }}>
                    {u.count}
                  </Typography>
                  <Box sx={{ display: 'flex', gap: 1, mt: 1, flexWrap: 'wrap' }}>
                    {parseInt(u.active_now || 0) > 0 && (
                      <Chip label={`${u.active_now} active`} size="small"
                        sx={{ bgcolor: '#D1FAE5', color: '#065F46', fontSize: 9, height: 18 }} />
                    )}
                    {parseInt(u.suspended || 0) > 0 && (
                      <Chip label={`${u.suspended} suspended`} size="small"
                        sx={{ bgcolor: '#FEE2E2', color: '#991B1B', fontSize: 9, height: 18 }} />
                    )}
                  </Box>
                </Box>
              </Grid>
            );
          })}
        </Grid>
      </Card>

      {/* Reports breakdown */}
      <Card sx={{ p: 3 }}>
        <Typography sx={{ fontSize: 12, letterSpacing: 1.5, textTransform: 'uppercase', color: 'text.secondary', mb: 2 }}>
          Reports Status
        </Typography>
        <Grid container spacing={2}>
          <Grid item xs={6} md={3}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
              <HourglassBottom sx={{ color: '#D97706' }} />
              <Box>
                <Typography variant="h5" sx={{ fontWeight: 600 }}>{stats.reports.pending || 0}</Typography>
                <Typography sx={{ fontSize: 10, color: 'text.secondary' }}>Pending</Typography>
              </Box>
            </Box>
          </Grid>
          <Grid item xs={6} md={3}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
              <Person sx={{ color: '#1E3A8A' }} />
              <Box>
                <Typography variant="h5" sx={{ fontWeight: 600 }}>{stats.reports.in_progress || 0}</Typography>
                <Typography sx={{ fontSize: 10, color: 'text.secondary' }}>In Progress</Typography>
              </Box>
            </Box>
          </Grid>
          <Grid item xs={6} md={3}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
              <CheckCircle sx={{ color: '#16A34A' }} />
              <Box>
                <Typography variant="h5" sx={{ fontWeight: 600 }}>{stats.reports.resolved || 0}</Typography>
                <Typography sx={{ fontSize: 10, color: 'text.secondary' }}>Resolved</Typography>
              </Box>
            </Box>
          </Grid>
          <Grid item xs={6} md={3}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
              <Description sx={{ color: '#C9A961' }} />
              <Box>
                <Typography variant="h5" sx={{ fontWeight: 600 }}>{stats.reports.today || 0}</Typography>
                <Typography sx={{ fontSize: 10, color: 'text.secondary' }}>Today</Typography>
              </Box>
            </Box>
          </Grid>
        </Grid>
      </Card>
    </Box>
  );
};

export default SystemOverviewPage;
