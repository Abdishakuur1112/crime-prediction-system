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

      {/* Recent Activity Feed (v74) */}
      <Card sx={{ p: 3, mt: 3 }}>
        <Typography sx={{ fontSize: 12, letterSpacing: 1.5, textTransform: 'uppercase', color: 'text.secondary', mb: 2, display: 'flex', alignItems: 'center', gap: 1 }}>
          <History sx={{ fontSize: 16 }} /> Recent Activity
        </Typography>
        {(!stats.recent_activity || stats.recent_activity.length === 0) ? (
          <Typography sx={{ fontSize: 13, color: 'text.secondary', py: 2, textAlign: 'center' }}>
            Wali dhaqdhaqaaq lama diiwaangelin.
          </Typography>
        ) : (
          <Box>
            {stats.recent_activity.map((a, i) => {
              const isLast = i === stats.recent_activity.length - 1;
              const failed = a.status === 'failure';
              return (
                <Box key={a.id} sx={{ display: 'flex', gap: 1.5, pb: isLast ? 0 : 2 }}>
                  {/* dot + line */}
                  <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', pt: 0.4 }}>
                    <Box sx={{
                      width: 9, height: 9, borderRadius: '50%',
                      bgcolor: failed ? '#DC2626' : '#16A34A', flexShrink: 0,
                    }} />
                    {!isLast && <Box sx={{ width: 2, flexGrow: 1, minHeight: 22, bgcolor: 'divider', mt: 0.5 }} />}
                  </Box>
                  {/* content */}
                  <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                    <Typography sx={{ fontSize: 13, fontWeight: 500, lineHeight: 1.3 }}>
                      {a.action_description || a.action_type}
                    </Typography>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 0.3, flexWrap: 'wrap' }}>
                      <Typography sx={{ fontSize: 11, color: 'text.secondary' }}>
                        {a.user_full_name || 'System'}
                        {a.user_role ? ` · ${a.user_role}` : ''}
                      </Typography>
                      <Typography sx={{ fontSize: 11, color: 'text.disabled' }}>
                        · {new Date(a.created_at).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
                      </Typography>
                      {failed && (
                        <Chip label="failed" size="small" sx={{ bgcolor: '#FEE2E2', color: '#991B1B', fontSize: 9, height: 16 }} />
                      )}
                    </Box>
                  </Box>
                </Box>
              );
            })}
          </Box>
        )}
      </Card>
    </Box>
  );
};

export default SystemOverviewPage;
