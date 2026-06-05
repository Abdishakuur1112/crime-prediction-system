import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { analyticsAPI } from '../../services/api';
import {
  Box, Card, Typography, Grid, Chip, LinearProgress, CircularProgress,
  Divider, IconButton, Tooltip, Avatar,
} from '@mui/material';
import {
  AddCircle, Description, Map, NotificationsActive, Warning, AccessTime,
  TrendingUp, EmojiEvents, LocationOn, Whatshot, CheckCircle,
  Schedule, Refresh, ArrowForward, Psychology, BarChart as BarChartIcon,
  ChevronRight, Shield,
} from '@mui/icons-material';
import {
  BarChart, Bar, XAxis, YAxis, ResponsiveContainer, Tooltip as RechartsTooltip,
  Cell, PieChart, Pie,
} from 'recharts';

// Pie chart palette (SPF navy + supporting colors)
const PIE_COLORS = ['#103B70', '#DC2626', '#D97706', '#16A34A', '#2563EB', '#7C3AED', '#0891B2'];

const severityColors = {
  P1: { bg: '#FEF2F2', color: '#991B1B' },
  P2: { bg: '#FFF7ED', color: '#9A3412' },
  P3: { bg: '#EFF6FF', color: '#1E40AF' },
  P4: { bg: '#F0FDF4', color: '#166534' },
};

const formatHour = (h) => `${String(h).padStart(2, '0')}:00`;

const timeAgo = (date) => {
  const diff = (Date.now() - new Date(date)) / 1000;
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
};

const greeting = () => {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
};

