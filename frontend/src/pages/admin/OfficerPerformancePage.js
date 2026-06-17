// ============================================================
// OfficerPerformancePage.js (v76) — /admin/officer-performance
// Admin only. Per-officer summary + expandable per-case audit
// trail (action + duration between steps) + PDF export.
// ============================================================

import React, { useState, useEffect, useMemo } from 'react';
import { commanderAPI } from '../../services/api';
import {
  Box, Card, Typography, Grid, Chip, IconButton, Tooltip, CircularProgress,
  Alert, Table, TableHead, TableBody, TableRow, TableCell, TableContainer,
  Collapse, TextField, MenuItem, Button, Divider, Stack,
} from '@mui/material';
import {
  Refresh, ExpandMore, ExpandLess, CheckCircle, AccessTime,
  Groups, TaskAlt, Speed, PictureAsPdf, SwapHoriz,
} from '@mui/icons-material';

const sevColor = {
  P1: { bg: '#FEF2F2', color: '#991B1B' }, CRITICAL: { bg: '#FEF2F2', color: '#991B1B' },
  P2: { bg: '#FFF7ED', color: '#9A3412' }, HIGH: { bg: '#FFF7ED', color: '#9A3412' },
  P3: { bg: '#EFF6FF', color: '#1E40AF' }, MEDIUM: { bg: '#EFF6FF', color: '#1E40AF' },
  P4: { bg: '#F0FDF4', color: '#166534' }, LOW: { bg: '#F0FDF4', color: '#166534' },
};

const statusChip = (s) => {
  const x = (s || '').toLowerCase();
  if (x === 'resolved') return { label: 'Resolved', bg: '#DCFCE7', color: '#166534' };
  if (x === 'closed') return { label: 'Transferred', bg: '#EDE9FE', color: '#5B21B6' };
  if (x === 'in_progress') return { label: 'Investigating', bg: '#DBEAFE', color: '#1E40AF' };
  if (x === 'dispatched') return { label: 'Dispatched', bg: '#E0F2FE', color: '#075985' };
  if (x === 'pending_review') return { label: 'Review', bg: '#FEF9C3', color: '#854D0E' };
  return { label: s || 'Open', bg: '#F1F5F9', color: '#475569' };
};

