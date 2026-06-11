import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { analyticsAPI, reportsAPI, commanderAPI, civilianReportsAPI } from '../../services/api';
import {
  Box, Card, Typography, Tabs, Tab, Chip, Grid, Table, TableBody, TableCell,
  TableContainer, TableHead, TableRow, Button, ButtonGroup, Select, MenuItem, FormControl,
  InputLabel, CircularProgress, Divider, IconButton, Tooltip, LinearProgress, Alert,
  Dialog, DialogTitle, DialogContent, DialogActions, TextField, ToggleButton, ToggleButtonGroup,
} from '@mui/material';
import {
  Description, Timeline, Psychology, Refresh, Download, FilterList,
  Warning, CheckCircle, Schedule, TrendingUp, TrendingDown, ArrowUpward,
  ArrowDownward, LocationOn, AccessTime, Edit, PlayArrow, RadioButtonChecked,
  Visibility, PhotoCamera, Place,
} from '@mui/icons-material';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip as RechartsTooltip, ResponsiveContainer,
  LineChart, Line, PieChart, Pie, Cell, Legend,
} from 'recharts';

const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000/api';
const UPLOAD_BASE = API_URL.replace('/api', '');

const severityColors = {
  P1: { bg: '#FEF2F2', color: '#991B1B' },
  P2: { bg: '#FFF7ED', color: '#9A3412' },
  P3: { bg: '#EFF6FF', color: '#1E40AF' },
  P4: { bg: '#F0FDF4', color: '#166534' },
};

const statusLabel = (s) => s === 'pending_review' ? 'Pending review' : s.replace('_', ' ');

// Lifecycle view: friendly labels + colors that auto-track the case stage.
const lifecycleMap = {
  open: 'pending', dispatched: 'pending',
  in_progress: 'investigating',
  pending_review: 'pending_review',
  resolved: 'resolved', closed: 'closed',
  disputed: 'disputed', rejected: 'rejected',
};
const lifecycleColors = {
  pending: { bg: '#FFF7ED', color: '#9A3412', label: 'Pending' },
  investigating: { bg: '#EFF6FF', color: '#1E40AF', label: 'Investigating' },
  pending_review: { bg: '#FEF9C3', color: '#854D0E', label: 'Pending review' },
  resolved: { bg: '#F0FDF4', color: '#166534', label: 'Resolved' },
  closed: { bg: '#F1F5F9', color: '#475569', label: 'Transferred' },
  disputed: { bg: '#FEF3C7', color: '#92400E', label: 'Disputed' },
  rejected: { bg: '#FEE2E2', color: '#991B1B', label: 'Rejected' },
};
const lifecycle = (s) => lifecycleColors[lifecycleMap[s]] || { bg: '#F1F5F9', color: '#475569', label: statusLabel(s) };

const ACTION_LABELS = {
  report_filed: 'Report filed',
  dispatched: 'Dispatched to commander',
  reassigned_to_commander: 'Reassigned to commander',
  referred_back: 'Referred back',
  investigation_started: 'Investigation started',
  case_resolved: 'Case resolved',
  report_submitted: 'Report submitted for review',
  officer_closed: 'Transferred by officer',
  officer_resolved: 'Resolved by officer',
  evidence_added: 'Evidence added',
  resolved: 'Resolved',
  disputed: 'Disputed',
  closed: 'Transferred',
};
const actionLabel = (a) => ACTION_LABELS[a] || (a || '').replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
const ACTION_COLORS = {
  report_filed: '#64748B', dispatched: '#1E3A8A', reassigned_to_commander: '#9333EA',
  referred_back: '#B45309', investigation_started: '#2563EB', case_resolved: '#16A34A',
  report_submitted: '#0E7490', evidence_added: '#6B21A8',
  officer_closed: '#374151', officer_resolved: '#16A34A',
  resolved: '#16A34A', disputed: '#DC2626', closed: '#475569',
};
const actionColor = (a) => ACTION_COLORS[a] || '#1E3A8A';

const CHART_COLORS = ['#2563EB', '#DC2626', '#D97706', '#16A34A', '#7C3AED', '#0891B2', '#DB2777', '#65A30D'];

