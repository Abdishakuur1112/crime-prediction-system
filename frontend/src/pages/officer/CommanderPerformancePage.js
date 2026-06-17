import React, { useState, useEffect, useMemo } from 'react';
import { commanderAPI, analyticsAPI } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import {
  Box, Card, Typography, Grid, Chip, IconButton, Tooltip, CircularProgress,
  Alert, Table, TableHead, TableBody, TableRow, TableCell, TableContainer,
  Collapse, TextField, MenuItem, LinearProgress, Button,
} from '@mui/material';
import {
  Refresh, ExpandMore, ExpandLess, CheckCircle, Warning, AccessTime,
  Groups, TaskAlt, Speed, ReportProblem, PictureAsPdf, Download,
} from '@mui/icons-material';

const severityColors = {
  P1: { bg: '#FEF2F2', color: '#991B1B' },
  P2: { bg: '#FFF7ED', color: '#9A3412' },
  P3: { bg: '#EFF6FF', color: '#1E40AF' },
  P4: { bg: '#F0FDF4', color: '#166534' },
};

const statusLabels = {
  completed: 'Resolved', in_progress: 'Investigating', acknowledged: 'Investigating',
  dispatched: 'Pending', timed_out: 'Timed out', reassigned: 'Reassigned',
};

const fmtMin = (m) => {
  if (m == null) return '—';
  const mins = Math.round(m);
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60), r = mins % 60;
  return r ? `${h}h ${r}m` : `${h}h`;
};

const fmtTime = (ts) => {
  if (!ts) return '—';
  const d = new Date(ts);
  return d.toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
};

