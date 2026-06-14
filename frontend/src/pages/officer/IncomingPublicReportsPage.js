import React, { useState, useEffect } from 'react';
import {
  Box, Card, Typography, Chip, Button, IconButton, Dialog, DialogTitle,
  DialogContent, DialogActions, TextField, Alert, CircularProgress, Tooltip,
  Tabs, Tab, Divider, Badge, Stack,
} from '@mui/material';
import {
  Inbox, Cancel, Visibility, Refresh, LocationOn, AccessTime, PhotoCamera,
  Shield, Star, Search, CheckCircle, ReportProblem, Replay, Lock, History, NotificationsActive,
  FactCheck,
} from '@mui/icons-material';
import api from '../../services/api';
import DispatchToCommanderDialog from '../../components/dialogs/DispatchToCommanderDialog';

const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000/api';
const UPLOAD_BASE = API_URL.replace('/api', '');

// Map AI/civilian severity (CRITICAL/HIGH/MEDIUM/LOW) → officer P1-P4.
// Already-P values pass through. Default P3 only when truly unknown.
const SEVERITY_TO_P = { CRITICAL: 'P1', HIGH: 'P2', MEDIUM: 'P3', LOW: 'P4' };
const toPSeverity = (sev) => {
  if (!sev) return 'P3';
  const s = String(sev).toUpperCase();
  if (['P1', 'P2', 'P3', 'P4'].includes(s)) return s;
  return SEVERITY_TO_P[s] || 'P3';
};

const SEVERITY_COLORS = {
  CRITICAL: { bg: '#FEE2E2', color: '#991B1B' },
  HIGH: { bg: '#FED7AA', color: '#9A3412' },
  MEDIUM: { bg: '#FEF3C7', color: '#92400E' },
  LOW: { bg: '#D1FAE5', color: '#065F46' },
  P1: { bg: '#FEE2E2', color: '#991B1B' },
  P2: { bg: '#FED7AA', color: '#9A3412' },
  P3: { bg: '#FEF3C7', color: '#92400E' },
  P4: { bg: '#D1FAE5', color: '#065F46' },
};

const ACTION_LABELS = {
  dispatched: { label: 'Dispatched to Commander', color: '#1E3A8A' },
  reassigned_to_commander: { label: 'Reassigned to Commander', color: '#9A3412' },
  investigation_started: { label: 'Investigation Started', color: '#5B21B6' },
  case_resolved: { label: 'Case Resolved by Commander', color: '#16A34A' },
  report_submitted: { label: 'Report Submitted for Review', color: '#0E7490' },
  evidence_added: { label: 'Evidence Added by Commander', color: '#6B21A8' },
  civilian_satisfied: { label: 'Civilian Satisfied (Closed)', color: '#16A34A' },
  civilian_disputed: { label: 'Civilian Disputed', color: '#991B1B' },
  officer_closed: { label: 'Transferred by Officer', color: '#374151' },
  officer_resolved: { label: 'Resolved by Officer', color: '#16A34A' },
};