const ReportsPage = () => {
  const { isAdmin } = useAuth();
  const [tab, setTab] = useState(0);
  const [loading, setLoading] = useState(true);
  const [immediate, setImmediate] = useState(null);
  const [allReports, setAllReports] = useState([]);
  const [historical, setHistorical] = useState(null);
  const [prediction, setPrediction] = useState(null);
  const [period, setPeriod] = useState(30);
  const [exporting, setExporting] = useState(null); // holds the section being exported

  // Status update dialog state
  const [statusDialog, setStatusDialog] = useState({ open: false, report: null });
  const [viewDialog, setViewDialog] = useState({ open: false, report: null });
  const [caseHistory, setCaseHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [evidenceList, setEvidenceList] = useState([]);

  const openView = async (report) => {
    setViewDialog({ open: true, report });
    setCaseHistory([]);
    setEvidenceList([]);
    setHistoryLoading(true);
    try {
      const res = await commanderAPI.caseHistory(report.id);
      setCaseHistory(res.data.history || []);
    } catch {
      setCaseHistory([]);
    } finally {
      setHistoryLoading(false);
    }
    try {
      const ev = await reportsAPI.evidence(report.id);
      setEvidenceList(ev.data.evidence || []);
    } catch {
      setEvidenceList([]);
    }
  };
  const [newStatus, setNewStatus] = useState('in_progress');
  const [resolutionNotes, setResolutionNotes] = useState('');
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const openStatusDialog = (report) => {
    setStatusDialog({ open: true, report });
    // Suggest next logical status, depending on role and current status
    let next = 'in_progress';
    if (isAdmin) {
      // Admin: if pending_review, suggest resolved (verify); otherwise progress forward
      if (report.status === 'pending_review') next = 'resolved';
      else if (report.status === 'open') next = 'in_progress';
      else if (report.status === 'in_progress') next = 'resolved';
    } else {
      // Officer: open → in_progress → resolved (which becomes pending_review)
      if (report.status === 'open') next = 'in_progress';
      else if (report.status === 'in_progress') next = 'resolved';
    }
    setNewStatus(next);
    setResolutionNotes('');
  };

  const closeStatusDialog = () => {
    setStatusDialog({ open: false, report: null });
    setResolutionNotes('');
  };

  const handleStatusUpdate = async () => {
    if (!statusDialog.report) return;
    setUpdatingStatus(true);
    try {
      await reportsAPI.updateStatus(statusDialog.report.id, newStatus, resolutionNotes);
      closeStatusDialog();
      await fetchData();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to update status.');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleExportPDF = async (sections, label) => {
    setExporting(sections);
    try {
      const res = await analyticsAPI.exportPDF(period, sections);
      const blob = new Blob([res.data], { type: 'application/pdf' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `SPF-${label}-Report-${new Date().toISOString().slice(0, 10)}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error('PDF export failed:', err);
      alert('Failed to generate PDF. Please try again.');
    } finally {
      setExporting(null);
    }
  };

  const fetchData = async () => {
    setLoading(true);
    try {
      const [iRes, hRes, pRes, allRes] = await Promise.all([
        analyticsAPI.immediate(),
        analyticsAPI.historical(period),
        isAdmin ? analyticsAPI.prediction() : Promise.resolve({ data: null }),
        reportsAPI.list(),
      ]);
      setImmediate(iRes.data);
      setHistorical(hRes.data);
      setAllReports(allRes.data.reports || []);
      if (pRes.data) setPrediction(pRes.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const [rejectedCivilian, setRejectedCivilian] = useState([]);

  useEffect(() => { fetchData(); }, [period]);

  useEffect(() => {
    civilianReportsAPI.list({ status: 'rejected' })
      .then(r => setRejectedCivilian(r.data.reports || []))
      .catch(() => setRejectedCivilian([]));
  }, []);

  const timeAgo = (date) => {
    const diff = (Date.now() - new Date(date)) / 1000;
    if (diff < 60) return 'just now';
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
    return `${Math.floor(diff / 86400)}d ago`;
  };

  if (loading) {
    return <Box sx={{ display: 'flex', justifyContent: 'center', mt: 10 }}><CircularProgress /></Box>;
  }

  return (
    <Box>
      {/* Header */}
      <Box sx={{ mb: 3, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <Box>
          <Typography variant="h5" sx={{ fontWeight: 500 }}>Reports</Typography>
          <Typography variant="caption" color="text.secondary" sx={{ letterSpacing: 1, textTransform: 'uppercase' }}>
            Immediate situation · historical analysis · AI predictions
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
          <Tooltip title="Refresh"><IconButton size="small" onClick={fetchData}><Refresh /></IconButton></Tooltip>
          <ButtonGroup size="small" variant="outlined" sx={{ flexWrap: 'wrap' }}>
            <Button
              startIcon={exporting === 'immediate' ? <CircularProgress size={13} /> : <Warning sx={{ fontSize: 15 }} />}
              onClick={() => handleExportPDF('immediate', 'Immediate')}
              disabled={!!exporting}
            >
              Immediate PDF
            </Button>
            <Button
              startIcon={exporting === 'historical' ? <CircularProgress size={13} /> : <Timeline sx={{ fontSize: 15 }} />}
              onClick={() => handleExportPDF('historical', 'Historical')}
              disabled={!!exporting}
            >
              Historical PDF
            </Button>
            {isAdmin && (
              <Button
                startIcon={exporting === 'prediction' ? <CircularProgress size={13} /> : <Psychology sx={{ fontSize: 15 }} />}
                onClick={() => handleExportPDF('prediction', 'Prediction')}
                disabled={!!exporting}
              >
                Prediction PDF
              </Button>
            )}
            <Button
              variant="contained"
              startIcon={exporting === 'all' ? <CircularProgress size={13} color="inherit" /> : <Download sx={{ fontSize: 15 }} />}
              onClick={() => handleExportPDF('all', 'Full')}
              disabled={!!exporting}
            >
              All-in-one PDF
            </Button>
          </ButtonGroup>
        </Box>
      </Box>

      {/* Tabs */}
      <Card sx={{ mb: 2 }}>
        <Tabs value={tab} onChange={(e, val) => setTab(val)} sx={{ borderBottom: 1, borderColor: 'divider' }}>
          <Tab icon={<Warning sx={{ fontSize: 16 }} />} iconPosition="start" label="Immediate report" sx={{ fontSize: 13, minHeight: 44 }} />
          <Tab icon={<Timeline sx={{ fontSize: 16 }} />} iconPosition="start" label="Historical analysis" sx={{ fontSize: 13, minHeight: 44 }} />
          {isAdmin && <Tab icon={<Psychology sx={{ fontSize: 16 }} />} iconPosition="start" label="AI prediction" sx={{ fontSize: 13, minHeight: 44 }} />}
        </Tabs>
      </Card>

      {/* IMMEDIATE REPORT TAB */}
      {tab === 0 && immediate && (
        <Box>
          <Grid container spacing={2} sx={{ mb: 2 }}>
            {[
              { label: 'New (last hour)', value: immediate.summary.new_last_hour || 0, color: '#DC2626', icon: <TrendingUp /> },
              { label: 'Awaiting response', value: immediate.summary.awaiting || 0, color: '#D97706', icon: <Schedule /> },
              { label: 'In progress', value: immediate.summary.in_progress || 0, color: '#2563EB', icon: <Warning /> },
              { label: 'Resolved (24h)', value: immediate.summary.resolved_24h || 0, color: '#16A34A', icon: <CheckCircle /> },
            ].map((s, i) => (
              <Grid item xs={6} md={3} key={i}>
                <Card sx={{ p: 2 }}>
                  <Typography sx={{ fontSize: 10, letterSpacing: 1, textTransform: 'uppercase', color: 'text.secondary' }}>{s.label}</Typography>
                  <Box sx={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', mt: 0.5 }}>
                    <Typography variant="h4" sx={{ fontWeight: 500 }}>{s.value}</Typography>
                    <Box sx={{ color: s.color, opacity: 0.6 }}>{React.cloneElement(s.icon, { sx: { fontSize: 20 }})}</Box>
                  </Box>
                </Card>
              </Grid>
            ))}
          </Grid>

          <Card>
            <Box sx={{ p: 2, borderBottom: '1px solid', borderColor: 'divider' }}>
              <Typography sx={{ fontSize: 14, fontWeight: 500 }}>All reports</Typography>
              <Typography variant="caption" color="text.secondary">Full lifecycle · pending → investigating → resolved</Typography>
            </Box>
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow sx={{ '& th': { fontSize: 10, letterSpacing: 1, textTransform: 'uppercase', color: 'text.secondary', fontWeight: 500 } }}>
                    <TableCell>Code</TableCell>
                    <TableCell>Severity</TableCell>
                    <TableCell>Type</TableCell>
                    <TableCell>District</TableCell>
                    <TableCell>Reported by</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell>Time</TableCell>
                    <TableCell align="right">Action</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {allReports.map(r => (
                    <TableRow key={r.id} sx={{ '&:hover': { bgcolor: 'action.hover' } }}>
                      <TableCell className="mono" sx={{ fontSize: 11 }}>
                        {r.report_code}
                        {r.source_code && (
                          <Typography component="div" sx={{ fontSize: 9, color: 'text.secondary' }}>{r.source_code}</Typography>
                        )}
                      </TableCell>
                      <TableCell><Chip label={r.severity} size="small" sx={{
                        bgcolor: severityColors[r.severity].bg,
                        color: severityColors[r.severity].color,
                        fontWeight: 500, fontSize: 10, height: 20,
                      }} /></TableCell>
                      <TableCell sx={{ fontSize: 12 }}>{r.crime_type_name}</TableCell>
                      <TableCell sx={{ fontSize: 12 }}>{r.district_name}</TableCell>
                      <TableCell sx={{ fontSize: 12 }}>{r.reported_by_name}</TableCell>
                      <TableCell><Chip label={lifecycle(r.status).label} size="small" sx={{
                        bgcolor: lifecycle(r.status).bg, color: lifecycle(r.status).color,
                        fontSize: 9, height: 18, fontWeight: 500,
                      }} /></TableCell>
                      <TableCell sx={{ fontSize: 11, color: 'text.secondary' }}>{timeAgo(r.occurred_at)}</TableCell>
                      <TableCell align="right">
                        <Tooltip title="View details">
                          <IconButton size="small" onClick={() => openView(r)}>
                            <Visibility sx={{ fontSize: 16 }} />
                          </IconButton>
                        </Tooltip>
                      </TableCell>
                    </TableRow>
                  ))}
                  {allReports.length === 0 && (
                    <TableRow><TableCell colSpan={8} align="center" sx={{ py: 4, color: 'text.secondary' }}>No reports yet.</TableCell></TableRow>
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          </Card>

          {/* Rejected civilian reports */}
          <Card sx={{ mt: 2 }}>
            <Box sx={{ p: 2, borderBottom: '1px solid rgba(0,0,0,0.08)' }}>
              <Typography sx={{ fontSize: 14, fontWeight: 500 }}>Rejected civilian reports</Typography>
              <Typography variant="caption" color="text.secondary">
                Civilian submissions reviewed and rejected ({rejectedCivilian.length})
              </Typography>
            </Box>
            {rejectedCivilian.length === 0 ? (
              <Box sx={{ p: 3, textAlign: 'center', color: 'text.secondary' }}>
                <Typography sx={{ fontSize: 13 }}>No rejected reports.</Typography>
              </Box>
            ) : (
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>CODE</TableCell>
                      <TableCell>TYPE</TableCell>
                      <TableCell>SEVERITY</TableCell>
                      <TableCell>DISTRICT</TableCell>
                      <TableCell>DATE</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {rejectedCivilian.map(r => (
                      <TableRow key={r.id} hover>
                        <TableCell className="mono" sx={{ fontSize: 11 }}>{r.submission_code}</TableCell>
                        <TableCell sx={{ fontSize: 12 }}>{r.crime_type}</TableCell>
                        <TableCell>
                          <Chip label={r.severity} size="small"
                            sx={{ bgcolor: '#F1F5F9', color: '#475569', fontWeight: 600, fontSize: 10 }} />
                        </TableCell>
                        <TableCell sx={{ fontSize: 12 }}>{r.district_name || '—'}</TableCell>
                        <TableCell sx={{ fontSize: 11, color: 'text.secondary' }}>
                          {r.created_at ? new Date(r.created_at).toLocaleString('en-GB') : '—'}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </Card>
        </Box>
      )}

      {/* HISTORICAL TAB */}
      {tab === 1 && historical && (
        <Box>
          <Box sx={{ mb: 2, display: 'flex', justifyContent: 'flex-end' }}>
            <FormControl size="small">
              <InputLabel>Period</InputLabel>
              <Select value={period} label="Period" onChange={(e) => setPeriod(e.target.value)}>
                <MenuItem value={7}>Last 7 days</MenuItem>
                <MenuItem value={30}>Last 30 days</MenuItem>
                <MenuItem value={90}>Last 90 days</MenuItem>
              </Select>
            </FormControl>
          </Box>

          <Grid container spacing={2} sx={{ mb: 2 }}>
            <Grid item xs={12} md={4}>
              <Card sx={{ p: 2 }}>
                <Typography sx={{ fontSize: 10, letterSpacing: 1, textTransform: 'uppercase', color: 'text.secondary' }}>Total incidents</Typography>
                <Typography variant="h4" sx={{ fontWeight: 500, mt: 0.5 }}>{historical.summary.total_incidents || 0}</Typography>
                <Typography variant="caption" color="text.secondary">Over last {period} days</Typography>
              </Card>
            </Grid>
            <Grid item xs={12} md={4}>
              <Card sx={{ p: 2 }}>
                <Typography sx={{ fontSize: 10, letterSpacing: 1, textTransform: 'uppercase', color: 'text.secondary' }}>Resolution rate</Typography>
                <Typography variant="h4" sx={{ fontWeight: 500, mt: 0.5, color: 'success.main' }}>
                  {historical.summary.resolution_rate || 0}%
                </Typography>
                <LinearProgress variant="determinate" value={historical.summary.resolution_rate || 0} sx={{ mt: 1, height: 4, borderRadius: 2 }} color="success" />
              </Card>
            </Grid>
            <Grid item xs={12} md={4}>
              <Card sx={{ p: 2 }}>
                <Typography sx={{ fontSize: 10, letterSpacing: 1, textTransform: 'uppercase', color: 'text.secondary' }}>Avg response time</Typography>
                <Typography variant="h4" sx={{ fontWeight: 500, mt: 0.5 }}>
                  {historical.summary.avg_response_minutes ? Math.round(historical.summary.avg_response_minutes) : 0}<span style={{ fontSize: 14, marginLeft: 4 }}>min</span>
                </Typography>
                <Typography variant="caption" color="text.secondary">From report to resolution</Typography>
              </Card>
            </Grid>
          </Grid>

          <Grid container spacing={2}>
            <Grid item xs={12} md={8}>
              <Card sx={{ p: 2 }}>
                <Typography sx={{ fontSize: 13, fontWeight: 500, mb: 2 }}>Daily incident trend</Typography>
                <ResponsiveContainer width="100%" height={240}>
                  <LineChart data={historical.daily_trend}>
                    <XAxis dataKey="date" tickFormatter={(d) => new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })} style={{ fontSize: 10 }} />
                    <YAxis style={{ fontSize: 10 }} />
                    <RechartsTooltip />
                    <Line type="monotone" dataKey="count" stroke="#2563EB" strokeWidth={2} dot={{ fill: '#2563EB', r: 3 }} />
                  </LineChart>
                </ResponsiveContainer>
              </Card>
            </Grid>
            <Grid item xs={12} md={4}>
              <Card sx={{ p: 2 }}>
                <Typography sx={{ fontSize: 13, fontWeight: 500, mb: 2 }}>By crime type</Typography>
                <ResponsiveContainer width="100%" height={240}>
                  <PieChart>
                    <Pie data={historical.by_crime_type} dataKey="count" nameKey="name" cx="50%" cy="50%" outerRadius={70} label={(d) => d.count}>
                      {historical.by_crime_type.map((_, i) => (
                        <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <RechartsTooltip />
                  </PieChart>
                </ResponsiveContainer>
              </Card>
            </Grid>

            <Grid item xs={12}>
              <Card sx={{ p: 2 }}>
                <Typography sx={{ fontSize: 13, fontWeight: 500, mb: 2 }}>Incidents by district</Typography>
                <ResponsiveContainer width="100%" height={240}>
                  <BarChart data={historical.by_district}>
                    <XAxis dataKey="name" style={{ fontSize: 10 }} angle={-30} textAnchor="end" height={60} />
                    <YAxis style={{ fontSize: 10 }} />
                    <RechartsTooltip />
                    <Bar dataKey="count" fill="#2563EB" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </Card>
            </Grid>
          </Grid>
        </Box>
      )}

      {/* PREDICTION TAB */}
      {tab === 2 && prediction && (
        <Box>
          <Grid container spacing={2} sx={{ mb: 2 }}>
            {[
              { label: 'Predicted incidents (72h)', value: prediction.summary.predicted_incidents, color: '#DC2626' },
              { label: 'Avg confidence', value: prediction.summary.avg_confidence + '%', color: '#2563EB' },
              { label: 'Critical zones', value: prediction.summary.critical_zones, color: '#991B1B' },
              { label: 'High-risk zones', value: prediction.summary.high_zones, color: '#D97706' },
            ].map((s, i) => (
              <Grid item xs={6} md={3} key={i}>
                <Card sx={{ p: 2 }}>
                  <Typography sx={{ fontSize: 10, letterSpacing: 1, textTransform: 'uppercase', color: 'text.secondary' }}>{s.label}</Typography>
                  <Typography variant="h4" sx={{ fontWeight: 500, mt: 0.5, color: s.color }}>{s.value}</Typography>
                </Card>
              </Grid>
            ))}
          </Grid>

          {prediction.recommendations.length > 0 && (
            <Card sx={{ mb: 2 }}>
              <Box sx={{ p: 2, borderBottom: '1px solid', borderColor: 'divider' }}>
                <Typography sx={{ fontSize: 14, fontWeight: 500 }}>
                  <Psychology sx={{ fontSize: 16, mr: 0.5, verticalAlign: 'middle' }} />
                  AI recommendations
                </Typography>
              </Box>
              <Box sx={{ p: 2 }}>
                {prediction.recommendations.map((r, i) => (
                  <Alert key={i} severity={r.level === 'critical' ? 'error' : r.level === 'high' ? 'warning' : 'success'} sx={{ mb: 1 }}>
                    {r.message}
                  </Alert>
                ))}
              </Box>
            </Card>
          )}

          <Card>
            <Box sx={{ p: 2, borderBottom: '1px solid', borderColor: 'divider' }}>
              <Typography sx={{ fontSize: 14, fontWeight: 500 }}>District risk forecast</Typography>
              <Typography variant="caption" color="text.secondary">Next {prediction.forecast_hours} hours</Typography>
            </Box>
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow sx={{ '& th': { fontSize: 10, letterSpacing: 1, textTransform: 'uppercase', color: 'text.secondary' } }}>
                    <TableCell>District</TableCell>
                    <TableCell>Risk score</TableCell>
                    <TableCell>Level</TableCell>
                    <TableCell>Predicted type</TableCell>
                    <TableCell>Peak hours</TableCell>
                    <TableCell>Confidence</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {prediction.predictions.map(p => (
                    <TableRow key={p.id} sx={{ '&:hover': { bgcolor: 'action.hover' } }}>
                      <TableCell sx={{ fontSize: 12, fontWeight: 500 }}>{p.district_name}</TableCell>
                      <TableCell><Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <LinearProgress
                          variant="determinate" value={p.risk_score * 10}
                          sx={{
                            width: 80, height: 5, borderRadius: 2,
                            '& .MuiLinearProgress-bar': { bgcolor: p.risk_level === 'CRITICAL' ? '#DC2626' : p.risk_level === 'HIGH' ? '#D97706' : p.risk_level === 'MEDIUM' ? '#2563EB' : '#16A34A' }
                          }}
                        />
                        <Typography className="mono" sx={{ fontSize: 11 }}>{p.risk_score}</Typography>
                      </Box></TableCell>
                      <TableCell><Chip label={p.risk_level} size="small" sx={{
                        bgcolor: p.risk_level === 'CRITICAL' ? '#FEF2F2' : p.risk_level === 'HIGH' ? '#FFF7ED' : p.risk_level === 'MEDIUM' ? '#EFF6FF' : '#F0FDF4',
                        color: p.risk_level === 'CRITICAL' ? '#991B1B' : p.risk_level === 'HIGH' ? '#9A3412' : p.risk_level === 'MEDIUM' ? '#1E40AF' : '#166534',
                        fontWeight: 500, fontSize: 10, height: 20,
                      }} /></TableCell>
                      <TableCell sx={{ fontSize: 12 }}>{p.predicted_crime_type_name || '—'}</TableCell>
                      <TableCell sx={{ fontSize: 11 }} className="mono">{p.peak_hour_start}:00 – {p.peak_hour_end}:00</TableCell>
                      <TableCell sx={{ fontSize: 11 }} className="mono">{p.confidence}%</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </Card>
        </Box>
      )}

      {/* ===== STATUS UPDATE DIALOG ===== */}
      <Dialog open={statusDialog.open} onClose={closeStatusDialog} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ pb: 1 }}>
          <Typography variant="h6" sx={{ fontWeight: 500 }}>
            {isAdmin && statusDialog.report?.status === 'pending_review'
              ? 'Verify Resolution'
              : 'Update Report Status'}
          </Typography>
          {statusDialog.report && (
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
              <span className="mono">{statusDialog.report.report_code}</span> · {statusDialog.report.crime_type_name} · {statusDialog.report.district_name}
            </Typography>
          )}
        </DialogTitle>
        <DialogContent sx={{ pt: 2 }}>
          {/* Verification banner for admins reviewing pending reports */}
          {isAdmin && statusDialog.report?.status === 'pending_review' && (
            <Alert severity="warning" icon={<Schedule />} sx={{ mb: 2 }}>
              <Typography sx={{ fontSize: 13, fontWeight: 500 }}>
                Awaiting your verification
              </Typography>
              <Typography variant="caption">
                An officer has marked this as resolved. Verify the work and approve, or reject to send it back.
              </Typography>
            </Alert>
          )}

          {/* Officer info banner */}
          {!isAdmin && (
            <Alert severity="info" sx={{ mb: 2, fontSize: 12 }}>
              When you mark a report as resolved, it goes to administrators for verification before final approval.
            </Alert>
          )}

          <Typography sx={{ fontSize: 11, letterSpacing: 1, textTransform: 'uppercase', color: 'text.secondary', mb: 1, mt: 1 }}>
            {isAdmin && statusDialog.report?.status === 'pending_review' ? 'Decision' : 'New status'}
          </Typography>
          <ToggleButtonGroup
            exclusive size="small" fullWidth value={newStatus}
            onChange={(e, val) => val && setNewStatus(val)}
            sx={{ mb: 2, '& .MuiToggleButton-root': { flex: 1, py: 1, fontSize: 12 } }}
          >
            {/* Admin verifying pending_review: Approve vs Reject */}
            {isAdmin && statusDialog.report?.status === 'pending_review' ? (
              <>
                <ToggleButton value="in_progress" sx={{
                  '&.Mui-selected': { bgcolor: '#FEF2F2', color: '#991B1B' }
                }}>
                  <Edit sx={{ fontSize: 14, mr: 0.5 }} />
                  Reject — needs more work
                </ToggleButton>
                <ToggleButton value="resolved" sx={{
                  '&.Mui-selected': { bgcolor: '#F0FDF4', color: '#166534' }
                }}>
                  <CheckCircle sx={{ fontSize: 14, mr: 0.5 }} />
                  Approve & Resolve
                </ToggleButton>
              </>
            ) : (
              <>
                <ToggleButton value="open" sx={{
                  '&.Mui-selected': { bgcolor: '#FEF2F2', color: '#991B1B' }
                }}>
                  <RadioButtonChecked sx={{ fontSize: 14, mr: 0.5 }} />
                  Open
                </ToggleButton>
                <ToggleButton value="in_progress" sx={{
                  '&.Mui-selected': { bgcolor: '#EFF6FF', color: '#1E40AF' }
                }}>
                  <PlayArrow sx={{ fontSize: 14, mr: 0.5 }} />
                  In progress
                </ToggleButton>
                <ToggleButton value="resolved" sx={{
                  '&.Mui-selected': { bgcolor: '#F0FDF4', color: '#166534' }
                }}>
                  <CheckCircle sx={{ fontSize: 14, mr: 0.5 }} />
                  {isAdmin ? 'Resolved' : 'Mark resolved'}
                </ToggleButton>
              </>
            )}
          </ToggleButtonGroup>

          <Typography sx={{ fontSize: 11, letterSpacing: 1, textTransform: 'uppercase', color: 'text.secondary', mb: 0.5 }}>
            {isAdmin && statusDialog.report?.status === 'pending_review' ? 'Verification notes (optional)' : 'Resolution notes (optional)'}
          </Typography>
          <TextField
            fullWidth multiline rows={3}
            value={resolutionNotes}
            onChange={(e) => setResolutionNotes(e.target.value)}
            placeholder={
              isAdmin && statusDialog.report?.status === 'pending_review' && newStatus === 'in_progress'
                ? 'Why is more work needed? (e.g. Need more evidence, witness statement missing)'
                : newStatus === 'resolved'
                ? 'How was the incident resolved? (e.g. Suspects arrested, case closed)'
                : 'Add any notes about this update...'
            }
            inputProps={{ maxLength: 500 }}
            helperText={`${resolutionNotes.length} / 500 characters`}
          />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={closeStatusDialog} disabled={updatingStatus}>Cancel</Button>
          <Button
            variant="contained"
            color={isAdmin && statusDialog.report?.status === 'pending_review' && newStatus === 'in_progress' ? 'error' : 'primary'}
            onClick={handleStatusUpdate}
            disabled={updatingStatus}
            startIcon={updatingStatus ? <CircularProgress size={14} color="inherit" /> : <CheckCircle />}
          >
            {updatingStatus ? 'Updating...' :
              isAdmin && statusDialog.report?.status === 'pending_review'
                ? (newStatus === 'resolved' ? 'Approve' : 'Reject')
                : 'Update status'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* VIEW DETAILS DIALOG */}
      <Dialog open={viewDialog.open} onClose={() => setViewDialog({ open: false, report: null })} maxWidth="sm" fullWidth>
        {viewDialog.report && (
          <>
            <DialogTitle sx={{ pb: 1 }}>
              <Typography variant="h6" sx={{ fontWeight: 600 }} className="mono">{viewDialog.report.report_code}</Typography>
              {viewDialog.report.source_code && (
                <Typography variant="caption" color="text.secondary">{viewDialog.report.source_code}</Typography>
              )}
              <Box sx={{ display: 'flex', gap: 1, mt: 1, flexWrap: 'wrap' }}>
                <Chip label={viewDialog.report.severity} size="small" sx={{
                  bgcolor: (severityColors[viewDialog.report.severity] || {}).bg,
                  color: (severityColors[viewDialog.report.severity] || {}).color,
                  fontWeight: 600, fontSize: 11,
                }} />
                <Chip label={lifecycle(viewDialog.report.status).label} size="small" sx={{
                  bgcolor: lifecycle(viewDialog.report.status).bg,
                  color: lifecycle(viewDialog.report.status).color,
                  fontWeight: 500, fontSize: 11,
                }} />
                {viewDialog.report.source && (
                  <Chip label={viewDialog.report.source === 'civilian' ? 'Civilian' : 'Officer'}
                    size="small" variant="outlined" sx={{ fontSize: 11 }} />
                )}
              </Box>
            </DialogTitle>
            <DialogContent dividers>
              <Grid container spacing={2}>
                {[
                  ['Crime type', viewDialog.report.crime_type_name],
                  ['District', viewDialog.report.district_name],
                  ['Sector', viewDialog.report.sector],
                  ['Reported by', viewDialog.report.reported_by_name],
                  ['Occurred at', viewDialog.report.occurred_at ? new Date(viewDialog.report.occurred_at).toLocaleString('en-GB') : '—'],
                  ['Coordinates', (viewDialog.report.latitude && viewDialog.report.longitude)
                    ? `${Number(viewDialog.report.latitude).toFixed(5)}, ${Number(viewDialog.report.longitude).toFixed(5)}` : '—'],
                ].map(([label, value]) => (
                  <Grid item xs={6} key={label}>
                    <Typography sx={{ fontSize: 10, letterSpacing: 0.5, textTransform: 'uppercase', color: 'text.secondary' }}>{label}</Typography>
                    <Typography sx={{ fontSize: 13, fontWeight: 500 }}>{value || '—'}</Typography>
                  </Grid>
                ))}
              </Grid>

              <Typography sx={{ fontSize: 10, letterSpacing: 0.5, textTransform: 'uppercase', color: 'text.secondary', mt: 2, mb: 0.5 }}>Description</Typography>
              <Typography sx={{ fontSize: 13, whiteSpace: 'pre-wrap', lineHeight: 1.6 }}>{viewDialog.report.description || '—'}</Typography>

              {(evidenceList.length > 0 || viewDialog.report.photo_path) && (
                <Box sx={{ mt: 2 }}>
                  <Typography sx={{ fontSize: 10, letterSpacing: 0.5, textTransform: 'uppercase', color: 'text.secondary', mb: 0.5 }}>
                    <PhotoCamera sx={{ fontSize: 13, verticalAlign: 'middle', mr: 0.5 }} />
                    Evidence ({evidenceList.length || 1})
                  </Typography>
                  {evidenceList.length === 0 && viewDialog.report.photo_path && (
                    <img src={`${UPLOAD_BASE}${viewDialog.report.photo_path}`} alt="evidence"
                      style={{ width: '100%', maxHeight: 320, objectFit: 'contain', borderRadius: 8, border: '1px solid rgba(0,0,0,0.1)' }} />
                  )}
                  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                    {evidenceList.map(ev => (
                      <Box key={ev.id}>
                        {ev.file_type === 'image' && (
                          <img src={`${UPLOAD_BASE}${ev.file_path}`} alt={ev.original_name || 'evidence'}
                            style={{ width: '100%', maxHeight: 320, objectFit: 'contain', borderRadius: 8, border: '1px solid rgba(0,0,0,0.1)' }} />
                        )}
                        {ev.file_type === 'video' && (
                          <video src={`${UPLOAD_BASE}${ev.file_path}`} controls
                            style={{ width: '100%', maxHeight: 320, borderRadius: 8, border: '1px solid rgba(0,0,0,0.1)' }} />
                        )}
                        {ev.file_type === 'audio' && (
                          <audio src={`${UPLOAD_BASE}${ev.file_path}`} controls style={{ width: '100%' }} />
                        )}
                        {ev.file_type === 'document' && (
                          <Button size="small" variant="outlined" component="a" target="_blank"
                            href={`${UPLOAD_BASE}${ev.file_path}`}>
                            📄 {ev.original_name || 'Open document'}
                          </Button>
                        )}
                        {ev.original_name && ev.file_type !== 'document' && (
                          <Typography sx={{ fontSize: 10, color: 'text.secondary', mt: 0.3 }}>{ev.original_name}</Typography>
                        )}
                      </Box>
                    ))}
                  </Box>
                </Box>
              )}

              {/* Lifecycle timeline */}
              <Typography sx={{ fontSize: 10, letterSpacing: 0.5, textTransform: 'uppercase', color: 'text.secondary', mt: 2, mb: 1 }}>
                Case lifecycle
              </Typography>
              {historyLoading ? (
                <Box sx={{ display: 'flex', justifyContent: 'center', py: 2 }}><CircularProgress size={20} /></Box>
              ) : (() => {
                const events = [
                  { action_type: 'report_filed', actor_full_name: viewDialog.report.reported_by_name,
                    actor_role: 'officer', created_at: viewDialog.report.occurred_at, comment: null },
                  ...caseHistory,
                ];
                return (
                  <Box sx={{ position: 'relative', pl: 2 }}>
                    {events.map((h, i) => (
                      <Box key={i} sx={{ position: 'relative', pb: i === events.length - 1 ? 0 : 2 }}>
                        {i !== events.length - 1 && (
                          <Box sx={{ position: 'absolute', left: -11, top: 14, bottom: 0, width: '2px', bgcolor: 'divider' }} />
                        )}
                        <Box sx={{ position: 'absolute', left: -15, top: 3, width: 10, height: 10, borderRadius: '50%',
                          bgcolor: actionColor(h.action_type), border: '2px solid', borderColor: 'background.paper' }} />
                        <Typography sx={{ fontSize: 13, fontWeight: 600, color: actionColor(h.action_type) }}>
                          {actionLabel(h.action_type)}
                          {h.from_status && h.to_status && (
                            <Typography component="span" sx={{ fontSize: 11, fontWeight: 400, color: 'text.secondary', ml: 1 }}>
                              ({h.from_status} → {h.to_status})
                            </Typography>
                          )}
                        </Typography>
                        <Typography sx={{ fontSize: 11, color: 'text.secondary' }}>
                          {h.actor_full_name || 'System'}{h.actor_role ? ` · ${h.actor_role}` : ''}
                          {h.created_at ? ` · ${new Date(h.created_at).toLocaleString('en-GB')}` : ''}
                        </Typography>
                        {h.comment && (
                          <Typography sx={{ fontSize: 12, mt: 0.3, fontStyle: 'italic', color: 'text.secondary' }}>
                            "{h.comment}"
                          </Typography>
                        )}
                      </Box>
                    ))}
                  </Box>
                );
              })()}
            </DialogContent>
            <DialogActions sx={{ px: 3, pb: 2 }}>
              {(viewDialog.report.latitude && viewDialog.report.longitude) && (
                <Button size="small" startIcon={<Place />}
                  onClick={() => window.open(`https://www.openstreetmap.org/?mlat=${viewDialog.report.latitude}&mlon=${viewDialog.report.longitude}#map=17/${viewDialog.report.latitude}/${viewDialog.report.longitude}`, '_blank')}>
                  Open in map
                </Button>
              )}
              <Box sx={{ flex: 1 }} />
              <Button onClick={() => setViewDialog({ open: false, report: null })}>Close</Button>
            </DialogActions>
          </>
        )}
      </Dialog>
    </Box>
  );
};

export default ReportsPage;