const OfficerDashboard = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const fetchData = async () => {
    try {
      const res = await analyticsAPI.officerDashboard();
      setData(res.data.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, []);

  if (loading) {
    return <Box sx={{ display: 'flex', justifyContent: 'center', mt: 10 }}><CircularProgress /></Box>;
  }
  if (!data) {
    return <Box sx={{ p: 4 }}><Typography color="error">Failed to load dashboard data.</Typography></Box>;
  }

  const perf = data.my_performance;

  return (
    <Box>
      {/* ===== HEADER ===== */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 3 }}>
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 500, mb: 0.5 }}>
            {greeting()}, {user?.full_name?.split(' ')[0]}
          </Typography>
          <Typography variant="caption" color="text.secondary" sx={{ letterSpacing: 1, textTransform: 'uppercase' }}>
            {user?.rank} · Field Terminal · Hodan
          </Typography>
        </Box>
        <Tooltip title="Refresh dashboard">
          <IconButton size="small" onClick={fetchData}><Refresh /></IconButton>
        </Tooltip>
      </Box>

      {/* ===== TOP ROW: DISTRICT RISK (big) + QUICK STATS ===== */}
      <Grid container spacing={2} sx={{ mb: 2 }}>
        {/* Crime Types in My District — pie chart */}
        <Grid item xs={12} md={7}>
          <Card sx={{ p: 2.5, height: '100%' }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 1.5 }}>
              <Box>
                <Typography sx={{ fontSize: 11, letterSpacing: 1.5, textTransform: 'uppercase',
                  color: 'text.secondary', mb: 0.3, fontWeight: 500 }}>
                  <Shield sx={{ fontSize: 13, verticalAlign: 'middle', mr: 0.5 }} />
                  Crime Types in Your District
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  Last 30 days · {data.crime_types?.reduce((s, c) => s + Number(c.count), 0) || 0} total incidents
                </Typography>
              </Box>
            </Box>

            {data.crime_types && data.crime_types.length > 0 ? (
              <Grid container spacing={2} alignItems="center">
                {/* Pie chart */}
                <Grid item xs={12} sm={6}>
                  <ResponsiveContainer width="100%" height={200}>
                    <PieChart>
                      <Pie
                        data={data.crime_types.map(c => ({ ...c, count: Number(c.count) }))}
                        dataKey="count"
                        nameKey="name"
                        cx="50%" cy="50%"
                        outerRadius={75}
                        innerRadius={40}
                        paddingAngle={2}
                      >
                        {data.crime_types.map((_, i) => (
                          <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                        ))}
                      </Pie>
                      <RechartsTooltip
                        contentStyle={{ fontSize: 12, borderRadius: 4, border: '1px solid #DDE5EF' }}
                        formatter={(v, n) => [`${v} incidents`, n]}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </Grid>

                {/* Legend with counts */}
                <Grid item xs={12} sm={6}>
                  <Box>
                    {data.crime_types.map((c, i) => {
                      const total = data.crime_types.reduce((s, x) => s + Number(x.count), 0);
                      const pct = total > 0 ? Math.round((Number(c.count) / total) * 100) : 0;
                      return (
                        <Box key={i} sx={{
                          display: 'flex', alignItems: 'center', gap: 1, py: 0.6,
                          borderBottom: i < data.crime_types.length - 1 ? '1px solid' : 'none',
                          borderColor: 'divider',
                        }}>
                          <Box sx={{
                            width: 10, height: 10, borderRadius: '2px',
                            bgcolor: PIE_COLORS[i % PIE_COLORS.length], flexShrink: 0,
                          }} />
                          <Typography sx={{ fontSize: 12, flex: 1 }} noWrap>{c.name}</Typography>
                          <Typography sx={{ fontSize: 12, fontFamily: 'JetBrains Mono, monospace', color: 'text.secondary' }}>
                            {c.count}
                          </Typography>
                          <Typography sx={{ fontSize: 11, fontWeight: 500, color: 'text.secondary', minWidth: 32, textAlign: 'right' }}>
                            {pct}%
                          </Typography>
                        </Box>
                      );
                    })}
                  </Box>
                </Grid>
              </Grid>
            ) : (
              <Box sx={{ textAlign: 'center', py: 5 }}>
                <Shield sx={{ fontSize: 40, color: 'text.secondary', opacity: 0.3, mb: 1 }} />
                <Typography variant="body2" color="text.secondary">
                  No incidents recorded in your district yet.
                </Typography>
              </Box>
            )}
          </Card>
        </Grid>

        {/* Quick stats — compact column */}
        <Grid item xs={12} md={5}>
          <Grid container spacing={2} sx={{ height: '100%' }}>
            <Grid item xs={4} md={12}>
              <Card sx={{ p: 1.5, cursor: 'pointer', '&:hover': { borderColor: 'primary.main' }}}
                onClick={() => navigate('/officer/my-reports')}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                  <Avatar sx={{ bgcolor: '#EFF6FF', color: '#2563EB', width: 36, height: 36 }}>
                    <Description sx={{ fontSize: 18 }} />
                  </Avatar>
                  <Box sx={{ flex: 1 }}>
                    <Typography sx={{ fontSize: 9.5, letterSpacing: 1, textTransform: 'uppercase', color: 'text.secondary' }}>
                      My reports today
                    </Typography>
                    <Typography variant="h6" sx={{ fontWeight: 500, lineHeight: 1.2 }}>
                      {data.quick_stats.my_today}
                    </Typography>
                  </Box>
                  <ChevronRight sx={{ fontSize: 18, color: 'text.secondary' }} />
                </Box>
              </Card>
            </Grid>
            <Grid item xs={4} md={12}>
              <Card sx={{ p: 1.5, cursor: 'pointer', '&:hover': { borderColor: '#D97706' }}}
                onClick={() => navigate('/officer/my-reports')}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                  <Avatar sx={{ bgcolor: '#FFF7ED', color: '#D97706', width: 36, height: 36 }}>
                    <Warning sx={{ fontSize: 18 }} />
                  </Avatar>
                  <Box sx={{ flex: 1 }}>
                    <Typography sx={{ fontSize: 9.5, letterSpacing: 1, textTransform: 'uppercase', color: 'text.secondary' }}>
                      Active in district
                    </Typography>
                    <Typography variant="h6" sx={{ fontWeight: 500, lineHeight: 1.2 }}>
                      {data.quick_stats.active_district}
                    </Typography>
                  </Box>
                  <ChevronRight sx={{ fontSize: 18, color: 'text.secondary' }} />
                </Box>
              </Card>
            </Grid>
            <Grid item xs={4} md={12}>
              <Card sx={{ p: 1.5, cursor: 'pointer', '&:hover': { borderColor: '#DC2626' }}}
                onClick={() => navigate('/officer/alerts')}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                  <Avatar sx={{ bgcolor: '#FEF2F2', color: '#DC2626', width: 36, height: 36 }}>
                    <NotificationsActive sx={{ fontSize: 18 }} />
                  </Avatar>
                  <Box sx={{ flex: 1 }}>
                    <Typography sx={{ fontSize: 9.5, letterSpacing: 1, textTransform: 'uppercase', color: 'text.secondary' }}>
                      Unread alerts
                    </Typography>
                    <Typography variant="h6" sx={{ fontWeight: 500, lineHeight: 1.2 }}>
                      {data.quick_stats.unread_alerts}
                    </Typography>
                  </Box>
                  <ChevronRight sx={{ fontSize: 18, color: 'text.secondary' }} />
                </Box>
              </Card>
            </Grid>
          </Grid>
        </Grid>
      </Grid>

      {/* ===== QUICK ACTIONS ===== */}
      <Grid container spacing={2} sx={{ mb: 2 }}>
        {[
          { label: 'File new report', desc: 'Submit an incident report', icon: <AddCircle />, color: '#2563EB', bg: '#EFF6FF', path: '/officer/submit-report' },
          { label: 'My reports', desc: 'View previous submissions', icon: <Description />, color: '#16A34A', bg: '#F0FDF4', path: '/officer/my-reports' },
          { label: 'District map', desc: 'View hotspots in your area', icon: <Map />, color: '#D97706', bg: '#FFF7ED', path: '/officer/district-map' },
        ].map((a, i) => (
          <Grid item xs={12} sm={4} key={i}>
            <Card sx={{
              p: 2, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 1.5,
              transition: 'all 0.15s',
              '&:hover': { borderColor: a.color, transform: 'translateY(-2px)', boxShadow: 2 },
            }} onClick={() => navigate(a.path)}>
              <Avatar sx={{ bgcolor: a.bg, color: a.color, width: 44, height: 44 }}>
                {React.cloneElement(a.icon, { sx: { fontSize: 22 } })}
              </Avatar>
              <Box sx={{ flex: 1 }}>
                <Typography sx={{ fontSize: 14, fontWeight: 500 }}>{a.label}</Typography>
                <Typography variant="caption" color="text.secondary">{a.desc}</Typography>
              </Box>
              <ArrowForward sx={{ fontSize: 16, color: 'text.secondary' }} />
            </Card>
          </Grid>
        ))}
      </Grid>

      {/* ===== MIDDLE ROW: PERFORMANCE + ACTIVITY CHART ===== */}
      <Grid container spacing={2} sx={{ mb: 2 }}>
        {/* My Performance */}
        <Grid item xs={12} md={5}>
          <Card sx={{ p: 2.5, height: '100%' }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
              <Box>
                <Typography sx={{ fontSize: 11, letterSpacing: 1, textTransform: 'uppercase', color: 'text.secondary', fontWeight: 500 }}>
                  <EmojiEvents sx={{ fontSize: 13, verticalAlign: 'middle', mr: 0.5 }} />
                  My performance
                </Typography>
                <Typography variant="caption" color="text.secondary">Last 7 days</Typography>
              </Box>
              {perf.total_officers > 0 && (
                <Chip
                  size="small"
                  label={`Rank #${perf.rank} of ${perf.total_officers}`}
                  sx={{ bgcolor: '#F1F5F9', fontWeight: 500, fontSize: 11 }}
                />
              )}
            </Box>

            <Grid container spacing={2} sx={{ mb: 2 }}>
              <Grid item xs={6}>
                <Typography sx={{ fontSize: 10, letterSpacing: 1, textTransform: 'uppercase', color: 'text.secondary' }}>
                  Reports filed
                </Typography>
                <Typography variant="h4" sx={{ fontWeight: 500, color: '#2563EB' }}>
                  {perf.reports_filed}
                </Typography>
              </Grid>
              <Grid item xs={6}>
                <Typography sx={{ fontSize: 10, letterSpacing: 1, textTransform: 'uppercase', color: 'text.secondary' }}>
                  Resolved
                </Typography>
                <Typography variant="h4" sx={{ fontWeight: 500, color: '#16A34A' }}>
                  {perf.resolved}
                </Typography>
              </Grid>
            </Grid>

            <Box sx={{ mb: 2 }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
                <Typography sx={{ fontSize: 11, color: 'text.secondary' }}>Resolution rate</Typography>
                <Typography sx={{ fontSize: 11, fontWeight: 500, fontFamily: 'JetBrains Mono, monospace' }}>
                  {perf.resolution_rate}%
                </Typography>
              </Box>
              <LinearProgress
                variant="determinate"
                value={perf.resolution_rate}
                sx={{
                  height: 6, borderRadius: 3, bgcolor: 'rgba(0,0,0,0.05)',
                  '& .MuiLinearProgress-bar': { bgcolor: '#16A34A', borderRadius: 3 }
                }}
              />
            </Box>

            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, p: 1.2, bgcolor: '#FFF7ED', borderRadius: 1 }}>
              <AccessTime sx={{ fontSize: 16, color: '#D97706' }} />
              <Typography sx={{ fontSize: 12 }}>
                Avg response time: <strong>{perf.avg_response_min} min</strong>
              </Typography>
            </Box>
          </Card>
        </Grid>

        {/* Activity Chart */}
        <Grid item xs={12} md={7}>
          <Card sx={{ p: 2.5, height: '100%' }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1.5 }}>
              <Box>
                <Typography sx={{ fontSize: 11, letterSpacing: 1, textTransform: 'uppercase', color: 'text.secondary', fontWeight: 500 }}>
                  <BarChartIcon sx={{ fontSize: 13, verticalAlign: 'middle', mr: 0.5 }} />
                  District activity
                </Typography>
                <Typography variant="caption" color="text.secondary">Incidents per day (last 7 days)</Typography>
              </Box>
              {data.peak_hours.length > 0 && (
                <Chip
                  size="small"
                  icon={<Schedule sx={{ fontSize: 14 }} />}
                  label={`Peak: ${formatHour(data.peak_hours[0])}`}
                  sx={{ bgcolor: '#FEF2F2', color: '#991B1B', fontSize: 11, fontWeight: 500 }}
                />
              )}
            </Box>

            <ResponsiveContainer width="100%" height={180}>
              <BarChart data={data.activity_chart} margin={{ top: 5, right: 5, left: -20, bottom: 0 }}>
                <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} allowDecimals={false} />
                <RechartsTooltip
                  contentStyle={{ fontSize: 12, borderRadius: 4, border: '1px solid #DDE5EF' }}
                  cursor={{ fill: 'rgba(0,0,0,0.04)' }}
                />
                <Bar dataKey="count" radius={[4, 4, 0, 0]} maxBarSize={40}>
                  {data.activity_chart.map((entry, i) => {
                    const max = Math.max(...data.activity_chart.map(d => d.count));
                    const color = entry.count === max && entry.count > 0 ? '#DC2626' :
                                  entry.count > max * 0.6 ? '#D97706' : '#103B70';
                    return <Cell key={i} fill={color} />;
                  })}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </Card>
        </Grid>
      </Grid>

      {/* ===== BOTTOM ROW: PRIORITY QUEUE + RECENT INCIDENTS ===== */}
      <Grid container spacing={2}>
        {/* Priority Queue */}
        <Grid item xs={12} md={6}>
          <Card sx={{ p: 2 }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1.5 }}>
              <Box>
                <Typography sx={{ fontSize: 11, letterSpacing: 1, textTransform: 'uppercase', color: 'text.secondary', fontWeight: 500 }}>
                  <Warning sx={{ fontSize: 13, verticalAlign: 'middle', mr: 0.5, color: '#DC2626' }} />
                  Priority queue
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {data.priority_queue.length > 0
                    ? `${data.priority_queue.length} incident${data.priority_queue.length > 1 ? 's' : ''} needing attention`
                    : 'No priority items'}
                </Typography>
              </Box>
            </Box>

            {data.priority_queue.length === 0 ? (
              <Box sx={{ p: 3, textAlign: 'center' }}>
                <CheckCircle sx={{ fontSize: 36, color: '#16A34A', opacity: 0.5, mb: 1 }} />
                <Typography variant="body2" color="text.secondary">
                  All clear! No high-priority incidents pending.
                </Typography>
              </Box>
            ) : (
              <Box>
                {data.priority_queue.map((inc, i) => {
                  const sev = severityColors[inc.severity];
                  return (
                    <Box key={inc.id}
                      onClick={() => navigate('/officer/my-reports')}
                      sx={{
                        py: 1.2, px: 1, borderRadius: 1, cursor: 'pointer',
                        borderBottom: i < data.priority_queue.length - 1 ? '1px solid' : 'none',
                        borderColor: 'divider',
                        '&:hover': { bgcolor: 'action.hover' },
                        display: 'flex', alignItems: 'center', gap: 1.5,
                      }}
                    >
                      <Chip label={inc.severity} size="small" sx={{
                        bgcolor: sev.bg, color: sev.color, fontWeight: 600,
                        fontSize: 10, height: 22, minWidth: 30,
                      }} />
                      <Box sx={{ flex: 1, minWidth: 0 }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                          <Typography sx={{ fontSize: 13, fontWeight: 500 }} noWrap>
                            {inc.crime_type_name}
                          </Typography>
                          <Typography className="mono" sx={{ fontSize: 10, color: 'text.secondary' }}>
                            {inc.report_code}
                          </Typography>
                        </Box>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, color: 'text.secondary' }}>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.3 }}>
                            <LocationOn sx={{ fontSize: 11 }} />
                            <Typography variant="caption">{inc.sector || 'Unknown'}</Typography>
                          </Box>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.3 }}>
                            <AccessTime sx={{ fontSize: 11 }} />
                            <Typography variant="caption">{timeAgo(inc.occurred_at)}</Typography>
                          </Box>
                        </Box>
                      </Box>
                      <Chip label={inc.status} size="small" variant="outlined" sx={{ fontSize: 10, height: 20 }} />
                    </Box>
                  );
                })}
              </Box>
            )}
          </Card>
        </Grid>

        {/* Recent Incidents */}
        <Grid item xs={12} md={6}>
          <Card sx={{ p: 2 }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1.5 }}>
              <Box>
                <Typography sx={{ fontSize: 11, letterSpacing: 1, textTransform: 'uppercase', color: 'text.secondary', fontWeight: 500 }}>
                  <TrendingUp sx={{ fontSize: 13, verticalAlign: 'middle', mr: 0.5 }} />
                  Recent in Hodan
                </Typography>
                <Typography variant="caption" color="text.secondary">Last 5 incidents</Typography>
              </Box>
              <Tooltip title="View all">
                <IconButton size="small" onClick={() => navigate('/officer/my-reports')}>
                  <ArrowForward sx={{ fontSize: 16 }} />
                </IconButton>
              </Tooltip>
            </Box>

            {data.recent_incidents.length === 0 ? (
              <Typography variant="body2" color="text.secondary" sx={{ p: 2, textAlign: 'center' }}>
                No incidents yet.
              </Typography>
            ) : (
              <Box>
                {data.recent_incidents.map((inc, i) => {
                  const sev = severityColors[inc.severity];
                  return (
                    <Box key={inc.id}
                      sx={{
                        py: 1.2, px: 1, borderRadius: 1,
                        borderBottom: i < data.recent_incidents.length - 1 ? '1px solid' : 'none',
                        borderColor: 'divider',
                        display: 'flex', alignItems: 'center', gap: 1.5,
                      }}
                    >
                      <Chip label={inc.severity} size="small" sx={{
                        bgcolor: sev.bg, color: sev.color, fontWeight: 600,
                        fontSize: 10, height: 22, minWidth: 30,
                      }} />
                      <Box sx={{ flex: 1, minWidth: 0 }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                          <Typography sx={{ fontSize: 13, fontWeight: 500 }} noWrap>
                            {inc.crime_type_name}
                          </Typography>
                          <Typography className="mono" sx={{ fontSize: 10, color: 'text.secondary' }}>
                            {inc.report_code}
                          </Typography>
                        </Box>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, color: 'text.secondary' }}>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.3 }}>
                            <LocationOn sx={{ fontSize: 11 }} />
                            <Typography variant="caption">{inc.sector || 'Unknown'}</Typography>
                          </Box>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.3 }}>
                            <AccessTime sx={{ fontSize: 11 }} />
                            <Typography variant="caption">{timeAgo(inc.occurred_at)}</Typography>
                          </Box>
                        </Box>
                      </Box>
                      <Chip label={inc.status} size="small" variant="outlined" sx={{ fontSize: 10, height: 20 }} />
                    </Box>
                  );
                })}
              </Box>
            )}
          </Card>
        </Grid>
      </Grid>
    </Box>
  );
};

export default OfficerDashboard;