const IncomingPublicReportsPage = () => {
  const [tab, setTab] = useState(0); // 0=Pending, 1=Investigating, 2=Resolved, 3=Disputed
  const [pendingReports, setPendingReports] = useState([]); // civilian_reports pending
  const [rejectedReports, setRejectedReports] = useState([]); // civilian_reports rejected
  const [dispatchedCases, setDispatchedCases] = useState([]); // dispatched, not yet opened by commander
  const [referredCases, setReferredCases] = useState([]); // referred back by commander
  const [officerCases, setOfficerCases] = useState([]); // crime_reports by status
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState(null);
  const [selected, setSelected] = useState(null);

  const [rejectDialog, setRejectDialog] = useState({ open: false, report: null, reason: '' });
  const [dispatchDialog, setDispatchDialog] = useState({ open: false, report: null, isReassignment: false, previousAssignmentId: null });
  const [closeDialog, setCloseDialog] = useState({ open: false, caseItem: null, comment: '' });
  const [historyDialog, setHistoryDialog] = useState({ open: false, caseItem: null, history: [] });
  const [evidenceFor, setEvidenceFor] = useState({ id: null, items: [] });
  const [reviewDialog, setReviewDialog] = useState({ open: false, caseItem: null, comment: '', finalizing: false });

  const openReview = async (c) => {
    setReviewDialog({ open: true, caseItem: c, comment: '', finalizing: false });
    setEvidenceFor({ id: c.id, items: [] });
    try {
      const res = await api.get(`/reports/${c.id}/evidence`);
      setEvidenceFor({ id: c.id, items: res.data.evidence || [] });
    } catch {
      setEvidenceFor({ id: c.id, items: [] });
    }
  };

  const handleFinalize = async (outcome) => {
    const c = reviewDialog.caseItem;
    if (!c) return;
    setReviewDialog(prev => ({ ...prev, finalizing: true }));
    try {
      await api.post(`/commander/cases/${c.id}/officer-close`, {
        outcome,
        comment: reviewDialog.comment || undefined,
      });
      setFeedback({
        severity: 'success',
        text: outcome === 'resolved'
          ? 'Case marked as resolved. Civilian has been notified for feedback.'
          : 'Case transferred. Civilian has been notified for feedback.',
      });
      setReviewDialog({ open: false, caseItem: null, comment: '', finalizing: false });
      fetchData();
    } catch (err) {
      setFeedback({ severity: 'error', text: err.response?.data?.message || 'Failed to finalize case.' });
      setReviewDialog(prev => ({ ...prev, finalizing: false }));
    }
  };

  const handleRequestEvidence = async () => {
    const c = reviewDialog.caseItem;
    if (!c) return;
    const reason = (reviewDialog.comment || '').trim();
    if (!reason) {
      setFeedback({ severity: 'warning', text: 'Fadlan ku qor sababta (closing note) cadeynta dheeraadka ah ee aad u baahan tahay.' });
      return;
    }
    setReviewDialog(prev => ({ ...prev, finalizing: true }));
    try {
      await api.post(`/commander/cases/${c.id}/request-evidence`, { reason });
      setFeedback({
        severity: 'success',
        text: 'Codsiga cadeynta dheeraadka ah waa la diray taliyaha. Kiiska wuxuu ku noqday baaritaan.',
      });
      setReviewDialog({ open: false, caseItem: null, comment: '', finalizing: false });
      fetchData();
    } catch (err) {
      setFeedback({ severity: 'error', text: err.response?.data?.message || 'Failed to request more evidence.' });
      setReviewDialog(prev => ({ ...prev, finalizing: false }));
    }
  };

  const fetchData = async () => {
    setLoading(true);
    try {
      if (tab === 0) {
        const [res, disp, refd] = await Promise.all([
          api.get('/civilian-reports', { params: { status: 'pending' } }),
          api.get('/commander/officer-cases', { params: { status: 'dispatched' } }),
          api.get('/commander/officer-cases', { params: { status: 'referred' } }),
        ]);
        setPendingReports(res.data.reports || []);
        setDispatchedCases(disp.data.cases || []);
        setReferredCases(refd.data.cases || []);
      } else if (tab === 4) {
        const res = await api.get('/civilian-reports', { params: { status: 'rejected' } });
        setRejectedReports(res.data.reports || []);
      } else {
        const statusMap = { 1: 'investigating', 2: 'review', 3: 'resolved' };
        const res = await api.get('/commander/officer-cases', { params: { status: statusMap[tab] } });
        setOfficerCases(res.data.cases || []);
      }
    } catch (err) {
      setFeedback({ severity: 'error', text: 'Failed to load.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    // eslint-disable-next-line
  }, [tab]);

  // === Pending tab actions ===
  const handleAccept = (report) => {
    // Defer the accept: open the dispatch dialog with the pending civilian
    // report. The official crime_report is only created when the officer
    // confirms the dispatch, so backing out leaves the case in Pending.
    setSelected(null);
    setDispatchDialog({
      open: true,
      report: {
        civilianReportId: report.id,
        report_code: report.submission_code,
        severity: toPSeverity(report.severity),
        district_id: report.district_id,
        crime_type: report.crime_type,
      },
      isReassignment: false,
      previousAssignmentId: null,
    });
  };

  const handleReject = async () => {
    try {
      await api.post(`/civilian-reports/${rejectDialog.report.id}/reject`, { reason: rejectDialog.reason });
      setFeedback({ severity: 'success', text: 'Report rejected.' });
      setRejectDialog({ open: false, report: null, reason: '' });
      setSelected(null);
      fetchData();
    } catch (err) {
      setFeedback({ severity: 'error', text: 'Failed.' });
    }
  };

  // === Disputed tab actions ===
  const handleReassign = (caseItem) => {
    setDispatchDialog({
      open: true,
      report: {
        id: caseItem.id,
        report_code: caseItem.report_code,
        severity: caseItem.severity,
        district_id: caseItem.district_id,
        crime_type: caseItem.crime_type_text,
      },
      isReassignment: true,
      previousAssignmentId: caseItem.assignment_id,
    });
  };

  const handleCloseCase = async () => {
    if (!closeDialog.comment || closeDialog.comment.trim().length < 5) {
      setFeedback({ severity: 'warning', text: 'Please provide a comment (min 5 chars).' });
      return;
    }
    try {
      await api.post(`/commander/cases/${closeDialog.caseItem.id}/officer-close`, {
        comment: closeDialog.comment,
      });
      setFeedback({ severity: 'success', text: 'Case closed.' });
      setCloseDialog({ open: false, caseItem: null, comment: '' });
      fetchData();
    } catch (err) {
      setFeedback({ severity: 'error', text: err.response?.data?.message || 'Failed.' });
    }
  };

  const handleViewHistory = async (caseItem) => {
    try {
      const res = await api.get(`/commander/case-history/${caseItem.id}`);
      setHistoryDialog({ open: true, caseItem, history: res.data.history || [] });
    } catch (err) {
      setFeedback({ severity: 'error', text: 'Failed to load history.' });
    }
  };

  // === Render helpers ===
  const renderPendingCard = (r) => {
    const sev = SEVERITY_COLORS[r.severity] || SEVERITY_COLORS.MEDIUM;
    return (
      <Card key={r.id} sx={{ p: 2, borderLeft: `4px solid ${sev.color}`, '&:hover': { boxShadow: 3 } }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
          <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
            <Chip label={r.severity} size="small" sx={{ bgcolor: sev.bg, color: sev.color, fontWeight: 600, fontSize: 10, height: 20 }} />
            <Typography sx={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 11, color: 'text.secondary' }}>
              {r.submission_code}
            </Typography>
          </Box>
          <Typography sx={{ fontSize: 11, color: 'text.disabled' }}>
            <AccessTime sx={{ fontSize: 12, verticalAlign: 'middle' }} /> {new Date(r.created_at).toLocaleString('en-GB')}
          </Typography>
        </Box>
        <Typography sx={{ fontSize: 14, fontWeight: 600, mb: 0.5 }}>{r.crime_type}</Typography>
        <Typography sx={{ fontSize: 12, color: 'text.secondary', mb: 1 }}>{r.description}</Typography>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mt: 1 }}>
          <Box sx={{ display: 'flex', gap: 2, fontSize: 11, color: 'text.secondary' }}>
            <span><LocationOn sx={{ fontSize: 12, verticalAlign: 'middle' }} /> {r.district_name}</span>
            <span><Shield sx={{ fontSize: 12, verticalAlign: 'middle' }} /> Anonymous</span>
            {r.photo_path && <span><PhotoCamera sx={{ fontSize: 12, verticalAlign: 'middle' }} /> Photo</span>}
          </Box>
          <Box sx={{ display: 'flex', gap: 1 }}>
            <Tooltip title="View details">
              <IconButton size="small" onClick={() => setSelected(r)}><Visibility sx={{ fontSize: 18 }} /></IconButton>
            </Tooltip>
            <Button size="small" variant="contained" startIcon={<Star />}
              onClick={() => handleAccept(r)}
              sx={{ bgcolor: '#1B3A6B', '&:hover': { bgcolor: '#0F2547' } }}>
              Accept &amp; Dispatch
            </Button>
            <Button size="small" variant="outlined" color="error" startIcon={<Cancel />}
              onClick={() => setRejectDialog({ open: true, report: r, reason: '' })}>
              Reject
            </Button>
          </Box>
        </Box>
      </Card>
    );
  };

  const handleRemind = async (c) => {
    try {
      const res = await api.post(`/commander/cases/${c.id}/remind`);
      setFeedback({ severity: 'success', text: res.data.message || 'Reminder sent.' });
    } catch (err) {
      setFeedback({ severity: 'error', text: err.response?.data?.message || 'Failed to send reminder.' });
    }
  };

  const renderCaseCard = (c, tabType) => {
    const sev = SEVERITY_COLORS[c.severity] || SEVERITY_COLORS.P3;
    return (
      <Card key={c.id} sx={{ p: 2, borderLeft: `4px solid ${sev.color}` }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
          <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
            <Chip label={c.severity} size="small" sx={{ bgcolor: sev.bg, color: sev.color, fontWeight: 700, fontSize: 10, height: 20 }} />
            <Typography sx={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 11, color: 'text.secondary' }}>
              {c.report_code}
            </Typography>
            {c.submission_code && (
              <Chip label={c.submission_code} size="small" sx={{ fontSize: 9, height: 18, fontFamily: 'monospace' }} />
            )}
          </Box>
          <IconButton size="small" onClick={() => handleViewHistory(c)} title="View History">
            <History sx={{ fontSize: 18 }} />
          </IconButton>
        </Box>

        <Typography sx={{ fontSize: 14, fontWeight: 600, mb: 0.5 }}>{c.crime_type_text}</Typography>
        <Typography sx={{ fontSize: 12, color: 'text.secondary', mb: 1 }}>{c.description}</Typography>

        <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', fontSize: 11, color: 'text.secondary', mb: 1 }}>
          <span><LocationOn sx={{ fontSize: 12, verticalAlign: 'middle' }} /> {c.district_name}</span>
          {c.commander_name && <span>👮 {c.commander_rank} {c.commander_name}</span>}
          {c.dispatched_at && <span>Dispatched: {new Date(c.dispatched_at).toLocaleString('en-GB')}</span>}
        </Box>

        {tabType === 'resolved' && c.completion_notes && (
          <Box sx={{ bgcolor: '#D1FAE5', p: 1, borderRadius: 0.5, mb: 1, borderLeft: '3px solid #16A34A' }}>
            <Typography sx={{ fontSize: 10, color: '#065F46', fontWeight: 600 }}>RESOLUTION NOTES:</Typography>
            <Typography sx={{ fontSize: 12, color: '#065F46' }}>{c.completion_notes}</Typography>
          </Box>
        )}

        {tabType === 'disputed' && (
          <>
            {c.completion_notes && (
              <Box sx={{ bgcolor: '#FEF3C7', p: 1, borderRadius: 0.5, mb: 1, borderLeft: '3px solid #C9A961' }}>
                <Typography sx={{ fontSize: 10, color: '#92400E', fontWeight: 600 }}>COMMANDER'S RESOLUTION:</Typography>
                <Typography sx={{ fontSize: 12, color: '#92400E' }}>{c.completion_notes}</Typography>
              </Box>
            )}
            {c.feedback_text && (
              <Box sx={{ bgcolor: '#FEE2E2', p: 1, borderRadius: 0.5, mb: 1, borderLeft: '3px solid #DC2626' }}>
                <Typography sx={{ fontSize: 10, color: '#991B1B', fontWeight: 600 }}>👎 CIVILIAN DISPUTE:</Typography>
                <Typography sx={{ fontSize: 12, color: '#991B1B' }}>{c.feedback_text}</Typography>
              </Box>
            )}
          </>
        )}

        {/* Investigating: show whether the commander has opened it + reminder */}
        {tabType === 'dispatched' && (
          <Stack direction="row" spacing={1} alignItems="center" justifyContent="space-between"
            sx={{ mt: 1, flexWrap: 'wrap', gap: 1 }}>
            <Chip label="Dispatched to commander — awaiting opening" size="small"
              sx={{ bgcolor: '#FEF3C7', color: '#92400E', fontSize: 10, fontWeight: 600 }} />
            <Button size="small" variant="contained" startIcon={<NotificationsActive />}
              onClick={() => handleRemind(c)} sx={{ bgcolor: '#B45309', '&:hover': { bgcolor: '#92400E' } }}>
              Send reminder
            </Button>
          </Stack>
        )}
        {tabType === 'referred' && (
          <Box sx={{ mt: 1 }}>
            <Box sx={{ bgcolor: '#FFF1F2', p: 1.2, borderRadius: 0.5, borderLeft: '3px solid #9F1239', mb: 1 }}>
              <Typography sx={{ fontSize: 10, letterSpacing: 0.5, textTransform: 'uppercase', color: '#9F1239', mb: 0.3 }}>
                Referred back by commander {c.commander_name ? `— ${c.commander_name}` : ''}
              </Typography>
              <Typography sx={{ fontSize: 12, whiteSpace: 'pre-wrap' }}>
                {c.referback_comment || 'No comment provided.'}
              </Typography>
            </Box>
            <Stack direction="row" spacing={1} justifyContent="flex-end">
              <Button size="small" variant="contained" startIcon={<Replay />}
                onClick={() => handleReassign(c)}>
                Dispatch to another commander
              </Button>
            </Stack>
          </Box>
        )}
        {tabType === 'investigating' && c.status === 'in_progress' && (
          <Chip label="Commander investigating" size="small"
            sx={{ bgcolor: '#DBEAFE', color: '#1E40AF', fontSize: 10, fontWeight: 600, mt: 1 }} />
        )}

        {/* Review: commander submitted a report — officer reviews via dialog */}
        {tabType === 'review' && (
          <Stack direction="row" spacing={1} alignItems="center" justifyContent="space-between"
            sx={{ mt: 1, flexWrap: 'wrap', gap: 1 }}>
            <Chip label="Commander report received — awaiting your review" size="small"
              sx={{ bgcolor: '#D1FAE5', color: '#065F46', fontSize: 10, fontWeight: 600 }} />
            <Button size="small" variant="contained" startIcon={<Visibility />}
              onClick={() => openReview(c)}>
              View report
            </Button>
          </Stack>
        )}

        {/* Actions per tab */}
        {tabType === 'disputed' && (
          <Stack direction="row" spacing={1} justifyContent="flex-end" sx={{ mt: 1 }}>
            <Button size="small" variant="outlined" startIcon={<Replay />}
              onClick={() => handleReassign(c)}
              sx={{ borderColor: '#9A3412', color: '#9A3412' }}>
              Reassign to Commander
            </Button>
            <Button size="small" variant="contained" startIcon={<Lock />}
              onClick={() => setCloseDialog({ open: true, caseItem: c, comment: '' })}
              sx={{ bgcolor: '#374151' }}>
              Close Case
            </Button>
          </Stack>
        )}
      </Card>
    );
  };

  const renderRejectedCard = (r) => (
    <Card key={r.id} sx={{ p: 2, borderLeft: '4px solid #991B1B', opacity: 0.85 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
          <Chip label="REJECTED" size="small" sx={{ bgcolor: '#FEE2E2', color: '#991B1B', fontWeight: 600, fontSize: 10, height: 20 }} />
          <Typography sx={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 11, color: 'text.secondary' }}>
            {r.submission_code}
          </Typography>
        </Box>
        <Typography sx={{ fontSize: 11, color: 'text.disabled' }}>
          <AccessTime sx={{ fontSize: 12, verticalAlign: 'middle' }} /> {new Date(r.created_at).toLocaleString('en-GB')}
        </Typography>
      </Box>
      <Typography sx={{ fontSize: 14, fontWeight: 600, mb: 0.5 }}>{r.crime_type}</Typography>
      <Typography sx={{ fontSize: 12, color: 'text.secondary', mb: 1 }}>{r.description}</Typography>
      <Box sx={{ p: 1, bgcolor: 'action.hover', borderRadius: 1 }}>
        <Typography sx={{ fontSize: 11, color: 'text.secondary' }}>
          <strong>Reason:</strong> {r.rejected_reason || 'No reason given'}
        </Typography>
      </Box>
    </Card>
  );

  const tabConfig = [
    { label: 'Pending', icon: <Inbox sx={{ fontSize: 16 }} />, count: pendingReports.length + dispatchedCases.length + referredCases.length },
    { label: 'Investigating', icon: <Search sx={{ fontSize: 16 }} />, count: tab === 1 ? officerCases.length : null },
    { label: 'Review', icon: <FactCheck sx={{ fontSize: 16 }} />, count: tab === 2 ? officerCases.length : null },
    { label: 'Resolved', icon: <CheckCircle sx={{ fontSize: 16 }} />, count: tab === 3 ? officerCases.length : null },
    { label: 'Rejected', icon: <Cancel sx={{ fontSize: 16 }} />, count: tab === 4 ? rejectedReports.length : null },
  ];

  const dataToShow = tab === 0 ? pendingReports : tab === 4 ? rejectedReports : officerCases;
  const tabType = ['pending', 'investigating', 'review', 'resolved', 'rejected'][tab];

  return (
    <Box>
      <Box sx={{ mb: 3, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <Box>
          <Typography variant="h5" sx={{ fontWeight: 500, display: 'flex', alignItems: 'center', gap: 1 }}>
            <Inbox sx={{ color: '#1B3A6B' }} /> Case Management
          </Typography>
          <Typography variant="caption" color="text.secondary" sx={{ letterSpacing: 1, textTransform: 'uppercase' }}>
            Dispatch · Monitor · Reassign · Close
          </Typography>
        </Box>
        <IconButton onClick={fetchData}><Refresh /></IconButton>
      </Box>

      {feedback && <Alert severity={feedback.severity} sx={{ mb: 2 }} onClose={() => setFeedback(null)}>{feedback.text}</Alert>}

      <Card sx={{ mb: 2 }}>
        <Tabs value={tab} onChange={(e, v) => setTab(v)} variant="fullWidth"
          sx={{ '& .MuiTab-root': { textTransform: 'none', fontSize: 13 } }}>
          {tabConfig.map((t, i) => (
            <Tab key={i}
              icon={t.count !== null && t.count > 0 ? (
                <Badge badgeContent={t.count} color="primary">{t.icon}</Badge>
              ) : t.icon}
              iconPosition="start"
              label={t.label}
            />
          ))}
        </Tabs>
      </Card>

      {loading ? (
        <Box sx={{ textAlign: 'center', py: 4 }}><CircularProgress /></Box>
      ) : (tab === 0 ? pendingReports.length + dispatchedCases.length + referredCases.length === 0 : dataToShow.length === 0) ? (
        <Card sx={{ p: 4, textAlign: 'center', color: 'text.secondary' }}>
          <Inbox sx={{ fontSize: 48, opacity: 0.3, mb: 1 }} />
          <Typography>No cases in this category.</Typography>
        </Card>
      ) : (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
          {tab === 0 ? (
            <>
              {pendingReports.map(renderPendingCard)}
              {referredCases.map(c => renderCaseCard(c, 'referred'))}
              {dispatchedCases.map(c => renderCaseCard(c, 'dispatched'))}
            </>
          ) : tab === 4
            ? rejectedReports.map(renderRejectedCard)
            : officerCases.map(c => renderCaseCard(c, tabType))}
        </Box>
      )}

      {/* === Pending Detail Dialog === */}
      <Dialog open={!!selected} onClose={() => setSelected(null)} maxWidth="md" fullWidth>
        {selected && (
          <>
            <DialogTitle>
              <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>{selected.crime_type}</span>
                <Chip label={selected.submission_code} size="small" sx={{ fontFamily: 'monospace' }} />
              </Box>
            </DialogTitle>
            <DialogContent dividers>
              <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 2, mb: 2 }}>
                <Box>
                  <Typography sx={{ fontSize: 10, letterSpacing: 1, color: 'text.secondary' }}>SEVERITY</Typography>
                  <Chip label={selected.severity} size="small" sx={{ mt: 0.5 }} />
                </Box>
                <Box>
                  <Typography sx={{ fontSize: 10, letterSpacing: 1, color: 'text.secondary' }}>DISTRICT</Typography>
                  <Typography sx={{ fontSize: 13 }}>{selected.district_name}</Typography>
                </Box>
              </Box>
              <Divider sx={{ my: 2 }} />
              <Typography sx={{ fontSize: 10, letterSpacing: 1, color: 'text.secondary', mb: 0.5 }}>DESCRIPTION</Typography>
              <Typography sx={{ fontSize: 13, mb: 2, whiteSpace: 'pre-wrap' }}>{selected.description}</Typography>
              {selected.photo_path && (
                <>
                  <Typography sx={{ fontSize: 10, letterSpacing: 1, color: 'text.secondary', mb: 0.5 }}>PHOTO</Typography>
                  <Box sx={{ mb: 2 }}>
                    <img src={`${UPLOAD_BASE}${selected.photo_path}`} alt="evidence"
                      style={{ maxWidth: '100%', maxHeight: 400, borderRadius: 4 }} />
                  </Box>
                </>
              )}
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setSelected(null)}>Close</Button>
              <Button color="error" onClick={() => setRejectDialog({ open: true, report: selected, reason: '' })}>Reject</Button>
              <Button variant="contained" startIcon={<Star />} onClick={() => handleAccept(selected)}
                sx={{ bgcolor: '#1B3A6B' }}>
                Accept &amp; Dispatch
              </Button>
            </DialogActions>
          </>
        )}
      </Dialog>

      {/* === Reject Dialog === */}
      <Dialog open={rejectDialog.open} onClose={() => setRejectDialog({ open: false, report: null, reason: '' })} maxWidth="xs" fullWidth>
        <DialogTitle>Reject Report</DialogTitle>
        <DialogContent>
          <TextField fullWidth multiline rows={3} size="small" autoFocus
            value={rejectDialog.reason}
            onChange={(e) => setRejectDialog({ ...rejectDialog, reason: e.target.value })}
            placeholder="Reason..." />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setRejectDialog({ open: false, report: null, reason: '' })}>Cancel</Button>
          <Button variant="contained" color="error" onClick={handleReject}>Reject</Button>
        </DialogActions>
      </Dialog>

      {/* === Close Case Dialog === */}
      <Dialog open={closeDialog.open} onClose={() => setCloseDialog({ open: false, caseItem: null, comment: '' })} maxWidth="sm" fullWidth>
        <DialogTitle>Close Case (Final Decision)</DialogTitle>
        <DialogContent>
          <Alert severity="warning" sx={{ mb: 2 }}>
            This will permanently close <strong>{closeDialog.caseItem?.report_code}</strong>.
            The case will not be reopened. Civilian will be notified of your decision.
          </Alert>
          <TextField label="Officer's Decision Comment *" fullWidth multiline rows={4} autoFocus
            value={closeDialog.comment}
            onChange={(e) => setCloseDialog({ ...closeDialog, comment: e.target.value })}
            placeholder="Explain why the case is being closed..." />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setCloseDialog({ open: false, caseItem: null, comment: '' })}>Cancel</Button>
          <Button variant="contained" onClick={handleCloseCase} sx={{ bgcolor: '#374151' }}>Close Case</Button>
        </DialogActions>
      </Dialog>

      {/* === Case History (Audit Trail) === */}
      <Dialog open={historyDialog.open} onClose={() => setHistoryDialog({ open: false, caseItem: null, history: [] })} maxWidth="md" fullWidth>
        <DialogTitle>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <History sx={{ color: '#1B3A6B' }} />
            Case Audit Trail
            {historyDialog.caseItem && (
              <Chip label={historyDialog.caseItem.report_code} size="small" sx={{ fontFamily: 'monospace', ml: 1 }} />
            )}
          </Box>
        </DialogTitle>
        <DialogContent dividers>
          {historyDialog.history.length === 0 ? (
            <Typography color="text.secondary" sx={{ textAlign: 'center', py: 3 }}>
              No audit entries yet.
            </Typography>
          ) : (
            <Stack spacing={2}>
              {historyDialog.history.map((h, idx) => {
                const action = ACTION_LABELS[h.action_type] || { label: h.action_type, color: '#374151' };
                return (
                  <Box key={h.id} sx={{ display: 'flex', gap: 2 }}>
                    <Box sx={{ minWidth: 12, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                      <Box sx={{ width: 12, height: 12, borderRadius: '50%', bgcolor: action.color, mt: 0.5 }} />
                      {idx < historyDialog.history.length - 1 && (
                        <Box sx={{ width: 2, flex: 1, bgcolor: 'divider', mt: 0.5 }} />
                      )}
                    </Box>
                    <Box sx={{ flex: 1, pb: 1 }}>
                      <Typography sx={{ fontSize: 13, fontWeight: 600, color: action.color }}>
                        {action.label}
                      </Typography>
                      <Typography sx={{ fontSize: 11, color: 'text.secondary' }}>
                        {h.actor_full_name || 'System'} ({h.actor_role || 'system'}) ·{' '}
                        {new Date(h.created_at).toLocaleString('en-GB')}
                      </Typography>
                      {h.comment && (
                        <Typography sx={{ fontSize: 12, mt: 0.5, fontStyle: 'italic', bgcolor: 'action.hover', p: 1, borderRadius: 0.5 }}>
                          "{h.comment}"
                        </Typography>
                      )}
                      {h.from_status && h.to_status && (
                        <Typography sx={{ fontSize: 10, color: 'text.disabled', mt: 0.5 }}>
                          {h.from_status} → {h.to_status}
                        </Typography>
                      )}
                    </Box>
                  </Box>
                );
              })}
            </Stack>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setHistoryDialog({ open: false, caseItem: null, history: [] })}>Close</Button>
        </DialogActions>
      </Dialog>

      {/* === Review Dialog: commander report + evidence + finalize === */}
      <Dialog open={reviewDialog.open}
        onClose={() => !reviewDialog.finalizing && setReviewDialog({ open: false, caseItem: null, comment: '', finalizing: false })}
        maxWidth="md" fullWidth>
        {reviewDialog.caseItem && (
          <>
            <DialogTitle>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>Case Review — {reviewDialog.caseItem.report_code}</span>
                <Chip label={reviewDialog.caseItem.severity} size="small" />
              </Box>
              <Typography variant="caption" color="text.secondary">
                {reviewDialog.caseItem.crime_type_text} · {reviewDialog.caseItem.district_name || ''} ·
                Commander: {reviewDialog.caseItem.commander_name || '—'}
              </Typography>
            </DialogTitle>
            <DialogContent dividers>
              <Box sx={{ bgcolor: 'action.hover', p: 1.5, borderRadius: 1, borderLeft: '4px solid #16A34A', mb: 2 }}>
                <Typography sx={{ fontSize: 10, letterSpacing: 0.5, textTransform: 'uppercase', color: 'text.secondary', mb: 0.5 }}>
                  Commander's investigation report
                </Typography>
                <Typography sx={{ fontSize: 13, whiteSpace: 'pre-wrap', lineHeight: 1.6 }}>
                  {reviewDialog.caseItem.resolution_notes || '—'}
                </Typography>
              </Box>

              <Typography sx={{ fontSize: 10, letterSpacing: 0.5, textTransform: 'uppercase', color: 'text.secondary', mb: 1 }}>
                Evidence ({evidenceFor.items.length})
              </Typography>
              {evidenceFor.items.length === 0 ? (
                <Typography sx={{ fontSize: 12, color: 'text.secondary', mb: 2 }}>No evidence files for this case.</Typography>
              ) : (
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, mb: 2 }}>
                  {evidenceFor.items.map(ev => (
                    <Box key={ev.id}>
                      {ev.file_type === 'image' && (
                        <img src={`${UPLOAD_BASE}${ev.file_path}`} alt={ev.original_name || 'evidence'}
                          style={{ width: '100%', maxHeight: 300, objectFit: 'contain', borderRadius: 8, border: '1px solid rgba(0,0,0,0.1)' }} />
                      )}
                      {ev.file_type === 'video' && (
                        <video src={`${UPLOAD_BASE}${ev.file_path}`} controls
                          style={{ width: '100%', maxHeight: 300, borderRadius: 8, border: '1px solid rgba(0,0,0,0.1)' }} />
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
              )}

              <TextField
                label="Faallo / Sabab (la wadaago — Cadeyn Dheeraad Codso wuu u baahan yahay)"
                fullWidth multiline rows={2}
                value={reviewDialog.comment}
                onChange={(e) => setReviewDialog(prev => ({ ...prev, comment: e.target.value }))}
              />
            </DialogContent>
            <DialogActions sx={{ px: 3, pb: 2 }}>
              <Button disabled={reviewDialog.finalizing}
                onClick={() => setReviewDialog({ open: false, caseItem: null, comment: '', finalizing: false })}>
                Cancel
              </Button>
              <Box sx={{ flex: 1 }} />
              <Button variant="outlined" disabled={reviewDialog.finalizing}
                startIcon={<Replay />} sx={{ borderColor: '#D97706', color: '#D97706' }}
                onClick={handleRequestEvidence}>
                Cadeyn Dheeraad Codso
              </Button>
              <Button variant="outlined" disabled={reviewDialog.finalizing}
                startIcon={<CheckCircle />} sx={{ borderColor: '#16A34A', color: '#16A34A' }}
                onClick={() => handleFinalize('resolved')}>
                Mark Resolved
              </Button>
              <Button variant="contained" disabled={reviewDialog.finalizing}
                startIcon={<Lock />} sx={{ bgcolor: '#374151' }}
                onClick={() => handleFinalize('closed')}>
                Transfer
              </Button>
            </DialogActions>
          </>
        )}
      </Dialog>

      {/* === Dispatch / Reassign Dialog === */}
      <DispatchToCommanderDialog
        open={dispatchDialog.open}
        onClose={() => setDispatchDialog({ open: false, report: null, isReassignment: false, previousAssignmentId: null })}
        report={dispatchDialog.report}
        isReassignment={dispatchDialog.isReassignment}
        previousAssignmentId={dispatchDialog.previousAssignmentId}
        onSuccess={(data) => {
          setFeedback({ severity: 'success', text: data.message });
          fetchData();
        }}
      />
    </Box>
  );
};

export default IncomingPublicReportsPage;