const actionLabel = {
  report_submitted: 'Report Submitted',
  investigation_started: 'Investigation Started',
  evidence_added: 'Evidence Added',
  evidence_removed: 'Evidence Removed',
  more_evidence_requested: 'More Evidence Requested',
  referred_back: 'Referred Back',
  civilian_low_rating: 'Civilian Low Rating',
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
  return new Date(ts).toLocaleString('en-GB', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
};

const OfficerPerformancePage = () => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [officers, setOfficers] = useState([]);
  const [expanded, setExpanded] = useState(null);
  const [expandedCase, setExpandedCase] = useState(null);
  const [districtFilter, setDistrictFilter] = useState('all');
  const [downloading, setDownloading] = useState(false);

  const fetchData = async () => {
    setLoading(true);
    try {
      const params = {};
      if (districtFilter !== 'all') params.district_id = districtFilter;
      const res = await commanderAPI.officerPerformance(params);
      setOfficers(res.data.officers || []);
      setError('');
    } catch (err) {
      setError('Failed to load officer performance.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(); /* eslint-disable-next-line */ }, [districtFilter]);

  const districts = useMemo(() => {
    const seen = new Map();
    officers.forEach(o => { if (o.district_id) seen.set(o.district_id, o.district_name); });
    return Array.from(seen, ([id, name]) => ({ id, name }));
  }, [officers]);

  const totals = useMemo(() => {
    const handled = officers.reduce((s, o) => s + o.total_handled, 0);
    const resolved = officers.reduce((s, o) => s + o.resolved, 0);
    const hv = officers.map(o => o.avg_handling_min).filter(v => v != null);
    const avgHandling = hv.length ? Math.round(hv.reduce((a, b) => a + b, 0) / hv.length) : null;
    return {
      officers: officers.length,
      handled,
      resolved,
      avgHandling,
      resolutionRate: handled ? Math.round((resolved / handled) * 100) : null,
    };
  }, [officers]);

  const downloadPdf = async (officerId = null) => {
    setDownloading(true);
    try {
      const params = {};
      if (districtFilter !== 'all') params.district = districtFilter;
      const res = officerId
        ? await commanderAPI.officerPerformancePdfOne(officerId, params)
        : await commanderAPI.officerPerformancePdf(params);
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `SPF-Officer-Performance-${new Date().toISOString().slice(0, 10)}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch {
      setError('Failed to generate PDF.');
    } finally {
      setDownloading(false);
    }
  };

  const StatCard = ({ icon, label, value, color, sub }) => (
    <Card sx={{ p: 2, height: '100%' }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
        <Box sx={{ width: 32, height: 32, borderRadius: 1, bgcolor: `${color}15`, display: 'flex', alignItems: 'center', justifyContent: 'center', color }}>
          {icon}
        </Box>
        <Typography sx={{ fontSize: 10, letterSpacing: 0.5, textTransform: 'uppercase', color: 'text.secondary' }}>{label}</Typography>
      </Box>
      <Typography sx={{ fontSize: 28, fontWeight: 700, color, lineHeight: 1.1 }}>{value}</Typography>
      {sub && <Typography sx={{ fontSize: 11, color: 'text.secondary', mt: 0.3 }}>{sub}</Typography>}
    </Card>
  );

  return (
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 2, flexWrap: 'wrap', gap: 1 }}>
        <Box>
          <Typography variant="h5" sx={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: 1 }}>
            <Speed color="primary" /> Officer Performance
          </Typography>
          <Typography sx={{ fontSize: 12, color: 'text.secondary', textTransform: 'uppercase', letterSpacing: 0.5 }}>
            Shaqada la qabtay · waqtiga · audit trail
          </Typography>
        </Box>
        <Stack direction="row" spacing={1}>
          <TextField
            select size="small" label="District" value={districtFilter}
            onChange={(e) => setDistrictFilter(e.target.value)} sx={{ minWidth: 160 }}
          >
            <MenuItem value="all">All districts</MenuItem>
            {districts.map(d => <MenuItem key={d.id} value={d.id}>{d.name}</MenuItem>)}
          </TextField>
          <Button variant="outlined" startIcon={<PictureAsPdf />} disabled={downloading || officers.length === 0} onClick={() => downloadPdf()}>
            {downloading ? 'PDF…' : 'PDF'}
          </Button>
          <IconButton onClick={fetchData} title="Refresh"><Refresh /></IconButton>
        </Stack>
      </Box>

      {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>{error}</Alert>}

      {/* Summary */}
      <Grid container spacing={2} sx={{ mb: 3 }}>
        <Grid item xs={6} md={3}><StatCard icon={<Groups />} label="Officers" value={totals.officers} color="#1E3A8A" /></Grid>
        <Grid item xs={6} md={3}><StatCard icon={<TaskAlt />} label="Cases handled" value={totals.handled} color="#0EA5E9" /></Grid>
        <Grid item xs={6} md={3}><StatCard icon={<CheckCircle />} label="Resolved" value={totals.resolved} color="#16A34A" sub={`${totals.resolutionRate ?? '—'}% rate`} /></Grid>
        <Grid item xs={6} md={3}><StatCard icon={<AccessTime />} label="Avg handling" value={fmtMin(totals.avgHandling)} color="#C9A961" /></Grid>
      </Grid>

      {loading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}><CircularProgress /></Box>
      ) : (
        <Card>
          <TableContainer>
            <Table size="small" sx={{ minWidth: 650 }}>
              <TableHead>
                <TableRow sx={{ '& th': { fontSize: 10, letterSpacing: 1, textTransform: 'uppercase', color: 'text.secondary' } }}>
                  <TableCell />
                  <TableCell>Officer</TableCell>
                  <TableCell>District</TableCell>
                  <TableCell align="center">Handled</TableCell>
                  <TableCell align="center">Resolved</TableCell>
                  <TableCell align="center">Transferred</TableCell>
                  <TableCell align="center">Resolution</TableCell>
                  <TableCell align="center">Avg handling</TableCell>
                  <TableCell align="center">PDF</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {officers.map(o => (
                  <React.Fragment key={o.id}>
                    <TableRow hover sx={{ '& td': { borderBottom: expanded === o.id ? 'none' : undefined } }}>
                      <TableCell>
                        <IconButton size="small" onClick={() => { setExpanded(expanded === o.id ? null : o.id); setExpandedCase(null); }}>
                          {expanded === o.id ? <ExpandLess /> : <ExpandMore />}
                        </IconButton>
                      </TableCell>
                      <TableCell>
                        <Typography sx={{ fontSize: 13, fontWeight: 600 }}>{o.full_name}</Typography>
                        <Typography sx={{ fontSize: 10, color: 'text.secondary' }} className="mono">{o.service_id} · {o.rank || '—'}</Typography>
                      </TableCell>
                      <TableCell sx={{ fontSize: 12 }}>{o.district_name || '—'}</TableCell>
                      <TableCell align="center" sx={{ fontSize: 13, fontWeight: 600 }}>{o.total_handled}</TableCell>
                      <TableCell align="center"><Chip label={o.resolved} size="small" sx={{ bgcolor: '#DCFCE7', color: '#166534', fontWeight: 600, fontSize: 11, height: 20 }} /></TableCell>
                      <TableCell align="center"><Chip label={o.transferred} size="small" sx={{ bgcolor: '#EDE9FE', color: '#5B21B6', fontWeight: 600, fontSize: 11, height: 20 }} /></TableCell>
                      <TableCell align="center" sx={{ fontSize: 13, fontWeight: 600 }}>{o.resolution_rate ?? '—'}%</TableCell>
                      <TableCell align="center" sx={{ fontSize: 12 }}>{fmtMin(o.avg_handling_min)}</TableCell>
                      <TableCell align="center">
                        <Tooltip title={o.total_handled === 0 ? 'No cases' : 'Download this officer\u2019s PDF'}>
                          <span>
                            <IconButton size="small" disabled={downloading || o.total_handled === 0}
                              onClick={() => downloadPdf(o.id)} sx={{ color: '#991B1B' }}>
                              <PictureAsPdf sx={{ fontSize: 18 }} />
                            </IconButton>
                          </span>
                        </Tooltip>
                      </TableCell>
                    </TableRow>

                    {/* Expanded: cases + audit trail */}
                    <TableRow>
                      <TableCell colSpan={9} sx={{ py: 0, borderBottom: expanded === o.id ? undefined : 'none' }}>
                        <Collapse in={expanded === o.id} timeout="auto" unmountOnExit>
                          <Box sx={{ py: 2, px: 1 }}>
                            {o.cases.length === 0 ? (
                              <Typography sx={{ fontSize: 12, color: 'text.secondary', py: 1 }}>No cases handled.</Typography>
                            ) : o.cases.map(c => {
                              const sc = statusChip(c.status);
                              const sv = sevColor[c.severity] || { bg: '#F1F5F9', color: '#475569' };
                              const caseKey = `${o.id}-${c.report_code}`;
                              const open = expandedCase === caseKey;
                              return (
                                <Card key={caseKey} variant="outlined" sx={{ mb: 1, borderRadius: 2 }}>
                                  <Box sx={{ p: 1.2, display: 'flex', alignItems: 'center', gap: 1, cursor: 'pointer' }}
                                    onClick={() => setExpandedCase(open ? null : caseKey)}>
                                    <Typography className="mono" sx={{ fontSize: 12, fontWeight: 600 }}>{c.report_code}</Typography>
                                    <Chip label={c.severity || '—'} size="small" sx={{ bgcolor: sv.bg, color: sv.color, fontSize: 9, height: 18, fontWeight: 600 }} />
                                    <Chip label={sc.label} size="small" sx={{ bgcolor: sc.bg, color: sc.color, fontSize: 9, height: 18, fontWeight: 600 }} />
                                    <Box sx={{ flexGrow: 1 }} />
                                    <Typography sx={{ fontSize: 11, color: 'text.secondary', display: 'flex', alignItems: 'center', gap: 0.5 }}>
                                      <AccessTime sx={{ fontSize: 13 }} /> {fmtMin(c.handling_min)}
                                    </Typography>
                                    {open ? <ExpandLess sx={{ fontSize: 18 }} /> : <ExpandMore sx={{ fontSize: 18 }} />}
                                  </Box>
                                  <Collapse in={open} timeout="auto" unmountOnExit>
                                    <Divider />
                                    <Box sx={{ p: 1.5, bgcolor: 'action.hover' }}>
                                      <Typography sx={{ fontSize: 10, letterSpacing: 0.5, textTransform: 'uppercase', color: 'text.secondary', mb: 1 }}>
                                        Audit Trail
                                      </Typography>
                                      {c.trail.length === 0 ? (
                                        <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>No history.</Typography>
                                      ) : c.trail.map((s, i) => (
                                        <Box key={i} sx={{ display: 'flex', gap: 1.5, pb: i === c.trail.length - 1 ? 0 : 1.5 }}>
                                          <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', pt: 0.4 }}>
                                            <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: '#1E3A8A', flexShrink: 0 }} />
                                            {i !== c.trail.length - 1 && <Box sx={{ width: 2, flexGrow: 1, minHeight: 18, bgcolor: 'divider', mt: 0.4 }} />}
                                          </Box>
                                          <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                                            <Typography sx={{ fontSize: 12, fontWeight: 600 }}>
                                              {actionLabel[s.action_type] || s.action_type}
                                              {s.to_status ? <Typography component="span" sx={{ fontSize: 11, color: 'text.secondary', fontWeight: 400 }}> → {s.to_status}</Typography> : null}
                                            </Typography>
                                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                                              <Typography sx={{ fontSize: 10, color: 'text.secondary' }}>{fmtTime(s.at)}</Typography>
                                              {s.actor && <Typography sx={{ fontSize: 10, color: 'text.disabled' }}>· {s.actor}</Typography>}
                                              {s.duration_from_prev_min != null && (
                                                <Chip icon={<SwapHoriz sx={{ fontSize: 11 }} />} label={`+${fmtMin(s.duration_from_prev_min)}`} size="small"
                                                  sx={{ bgcolor: '#FEF9C3', color: '#854D0E', fontSize: 9, height: 16, '& .MuiChip-icon': { color: '#854D0E', ml: 0.3 } }} />
                                              )}
                                            </Box>
                                            {s.comment && <Typography sx={{ fontSize: 11, color: 'text.secondary', mt: 0.3, fontStyle: 'italic' }}>"{s.comment}"</Typography>}
                                          </Box>
                                        </Box>
                                      ))}
                                    </Box>
                                  </Collapse>
                                </Card>
                              );
                            })}
                          </Box>
                        </Collapse>
                      </TableCell>
                    </TableRow>
                  </React.Fragment>
                ))}
                {officers.length === 0 && (
                  <TableRow><TableCell colSpan={9} align="center" sx={{ py: 4, color: 'text.secondary' }}>No officers found.</TableCell></TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </Card>
      )}
    </Box>
  );
};

export default OfficerPerformancePage;
