import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { analyticsAPI, predictionsAPI, alertsAPI } from '../../services/api';
import {
  Box, Card, Typography, Grid, Chip, Button, List, ListItem, ListItemText,
  Divider, CircularProgress, LinearProgress, IconButton, Tooltip,
} from '@mui/material';
import {
  Warning, AccessTime, LocationOn, Refresh, ArrowForward, TrendingUp,
  TrendingDown, Schedule, CheckCircle, Cancel, ChevronRight, FiberManualRecord,
  Speed, Psychology, Whatshot, NotificationsActive,
} from '@mui/icons-material';

const severityColors = {
  P1: { bg: '#FEF2F2', color: '#991B1B', dot: '#DC2626' },
  P2: { bg: '#FFF7ED', color: '#9A3412', dot: '#D97706' },
  P3: { bg: '#EFF6FF', color: '#1E40AF', dot: '#2563EB' },
  P4: { bg: '#F0FDF4', color: '#166534', dot: '#16A34A' },
};

const riskColors = {
  CRITICAL: '#DC2626', HIGH: '#D97706', MEDIUM: '#2563EB', LOW: '#16A34A',
};

const CommandCenter = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);
  const [predictions, setPredictions] = useState([]);
  const [alerts, setAlerts] = useState([]);

  const fetchData = async () => {
    try {
      const [dashRes, riskRes, alertsRes] = await Promise.all([
        analyticsAPI.dashboard(),
        predictionsAPI.riskLevels(),
        alertsAPI.list({ limit: 8 }),
      ]);
      setData(dashRes.data);
      setPredictions(riskRes.data.predictions);
      setAlerts(alertsRes.data.alerts || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 30000);
    return () => clearInterval(interval);
  }, []);

  if (loading) {
    return <Box sx={{ display: 'flex', justifyContent: 'center', mt: 10 }}><CircularProgress /></Box>;
  }

  const timeAgo = (date) => {
    const diff = (Date.now() - new Date(date)) / 1000;
    if (diff < 60) return 'just now';
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
    return `${Math.floor(diff / 86400)}d ago`;
  };

  const m = data.metrics;

  return (
    <Box>
      {/* Header */}
      <Box sx={{ mb: 3, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <Box>
          <Typography variant="h5" sx={{ fontWeight: 500 }}>Command center</Typography>
          <Typography variant="caption" color="text.secondary" sx={{ letterSpacing: 1, textTransform: 'uppercase' }}>
            Real-time situation overview · last refresh: just now
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 1 }}>
          <Tooltip title="Refresh">
            <IconButton size="small" onClick={fetchData}><Refresh /></IconButton>
          </Tooltip>
        </Box>
      </Box>

      {/* Top metric cards */}
      <Grid container spacing={2} sx={{ mb: 3 }}>
        {[
          { label: 'Active incidents', value: m.active_incidents || 0, icon: <Warning />, color: '#DC2626', sub: 'requiring attention' },
          { label: 'Pending response', value: m.pending_response || 0, icon: <Schedule />, color: '#D97706', sub: 'awaiting dispatch' },
          { label: 'Reports (24h)', value: m.reports_24h || 0, icon: <TrendingUp />, color: '#2563EB', sub: 'submitted today' },
          { label: 'Active officers', value: m.active_officers || 0, icon: <CheckCircle />, color: '#16A34A', sub: 'on duty' },
        ].map((stat, i) => (
          <Grid item xs={12} sm={6} md={3} key={i}>
            <Card sx={{ p: 2 }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                <Box>
                  <Typography sx={{ fontSize: 10, letterSpacing: 1, textTransform: 'uppercase', color: 'text.secondary', mb: 0.5 }}>
                    {stat.label}
                  </Typography>
                  <Typography variant="h3" sx={{ fontWeight: 500, lineHeight: 1 }}>{stat.value}</Typography>
                  <Typography sx={{ fontSize: 10, color: 'text.secondary', mt: 0.5 }}>{stat.sub}</Typography>
                </Box>
                <Box sx={{ color: stat.color, opacity: 0.7 }}>
                  {React.cloneElement(stat.icon, { sx: { fontSize: 28 } })}
                </Box>
              </Box>
            </Card>
          </Grid>
        ))}
      </Grid>

      <Grid container spacing={2}>
        {/* Priority incidents */}
        <Grid item xs={12} md={7}>
          <Card sx={{ p: 0, height: '100%' }}>
            <Box sx={{ p: 2, borderBottom: '1px solid', borderColor: 'divider', display: 'flex', justifyContent: 'space-between' }}>
              <Box>
                <Typography sx={{ fontSize: 14, fontWeight: 500 }}>Priority incidents</Typography>
                <Typography variant="caption" color="text.secondary">Active reports requiring command attention</Typography>
              </Box>
              <Button size="small" endIcon={<ArrowForward />} onClick={() => navigate('/admin/reports')}>
                View all
              </Button>
            </Box>
            <List dense disablePadding>
              {(data.recent_alerts || []).length === 0 && (
                <Box sx={{ p: 4, textAlign: 'center', color: 'text.secondary' }}>
                  <CheckCircle sx={{ fontSize: 40, opacity: 0.3, mb: 1 }} />
                  <Typography variant="body2">No active priority incidents.</Typography>
                </Box>
              )}
              {(data.recent_alerts || []).map((r, i) => (
                <React.Fragment key={i}>
                  {i > 0 && <Divider />}
                  <ListItem sx={{ py: 1.5, '&:hover': { bgcolor: 'action.hover' }, cursor: 'pointer' }}>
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
                          <span><LocationOn sx={{ fontSize: 11, mr: 0.3, verticalAlign: 'middle' }} />{r.district_name}</span>
                          <span><AccessTime sx={{ fontSize: 11, mr: 0.3, verticalAlign: 'middle' }} />{timeAgo(r.occurred_at)}</span>
                        </Box>
                      }
                    />
                    <ChevronRight sx={{ color: 'text.disabled', fontSize: 18 }} />
                  </ListItem>
                </React.Fragment>
              ))}
            </List>
          </Card>
        </Grid>

        {/* Top risk districts */}
        <Grid item xs={12} md={5}>
          <Card sx={{ p: 0, height: '100%' }}>
            <Box sx={{ p: 2, borderBottom: '1px solid', borderColor: 'divider', display: 'flex', justifyContent: 'space-between' }}>
              <Box>
                <Typography sx={{ fontSize: 14, fontWeight: 500 }}>
                  <Psychology sx={{ fontSize: 16, mr: 0.5, verticalAlign: 'middle' }} />
                  AI risk forecast
                </Typography>
                <Typography variant="caption" color="text.secondary">Top 5 districts · next 72h</Typography>
              </Box>
              <Button size="small" endIcon={<ArrowForward />} onClick={() => navigate('/admin/ai-predictions')}>
                Details
              </Button>
            </Box>
            <List dense disablePadding>
              {predictions.slice(0, 5).map((p, i) => (
                <React.Fragment key={p.id}>
                  {i > 0 && <Divider />}
                  <ListItem sx={{ py: 1.5 }}>
                    <Box sx={{
                      width: 28, height: 28, borderRadius: '50%',
                      bgcolor: 'action.hover', color: 'text.secondary',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontSize: 12, fontWeight: 500, mr: 2,
                    }}>
                      {i + 1}
                    </Box>
                    <ListItemText
                      primary={
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <Typography sx={{ fontSize: 13, fontWeight: 500 }}>{p.district_name}</Typography>
                          <Typography sx={{ fontSize: 11, fontWeight: 500, color: riskColors[p.risk_level] }}>
                            {p.risk_level}
                          </Typography>
                        </Box>
                      }
                      secondary={
                        <Box sx={{ mt: 0.5 }}>
                          <LinearProgress
                            variant="determinate"
                            value={p.risk_score * 10}
                            sx={{
                              height: 4, borderRadius: 2,
                              bgcolor: 'action.hover',
                              '& .MuiLinearProgress-bar': { bgcolor: riskColors[p.risk_level] }
                            }}
                          />
                          <Box sx={{ display: 'flex', justifyContent: 'space-between', mt: 0.3 }}>
                            <Typography variant="caption" sx={{ fontSize: 10, color: 'text.secondary' }}>
                              Peak: {p.peak_hour_start}:00 – {p.peak_hour_end}:00
                            </Typography>
                            <Typography variant="caption" className="mono" sx={{ fontSize: 10 }}>
                              {p.risk_score}/10
                            </Typography>
                          </Box>
                        </Box>
                      }
                    />
                  </ListItem>
                </React.Fragment>
              ))}
            </List>
          </Card>
        </Grid>

        {/* Live Alerts Feed — critical + cluster alerts */}
        <Grid item xs={12}>
          <Card sx={{ p: 0 }}>
            <Box sx={{ p: 2, borderBottom: '1px solid', borderColor: 'divider', display: 'flex', justifyContent: 'space-between' }}>
              <Box>
                <Typography sx={{ fontSize: 14, fontWeight: 500 }}>
                  <NotificationsActive sx={{ fontSize: 16, mr: 0.5, verticalAlign: 'middle' }} />
                  Live alerts feed
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  Automated P1 critical & crime-cluster alerts
                </Typography>
              </Box>
            </Box>
            <List dense disablePadding>
              {alerts.length === 0 && (
                <Box sx={{ p: 4, textAlign: 'center', color: 'text.secondary' }}>
                  <CheckCircle sx={{ fontSize: 40, opacity: 0.3, mb: 1 }} />
                  <Typography variant="body2">No alerts. All clear.</Typography>
                </Box>
              )}
              {alerts.map((a, i) => {
                const isCluster = a.category === 'cluster';
                const isCritical = a.category === 'critical';
                return (
                  <React.Fragment key={a.id}>
                    {i > 0 && <Divider />}
                    <ListItem sx={{ py: 1.5 }}>
                      <Box sx={{
                        width: 32, height: 32, borderRadius: 1, mr: 2,
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        bgcolor: isCluster ? '#FFF7ED' : isCritical ? '#FEF2F2' : '#EFF6FF',
                        color: isCluster ? '#9A3412' : isCritical ? '#991B1B' : '#1E40AF',
                        flexShrink: 0,
                      }}>
                        {isCluster ? <Whatshot sx={{ fontSize: 18 }} />
                          : isCritical ? <Warning sx={{ fontSize: 18 }} />
                          : <NotificationsActive sx={{ fontSize: 18 }} />}
                      </Box>
                      <ListItemText
                        primary={
                          <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                            <Chip
                              label={isCluster ? 'CLUSTER' : isCritical ? 'P1 CRITICAL' : 'INFO'}
                              size="small"
                              sx={{
                                bgcolor: isCluster ? '#FFF7ED' : isCritical ? '#FEF2F2' : '#EFF6FF',
                                color: isCluster ? '#9A3412' : isCritical ? '#991B1B' : '#1E40AF',
                                fontWeight: 600, fontSize: 9, height: 18,
                              }}
                            />
                            {a.unread === 0 || a.is_read === 0 ? (
                              <FiberManualRecord sx={{ fontSize: 8, color: 'error.main' }} />
                            ) : null}
                          </Box>
                        }
                        secondary={
                          <Typography sx={{ fontSize: 12, color: 'text.primary', mt: 0.3 }}>
                            {a.message}
                          </Typography>
                        }
                      />
                      <Typography variant="caption" sx={{ fontSize: 10, color: 'text.secondary', whiteSpace: 'nowrap', ml: 1 }}>
                        {timeAgo(a.created_at)}
                      </Typography>
                    </ListItem>
                  </React.Fragment>
                );
              })}
            </List>
          </Card>
        </Grid>
      </Grid>
    </Box>
  );
};

export default CommandCenter;
