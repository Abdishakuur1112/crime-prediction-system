import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { analyticsAPI, predictionsAPI, alertsAPI, reportsAPI } from '../../services/api';
import {
  Box, Card, Typography, Grid, Chip, Button, List, ListItem, ListItemText,
  Divider, CircularProgress, LinearProgress, IconButton, Tooltip,
  Select, MenuItem, FormControl,
} from '@mui/material';
import {
  Warning, AccessTime, LocationOn, Refresh, ArrowForward, TrendingUp,
  TrendingDown, Schedule, CheckCircle, Cancel, ChevronRight, FiberManualRecord,
  Speed, Psychology, Whatshot, NotificationsActive,
} from '@mui/icons-material';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip as ReTooltip, ResponsiveContainer,
} from 'recharts';
import { MapContainer, TileLayer, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import 'leaflet.heat';

const severityColors = {
  P1: { bg: '#FEF2F2', color: '#991B1B', dot: '#DC2626' },
  P2: { bg: '#FFF7ED', color: '#9A3412', dot: '#D97706' },
  P3: { bg: '#EFF6FF', color: '#1E40AF', dot: '#2563EB' },
  P4: { bg: '#F0FDF4', color: '#166534', dot: '#16A34A' },
};

const riskColors = {
  CRITICAL: '#DC2626', HIGH: '#D97706', MEDIUM: '#2563EB', LOW: '#16A34A',
};

// v79: heatmap layer for the embedded command-center crime map
const HeatLayer = ({ points }) => {
  const map = useMap();
  const layerRef = useRef(null);
  useEffect(() => {
    if (!map) return;
    if (layerRef.current) { map.removeLayer(layerRef.current); layerRef.current = null; }
    if (points.length > 0 && L.heatLayer) {
      layerRef.current = L.heatLayer(points, {
        radius: 28, blur: 20, maxZoom: 17,
        gradient: { 0.2: '#3b82f6', 0.4: '#22c55e', 0.6: '#eab308', 0.8: '#f97316', 1.0: '#ef4444' },
      }).addTo(map);
    }
    return () => { if (layerRef.current) { map.removeLayer(layerRef.current); layerRef.current = null; } };
  }, [map, points]);
  return null;
};

// keep the embedded map sized correctly
const MapResizer = () => {
  const map = useMap();
  useEffect(() => {
    const t = setTimeout(() => map.invalidateSize(), 200);
    return () => clearTimeout(t);
  }, [map]);
  return null;
};

const CommandCenter = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);
  const [predictions, setPredictions] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [trendData, setTrendData] = useState([]);
  const [trendDays, setTrendDays] = useState(7);
  const [heatReports, setHeatReports] = useState([]);

  const fetchData = async () => {
    try {
      const [dashRes, riskRes, alertsRes, repRes] = await Promise.all([
        analyticsAPI.dashboard(),
        predictionsAPI.riskLevels(),
        alertsAPI.list({ limit: 8 }),
        reportsAPI.list({ limit: 200 }).catch(() => ({ data: { reports: [] } })),
      ]);
      setData(dashRes.data);
      setPredictions(riskRes.data.predictions);
      setAlerts(alertsRes.data.alerts || []);
      setHeatReports(repRes.data.reports || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const fetchTrend = async (days) => {
    try {
      const res = await analyticsAPI.dailyTrend(days);
      setTrendData(res.data.series || []);
    } catch (err) {
      setTrendData([]);
    }
  };

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 30000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => { fetchTrend(trendDays); }, [trendDays]);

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

      {/* v79: Daily incident trend + Crime heat map */}
      <Grid container spacing={2} sx={{ mb: 3 }}>
        <Grid item xs={12} md={6}>
          <Card sx={{ p: 2, height: 400 }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
              <Box>
                <Typography sx={{ fontSize: 14, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 0.5 }}>
                  <TrendingUp sx={{ fontSize: 18 }} /> Daily incident trend
                </Typography>
                <Typography variant="caption" color="text.secondary">Reports per day</Typography>
              </Box>
              <FormControl size="small">
                <Select value={trendDays} onChange={(e) => setTrendDays(e.target.value)} sx={{ fontSize: 13 }}>
                  <MenuItem value={1}>Last 1 day</MenuItem>
                  <MenuItem value={7}>Last 7 days</MenuItem>
                  <MenuItem value={30}>Last 30 days</MenuItem>
                  <MenuItem value={90}>Last 90 days</MenuItem>
                </Select>
              </FormControl>
            </Box>
            <ResponsiveContainer width="100%" height="88%">
              <AreaChart data={trendData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#2563EB" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="#2563EB" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 10 }} interval="preserveStartEnd" />
                <YAxis tick={{ fontSize: 10 }} allowDecimals={false} />
                <ReTooltip />
                <Area type="monotone" dataKey="count" stroke="#2563EB" strokeWidth={2} fill="url(#trendFill)" name="Incidents" />
              </AreaChart>
            </ResponsiveContainer>
          </Card>
        </Grid>

        <Grid item xs={12} md={6}>
          <Card sx={{ p: 0, height: 400, overflow: 'hidden' }}>
            <Box sx={{ p: 2, pb: 1, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <Box>
                <Typography sx={{ fontSize: 14, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 0.5 }}>
                  <Whatshot sx={{ fontSize: 18 }} /> Crime heat map
                </Typography>
                <Typography variant="caption" color="text.secondary">Live incident density</Typography>
              </Box>
              <Button size="small" endIcon={<ArrowForward />} onClick={() => navigate('/admin/tactical-map')}>
                Full map
              </Button>
            </Box>
            <Box sx={{ height: 330 }}>
              <MapContainer
                center={[2.0469, 45.3182]} zoom={12}
                style={{ height: '100%', width: '100%' }}
                scrollWheelZoom={false}
              >
                <TileLayer url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png" />
                <MapResizer />
                <HeatLayer points={heatReports
                  .filter(r => r.latitude && r.longitude)
                  .map(r => {
                    const w = r.severity === 'P1' ? 1 : r.severity === 'P2' ? 0.75 : r.severity === 'P3' ? 0.5 : 0.3;
                    return [parseFloat(r.latitude), parseFloat(r.longitude), w];
                  })} />
              </MapContainer>
            </Box>
          </Card>
        </Grid>
      </Grid>

      {/* Three side-by-side panels */}
      <Grid container spacing={2}>
        <Grid item xs={12} md={4}>
          <Card sx={{ p: 0, height: 440, display: 'flex', flexDirection: 'column' }}>
            <Box sx={{ p: 2, borderBottom: '1px solid', borderColor: 'divider', display: 'flex', justifyContent: 'space-between' }}>
              <Box>
                <Typography sx={{ fontSize: 14, fontWeight: 500 }}>Priority incidents</Typography>
                <Typography variant="caption" color="text.secondary">Active reports requiring command attention</Typography>
              </Box>
              <Button size="small" endIcon={<ArrowForward />} onClick={() => navigate('/admin/reports')}>
                View all
              </Button>
            </Box>
            <List dense disablePadding sx={{ overflowY: 'auto', flexGrow: 1 }}>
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
        <Grid item xs={12} md={4}>
          <Card sx={{ p: 0, height: 440, display: 'flex', flexDirection: 'column' }}>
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
            <List dense disablePadding sx={{ overflowY: 'auto', flexGrow: 1 }}>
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
        <Grid item xs={12} md={4}>
          <Card sx={{ p: 0, height: 440, display: 'flex', flexDirection: 'column' }}>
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
            <List dense disablePadding sx={{ overflowY: 'auto', flexGrow: 1 }}>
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
