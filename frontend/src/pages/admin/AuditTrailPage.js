// ============================================================
// AuditTrailPage.js (v83) — /admin/audit-trail
// Admin only. Forensic case audit trail: search + filter +
// per-case timeline (every action, actor, time, duration, note).
// ============================================================

import React, { useState, useEffect, useMemo } from 'react';
import { commanderAPI } from '../../services/api';
import {
  Box, Card, Typography, Grid, Chip, IconButton, CircularProgress,
  Alert, TextField, MenuItem, InputAdornment, Collapse, Divider, Stack,
} from '@mui/material';
import {
  Search, History, ExpandMore, ExpandLess, AccessTime, SwapHoriz,
  FilterList, Refresh, LocationOn, Article,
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
  reassigned_to_commander: 'Reassigned to Commander',
  dispatched: 'Dispatched',
  case_resolved: 'Case Resolved',
  officer_resolved: 'Officer Resolved',
  officer_closed: 'Officer Closed (Transferred)',
  civilian_disputed: 'Civilian Disputed',
  civilian_low_rating: 'Civilian Low Rating',
};

const ACTION_OPTIONS = [
  'dispatched', 'investigation_started', 'evidence_added', 'more_evidence_requested',
  'referred_back', 'reassigned_to_commander', 'report_submitted',
  'case_resolved', 'officer_resolved', 'officer_closed', 'civilian_disputed',
];

const fmtMin = (m) => {
  if (m == null) return null;
  const mins = Math.round(m);
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60), r = mins % 60;
  return r ? `${h}h ${r}m` : `${h}h`;
};

const fmtTime = (ts) => {
  if (!ts) return '—';
  return new Date(ts).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
};

const roleColor = {
  officer: { bg: '#F1F5F9', color: '#475569' },
  commander: { bg: '#EDE9FE', color: '#5B21B6' },
  admin: { bg: '#FEF2F2', color: '#991B1B' },
  super_admin: { bg: '#FEF3C7', color: '#92400E' },
  civilian: { bg: '#E0F2FE', color: '#075985' },
};

