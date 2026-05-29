import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { analyticsAPI, reportsAPI, alertsAPI } from '../../services/api';
import {
  Box, Card, Typography, Grid, Button, Chip, List, ListItem, ListItemText,
  Divider, IconButton, CircularProgress, Avatar,
} from '@mui/material';
import {
  AddCircle, Description, Map, NotificationsActive, TrendingUp,
  AccessTime, LocationOn, Warning, CheckCircle,
} from '@mui/icons-material';

const severityColors = {
  P1: { bg: '#FEF2F2', color: '#991B1B' },
  P2: { bg: '#FFF7ED', color: '#9A3412' },
  P3: { bg: '#EFF6FF', color: '#1E40AF' },
  P4: { bg: '#F0FDF4', color: '#166534' },
};

const OfficerDashboard = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState({
    metrics: { my_reports_today: 0, district_active: 0, unread_alerts: 0 },
    recent_reports: [],
    district_alerts: [],
  });

  useEffect(() => {
    const fetch = async () => {
      try {
        const [reportsRes, alertsRes] = await Promise.all([
          reportsAPI.list({ limit: 10 }),
          alertsAPI.list({ limit: 5 }),
        ]);

        const myReports = reportsRes.data.reports || [];
        const todayStart = new Date();
        todayStart.setHours(0, 0, 0, 0);

        setData({
          metrics: {
            my_reports_today: myReports.filter(r =>
              new Date(r.reported_at) >= todayStart && r.reported_by_service_id === user.service_id
            ).length,
            district_active: myReports.filter(r =>
              ['open', 'dispatched', 'in_progress'].includes(r.status)
            ).length,
            unread_alerts: alertsRes.data.unread_count,
          },
          recent_reports: myReports.slice(0, 8),
          district_alerts: alertsRes.data.alerts.slice(0, 5),
        });
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    fetch();
  }, [user]);

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', mt: 10 }}>
        <CircularProgress />
      </Box>
    );
  }

  const timeAgo = (date) => {
    const diff = (Date.now() - new Date(date)) / 1000;
    if (diff < 60) return 'just now';
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
    return `${Math.floor(diff / 86400)}d ago`;
  };

  return (
    <Box>
      {/* Welcome banner */}
      <Box sx={{ mb: 3 }}>
        <Typography variant="h5" sx={{ mb: 0.5 }}>
          Good {new Date().getHours() < 12 ? 'morning' : new Date().getHours() < 17 ? 'afternoon' : 'evening'}, {user?.full_name?.split(' ')[0]}
        </Typography>
        <Typography variant="caption" color="text.secondary" sx={{ letterSpacing: 1, textTransform: 'uppercase' }}>
          {user?.rank} · Field terminal · {user?.district_name || 'No district assigned'}
        </Typography>
      </Box>

      {/* Quick actions */}
      <Grid container spacing={2} sx={{ mb: 3 }}>
        <Grid item xs={12} sm={4}>
          <Card sx={{ p: 2.5, cursor: 'pointer', '&:hover': { borderColor: 'primary.main' } }}
                onClick={() => navigate('/officer/submit-report')}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
              <Avatar sx={{ bgcolor: '#EFF6FF', color: '#1E40AF', width: 44, height: 44 }}>
                <AddCircle />
              </Avatar>
              <Box>
                <Typography sx={{ fontWeight: 500 }}>File new report</Typography>
                <Typography variant="caption" color="text.secondary">Submit an incident report</Typography>
              </Box>
            </Box>
          </Card>
        </Grid>
        <Grid item xs={12} sm={4}>
          <Card sx={{ p: 2.5, cursor: 'pointer', '&:hover': { borderColor: 'primary.main' } }}
                onClick={() => navigate('/officer/my-reports')}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
              <Avatar sx={{ bgcolor: '#F0FDF4', color: '#16A34A', width: 44, height: 44 }}>
                <Description />
              </Avatar>
              <Box>
                <Typography sx={{ fontWeight: 500 }}>My reports</Typography>
                <Typography variant="caption" color="text.secondary">View previous submissions</Typography>
              </Box>
            </Box>
          </Card>
        </Grid>
        <Grid item xs={12} sm={4}>
          <Card sx={{ p: 2.5, cursor: 'pointer', '&:hover': { borderColor: 'primary.main' } }}
                onClick={() => navigate('/officer/district-map')}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
              <Avatar sx={{ bgcolor: '#FFF7ED', color: '#D97706', width: 44, height: 44 }}>
                <Map />
              </Avatar>
              <Box>
                <Typography sx={{ fontWeight: 500 }}>District map</Typography>
                <Typography variant="caption" color="text.secondary">View hotspots in your area</Typography>
              </Box>
            </Box>
          </Card>
        </Grid>
      </Grid>

      {/* Stats */}
      <Grid container spacing={2} sx={{ mb: 3 }}>
        {[
          { label: 'My reports today', value: data.metrics.my_reports_today, icon: <Description />, color: '#2563EB', path: '/officer/my-reports' },
          { label: 'Active in district', value: data.metrics.district_active, icon: <Warning />, color: '#D97706', path: '/officer/my-reports' },
          { label: 'Unread alerts', value: data.metrics.unread_alerts, icon: <NotificationsActive />, color: '#DC2626', path: '/officer/alerts' },
        ].map((stat, i) => (
          <Grid item xs={12} sm={4} key={i}>
            <Card
              sx={{
                p: 2, cursor: 'pointer',
                transition: 'border-color 0.15s',
                '&:hover': { borderColor: stat.color },
              }}
              onClick={() => navigate(stat.path)}
            >
              <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                <Box>
                  <Typography sx={{ fontSize: 11, letterSpacing: 1, textTransform: 'uppercase', color: 'text.secondary' }}>
                    {stat.label}
                  </Typography>
                  <Typography variant="h4" sx={{ fontWeight: 500, mt: 0.5 }}>{stat.value}</Typography>
                </Box>
                <Box sx={{ color: stat.color, opacity: 0.7 }}>
                  {React.cloneElement(stat.icon, { sx: { fontSize: 28 } })}
                </Box>
              </Box>
            </Card>
          </Grid>
        ))}
      </Grid>

      {/* Recent incidents in district */}
      <Card sx={{ p: 0 }}>
        <Box sx={{ p: 2, borderBottom: '1px solid', borderColor: 'divider', display: 'flex', justifyContent: 'space-between' }}>
          <Box>
            <Typography variant="h6" sx={{ fontSize: 14, fontWeight: 500 }}>
              Recent incidents in {user?.district_name || 'your district'}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              Last {data.recent_reports.length} reports
            </Typography>
          </Box>
          <Button size="small" onClick={() => navigate('/officer/my-reports')}>View all</Button>
        </Box>
        <List dense disablePadding>
          {data.recent_reports.length === 0 && (
            <Box sx={{ p: 4, textAlign: 'center', color: 'text.secondary' }}>
              <Typography variant="body2">No recent incidents in your district.</Typography>
            </Box>
          )}
          {data.recent_reports.map((r, i) => (
            <React.Fragment key={r.id}>
              {i > 0 && <Divider />}
              <ListItem sx={{ py: 1.5, px: 2, '&:hover': { bgcolor: 'action.hover' }, cursor: 'pointer' }}>
                <Chip label={r.severity} size="small" sx={{
                  bgcolor: severityColors[r.severity].bg,
                  color: severityColors[r.severity].color,
                  fontWeight: 500, fontSize: 10, mr: 2, minWidth: 28,
                }} />
                <ListItemText
                  primary={
                    <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                      <Typography sx={{ fontSize: 13, fontWeight: 500 }}>{r.crime_type_name}</Typography>
                      <Typography className="mono" sx={{ fontSize: 10, color: 'text.secondary' }}>
                        {r.report_code}
                      </Typography>
                    </Box>
                  }
                  secondary={
                    <Box sx={{ display: 'flex', gap: 2, mt: 0.3, fontSize: 11, color: 'text.secondary' }}>
                      <span><LocationOn sx={{ fontSize: 11, mr: 0.3, verticalAlign: 'middle' }} />{r.sector || r.district_name}</span>
                      <span><AccessTime sx={{ fontSize: 11, mr: 0.3, verticalAlign: 'middle' }} />{timeAgo(r.occurred_at)}</span>
                      <Chip label={r.status} size="small" variant="outlined" sx={{ height: 16, fontSize: 9 }} />
                    </Box>
                  }
                />
              </ListItem>
            </React.Fragment>
          ))}
        </List>
      </Card>
    </Box>
  );
};

export default OfficerDashboard;