const CommanderPerformancePage = () => {
  const { isAdmin } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [commanders, setCommanders] = useState([]);
  const [expanded, setExpanded] = useState(null);
  const [districtFilter, setDistrictFilter] = useState('all');
  const [downloading, setDownloading] = useState(false);

  const fetchData = async () => {
    setLoading(true);
    try {
      const res = await commanderAPI.teamPerformance();
      setCommanders(res.data.commanders || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load commander performance.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, []);

  // Unique districts as {id, name}
  const districts = useMemo(() => {
    const seen = new Map();
    commanders.forEach(c => { if (c.district_id && !seen.has(c.district_id)) seen.set(c.district_id, c.district_name); });
    return [...seen.entries()].map(([id, name]) => ({ id, name })).sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  }, [commanders]);

  const rows = useMemo(
    () => districtFilter === 'all' ? commanders : commanders.filter(c => String(c.district_id) === String(districtFilter)),
    [commanders, districtFilter]
  );

  const downloadPdf = async (commanderId = null) => {
    setDownloading(true);
    try {
      const params = {};
      if (isAdmin && districtFilter !== 'all') params.district = districtFilter;
      if (commanderId) params.commander = commanderId;
      const res = await analyticsAPI.exportCommanderPerformancePDF(params);
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `SPF-Commander-Performance-${new Date().toISOString().slice(0, 10)}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setError('Failed to generate PDF. Please try again.');
    } finally {
      setDownloading(false);
    }
  };

  const totals = useMemo(() => {
    const resolved = rows.reduce((s, c) => s + c.resolved, 0);
    const overdue = rows.reduce((s, c) => s + c.overdue, 0);
    const resVals = rows.map(c => c.avg_resolution_min).filter(v => v != null);
    const avgRes = resVals.length ? Math.round((resVals.reduce((s, v) => s + v, 0) / resVals.length) * 10) / 10 : null;
    return { commanders: rows.length, resolved, overdue, avgRes };
  }, [rows]);

  if (loading) {
    return <Box sx={{ display: 'flex', justifyContent: 'center', mt: 8 }}><CircularProgress /></Box>;
  }

  const statCards = [
    { label: 'Commanders', value: totals.commanders, icon: <Groups sx={{ fontSize: 18 }} />, color: '#1E3A5F' },
    { label: 'Cases resolved', value: totals.resolved, icon: <TaskAlt sx={{ fontSize: 18 }} />, color: '#16A34A' },
    { label: 'Avg resolution', value: fmtMin(totals.avgRes), icon: <Speed sx={{ fontSize: 18 }} />, color: '#2563EB' },
    { label: 'Overdue', value: totals.overdue, icon: <ReportProblem sx={{ fontSize: 18 }} />, color: '#DC2626' },
  ];

  return (
    <Box sx={{ p: { xs: 2, md: 3 }, maxWidth: 1400, mx: 'auto' }}>
      {/* Header */}
      <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', mb: 3 }}>
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 700, color: 'text.primary', display: 'flex', alignItems: 'center', gap: 1 }}>
            <Speed sx={{ color: '#1E3A5F' }} /> Commander Performance
          </Typography>
          <Typography variant="caption" sx={{ letterSpacing: 1, textTransform: 'uppercase', color: 'text.secondary' }}>
            Workload · response time · resolution · delays
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <Button
            variant="contained" size="small" startIcon={<PictureAsPdf />}
            onClick={() => downloadPdf(null)} disabled={downloading || rows.length === 0}
            sx={{ bgcolor: '#1E3A5F', textTransform: 'none', '&:hover': { bgcolor: '#15293f' } }}
          >
            {downloading ? 'Generating…' : 'Download PDF'}
          </Button>
          <Tooltip title="Refresh">
            <IconButton onClick={fetchData}><Refresh /></IconButton>
          </Tooltip>
        </Box>
      </Box>

      {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>{error}</Alert>}

      {/* Summary cards */}
      <Grid container spacing={2} sx={{ mb: 3 }}>
        {statCards.map(s => (
          <Grid item xs={6} md={3} key={s.label}>
            <Card sx={{ p: 2.5, borderRadius: 2 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <Typography variant="caption" sx={{ textTransform: 'uppercase', letterSpacing: 0.5, color: 'text.secondary' }}>
                  {s.label}
                </Typography>
                <Box sx={{ color: s.color }}>{s.icon}</Box>
              </Box>
              <Typography variant="h4" sx={{ fontWeight: 700, mt: 1, color: s.color }}>{s.value}</Typography>
            </Card>
          </Grid>
        ))}
      </Grid>

      {/* District filter (admin only) */}
      {isAdmin && (
        <Box sx={{ mb: 2, maxWidth: 260 }}>
          <TextField
            select fullWidth size="small" label="District"
            value={districtFilter} onChange={(e) => setDistrictFilter(e.target.value)}
          >
            <MenuItem value="all">All districts</MenuItem>
            {districts.map(d => <MenuItem key={d.id} value={String(d.id)}>{d.name}</MenuItem>)}
          </TextField>
        </Box>
      )}

      {/* Performance table */}
      <Card sx={{ borderRadius: 2, overflow: 'hidden' }}>
        <TableContainer>
          <Table size="small" sx={{ minWidth: 650 }}>
            <TableHead>
              <TableRow sx={{ '& th': { fontSize: 10, letterSpacing: 0.5, textTransform: 'uppercase', color: 'text.secondary', fontWeight: 600, bgcolor: '#F8FAFC' } }}>
                <TableCell />
                <TableCell>Commander</TableCell>
                <TableCell>Rank</TableCell>
                <TableCell>District</TableCell>
                <TableCell align="center">Assigned</TableCell>
                <TableCell align="center">Resolved</TableCell>
                <TableCell align="center">Active</TableCell>
                <TableCell align="center">Avg response</TableCell>
                <TableCell align="center">Avg resolution</TableCell>
                <TableCell align="center">Overdue</TableCell>
                <TableCell align="center">On-time</TableCell>
                <TableCell align="center">Civilian rating</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map(c => {
                const open = expanded === c.id;
                return (
                  <React.Fragment key={c.id}>
                    <TableRow hover sx={{ '& td': { borderBottom: open ? 'none' : undefined } }}>
                      <TableCell sx={{ width: 72, whiteSpace: 'nowrap' }}>
                        <IconButton size="small" onClick={() => setExpanded(open ? null : c.id)}
                          disabled={!c.cases || c.cases.length === 0}>
                          {open ? <ExpandLess fontSize="small" /> : <ExpandMore fontSize="small" />}
                        </IconButton>
                        <Tooltip title={`Download ${c.full_name}'s report`}>
                          <span>
                            <IconButton size="small" onClick={() => downloadPdf(c.id)} disabled={downloading}>
                              <Download fontSize="small" />
                            </IconButton>
                          </span>
                        </Tooltip>
                      </TableCell>
                      <TableCell>
                        <Typography sx={{ fontSize: 13, fontWeight: 600 }}>{c.full_name}</Typography>
                        <Typography className="mono" sx={{ fontSize: 10, color: 'text.secondary' }}>{c.service_id}</Typography>
                      </TableCell>
                      <TableCell sx={{ fontSize: 12 }}>{c.rank || '—'}</TableCell>
                      <TableCell sx={{ fontSize: 12 }}>{c.district_name || '—'}</TableCell>
                      <TableCell align="center" sx={{ fontSize: 13, fontWeight: 600 }}>{c.assigned}</TableCell>
                      <TableCell align="center" sx={{ fontSize: 13, color: '#16A34A', fontWeight: 600 }}>{c.resolved}</TableCell>
                      <TableCell align="center" sx={{ fontSize: 13 }}>{c.active}</TableCell>
                      <TableCell align="center" sx={{ fontSize: 12 }}>{fmtMin(c.avg_response_min)}</TableCell>
                      <TableCell align="center" sx={{ fontSize: 12 }}>{fmtMin(c.avg_resolution_min)}</TableCell>
                      <TableCell align="center">
                        {c.overdue > 0
                          ? <Chip label={c.overdue} size="small" sx={{ bgcolor: '#FEF2F2', color: '#991B1B', fontWeight: 600, fontSize: 11, height: 20 }} />
                          : <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>0</Typography>}
                      </TableCell>
                      <TableCell align="center" sx={{ minWidth: 90 }}>
                        {c.on_time_rate == null ? (
                          <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>—</Typography>
                        ) : (
                          <Box>
                            <Typography sx={{ fontSize: 11, fontWeight: 600 }}>{c.on_time_rate}%</Typography>
                            <LinearProgress variant="determinate" value={c.on_time_rate} sx={{
                              height: 5, borderRadius: 3, mt: 0.3,
                              '& .MuiLinearProgress-bar': { bgcolor: c.on_time_rate >= 80 ? '#16A34A' : c.on_time_rate >= 50 ? '#D97706' : '#DC2626' },
                            }} />
                          </Box>
                        )}
                      </TableCell>
                      <TableCell align="center">
                        {c.avg_rating != null ? (
                          <span style={{ whiteSpace: 'nowrap' }}>
                            ⭐ {Number(c.avg_rating).toFixed(1)}
                            <span style={{ fontSize: 10, color: '#64748B' }}> ({c.rating_count})</span>
                          </span>
                        ) : (
                          <span style={{ color: '#94A3B8' }}>—</span>
                        )}
                      </TableCell>
                    </TableRow>

                    {/* Per-case detail */}
                    <TableRow>
                      <TableCell colSpan={12} sx={{ p: 0, borderBottom: open ? undefined : 'none' }}>
                        <Collapse in={open} timeout="auto" unmountOnExit>
                          <Box sx={{ p: 2, bgcolor: '#F8FAFC' }}>
                            <Typography sx={{ fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.5, color: 'text.secondary', mb: 1 }}>
                              Cases handled by {c.full_name}
                            </Typography>
                            <Table size="small" sx={{ minWidth: 650 }}>
                              <TableHead>
                                <TableRow sx={{ '& th': { fontSize: 10, color: 'text.secondary', fontWeight: 600 } }}>
                                  <TableCell>Code</TableCell>
                                  <TableCell>Severity</TableCell>
                                  <TableCell>Dispatched</TableCell>
                                  <TableCell align="center">Response</TableCell>
                                  <TableCell align="center">Resolution</TableCell>
                                  <TableCell>Status</TableCell>
                                  <TableCell align="center">Timing</TableCell>
                                </TableRow>
                              </TableHead>
                              <TableBody>
                                {(c.cases || []).map((cs, i) => (
                                  <TableRow key={i}>
                                    <TableCell className="mono" sx={{ fontSize: 11 }}>{cs.report_code || '—'}</TableCell>
                                    <TableCell>
                                      <Chip label={cs.severity} size="small" sx={{
                                        bgcolor: severityColors[cs.severity]?.bg, color: severityColors[cs.severity]?.color,
                                        fontWeight: 600, fontSize: 10, height: 18,
                                      }} />
                                    </TableCell>
                                    <TableCell sx={{ fontSize: 11 }}>{fmtTime(cs.dispatched_at)}</TableCell>
                                    <TableCell align="center" sx={{ fontSize: 11 }}>{fmtMin(cs.response_min)}</TableCell>
                                    <TableCell align="center" sx={{ fontSize: 11 }}>{fmtMin(cs.resolution_min)}</TableCell>
                                    <TableCell sx={{ fontSize: 11 }}>{statusLabels[cs.status] || cs.status}</TableCell>
                                    <TableCell align="center">
                                      {cs.on_time == null ? (
                                        <Typography sx={{ fontSize: 11, color: 'text.secondary' }}>—</Typography>
                                      ) : cs.on_time ? (
                                        <Chip icon={<CheckCircle sx={{ fontSize: 12 }} />} label="On time" size="small"
                                          sx={{ bgcolor: '#F0FDF4', color: '#166534', fontSize: 10, height: 18 }} />
                                      ) : (
                                        <Chip icon={<Warning sx={{ fontSize: 12 }} />} label="Late" size="small"
                                          sx={{ bgcolor: '#FEF2F2', color: '#991B1B', fontSize: 10, height: 18 }} />
                                      )}
                                    </TableCell>
                                  </TableRow>
                                ))}
                                {(!c.cases || c.cases.length === 0) && (
                                  <TableRow><TableCell colSpan={7} align="center" sx={{ py: 2, color: 'text.secondary', fontSize: 12 }}>No cases yet.</TableCell></TableRow>
                                )}
                              </TableBody>
                            </Table>
                          </Box>
                        </Collapse>
                      </TableCell>
                    </TableRow>
                  </React.Fragment>
                );
              })}
              {rows.length === 0 && (
                <TableRow><TableCell colSpan={12} align="center" sx={{ py: 5, color: 'text.secondary' }}>
                  <AccessTime sx={{ fontSize: 32, opacity: 0.3, display: 'block', mx: 'auto', mb: 1 }} />
                  No commanders found.
                </TableCell></TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Card>
    </Box>
  );
};

export default CommanderPerformancePage;