const AuditTrailPage = () => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [cases, setCases] = useState([]);
  const [expanded, setExpanded] = useState(null);

  const [search, setSearch] = useState('');
  const [actionType, setActionType] = useState('all');

  const fetchData = async () => {
    setLoading(true);
    try {
      const params = {};
      if (search) params.search = search;
      if (actionType !== 'all') params.action_type = actionType;
      const res = await commanderAPI.auditTrail(params);
      setCases(res.data.cases || []);
      setError('');
    } catch {
      setError('Failed to load audit trail.');
    } finally {
      setLoading(false);
    }
  };

  // initial load
  useEffect(() => { fetchData(); /* eslint-disable-next-line */ }, []);

  // debounced search / filter
  useEffect(() => {
    const t = setTimeout(fetchData, 400);
    return () => clearTimeout(t);
    /* eslint-disable-next-line */
  }, [search, actionType]);

  const totalEvents = useMemo(
    () => cases.reduce((s, c) => s + c.event_count, 0), [cases]
  );

  return (
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 2, flexWrap: 'wrap', gap: 1 }}>
        <Box>
          <Typography variant="h5" sx={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: 1 }}>
            <History color="primary" /> Case Audit Trail
          </Typography>
          <Typography sx={{ fontSize: 12, color: 'text.secondary', textTransform: 'uppercase', letterSpacing: 0.5 }}>
            Forensic timeline · cid kasta · waqti kasta · isbeddel kasta
          </Typography>
        </Box>
        <IconButton onClick={fetchData} title="Refresh"><Refresh /></IconButton>
      </Box>

      {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>{error}</Alert>}

      {/* Filters */}
      <Card sx={{ p: 2, mb: 2 }}>
        <Grid container spacing={2} alignItems="center">
          <Grid item xs={12} md={6}>
            <TextField
              fullWidth size="small" placeholder="Search report code (RPT-2026-...)"
              value={search} onChange={(e) => setSearch(e.target.value)}
              InputProps={{ startAdornment: <InputAdornment position="start"><Search sx={{ fontSize: 18 }} /></InputAdornment> }}
            />
          </Grid>
          <Grid item xs={12} md={4}>
            <TextField
              select fullWidth size="small" label="Action type" value={actionType}
              onChange={(e) => setActionType(e.target.value)}
              InputProps={{ startAdornment: <InputAdornment position="start"><FilterList sx={{ fontSize: 16 }} /></InputAdornment> }}
            >
              <MenuItem value="all">All actions</MenuItem>
              {ACTION_OPTIONS.map(a => <MenuItem key={a} value={a}>{actionLabel[a] || a}</MenuItem>)}
            </TextField>
          </Grid>
          <Grid item xs={12} md={2}>
            <Box sx={{ textAlign: { xs: 'left', md: 'center' } }}>
              <Typography sx={{ fontSize: 20, fontWeight: 700, lineHeight: 1 }}>{cases.length}</Typography>
              <Typography sx={{ fontSize: 10, color: 'text.secondary' }}>cases · {totalEvents} events</Typography>
            </Box>
          </Grid>
        </Grid>
      </Card>

      {loading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}><CircularProgress /></Box>
      ) : cases.length === 0 ? (
        <Card sx={{ p: 6, textAlign: 'center', color: 'text.secondary' }}>
          <Article sx={{ fontSize: 40, opacity: 0.4, mb: 1 }} />
          <Typography>No cases found for this filter.</Typography>
        </Card>
      ) : (
        <Stack spacing={1.2}>
          {cases.map(c => {
            const sc = statusChip(c.status);
            const sv = sevColor[c.severity] || { bg: '#F1F5F9', color: '#475569' };
            const open = expanded === c.report_code;
            return (
              <Card key={c.report_code} sx={{ overflow: 'hidden' }}>
                <Box sx={{ p: 1.5, display: 'flex', alignItems: 'center', gap: 1.5, cursor: 'pointer', flexWrap: 'wrap' }}
                  onClick={() => setExpanded(open ? null : c.report_code)}>
                  <Typography className="mono" sx={{ fontSize: 13, fontWeight: 700 }}>{c.report_code}</Typography>
                  <Chip label={c.severity || '—'} size="small" sx={{ bgcolor: sv.bg, color: sv.color, fontSize: 10, height: 20, fontWeight: 600 }} />
                  <Chip label={sc.label} size="small" sx={{ bgcolor: sc.bg, color: sc.color, fontSize: 10, height: 20, fontWeight: 600 }} />
                  <Typography sx={{ fontSize: 12, color: 'text.secondary', display: 'flex', alignItems: 'center', gap: 0.3 }}>
                    <LocationOn sx={{ fontSize: 14 }} /> {c.district_name || '—'}
                  </Typography>
                  {c.crime_type && (
                    <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>· {c.crime_type}</Typography>
                  )}
                  <Box sx={{ flexGrow: 1 }} />
                  <Chip label={`${c.event_count} events`} size="small" variant="outlined" sx={{ fontSize: 10, height: 20 }} />
                  {open ? <ExpandLess /> : <ExpandMore />}
                </Box>

                <Collapse in={open} timeout="auto" unmountOnExit>
                  <Divider />
                  <Box sx={{ p: 2, bgcolor: 'action.hover' }}>
                    <Typography sx={{ fontSize: 10, letterSpacing: 1, textTransform: 'uppercase', color: 'text.secondary', mb: 1.5 }}>
                      Audit Trail
                    </Typography>
                    {c.trail.length === 0 ? (
                      <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>No history recorded.</Typography>
                    ) : c.trail.map((s, i) => {
                      const rc = roleColor[s.actor_role] || roleColor.officer;
                      const dur = fmtMin(s.duration_from_prev_min);
                      return (
                        <Box key={i} sx={{ display: 'flex', gap: 1.5, pb: i === c.trail.length - 1 ? 0 : 2 }}>
                          <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', pt: 0.5 }}>
                            <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: '#1E3A8A', flexShrink: 0 }} />
                            {i !== c.trail.length - 1 && <Box sx={{ width: 2, flexGrow: 1, minHeight: 24, bgcolor: 'divider', mt: 0.5 }} />}
                          </Box>
                          <Box sx={{ flexGrow: 1, minWidth: 0, pb: 0.5 }}>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                              <Typography sx={{ fontSize: 13, fontWeight: 600 }}>
                                {actionLabel[s.action_type] || s.action_type}
                              </Typography>
                              {s.to_status && (
                                <Typography component="span" sx={{ fontSize: 11, color: 'text.secondary' }}>
                                  → {s.to_status}
                                </Typography>
                              )}
                              {dur && (
                                <Chip icon={<SwapHoriz sx={{ fontSize: 12 }} />} label={`+${dur}`} size="small"
                                  sx={{ bgcolor: '#FEF9C3', color: '#854D0E', fontSize: 10, height: 18, '& .MuiChip-icon': { color: '#854D0E', ml: 0.3 } }} />
                              )}
                            </Box>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 0.4, flexWrap: 'wrap' }}>
                              <Typography sx={{ fontSize: 11, color: 'text.secondary', display: 'flex', alignItems: 'center', gap: 0.3 }}>
                                <AccessTime sx={{ fontSize: 13 }} /> {fmtTime(s.at)}
                              </Typography>
                              {s.actor && (
                                <>
                                  <Typography sx={{ fontSize: 11, color: 'text.disabled' }}>·</Typography>
                                  <Typography sx={{ fontSize: 11, fontWeight: 500 }}>{s.actor}</Typography>
                                  {s.actor_role && (
                                    <Chip label={s.actor_role} size="small"
                                      sx={{ bgcolor: rc.bg, color: rc.color, fontSize: 9, height: 16, textTransform: 'capitalize' }} />
                                  )}
                                </>
                              )}
                            </Box>
                            {s.comment && (
                              <Typography sx={{ fontSize: 12, color: 'text.secondary', mt: 0.5, fontStyle: 'italic',
                                borderLeft: '2px solid', borderColor: 'divider', pl: 1 }}>
                                "{s.comment}"
                              </Typography>
                            )}
                          </Box>
                        </Box>
                      );
                    })}
                  </Box>
                </Collapse>
              </Card>
            );
          })}
        </Stack>
      )}
    </Box>
  );
};

export default AuditTrailPage;
