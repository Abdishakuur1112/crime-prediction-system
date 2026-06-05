import React, { useState, useEffect } from 'react';
import {
  Box, Card, Typography, Chip, Button, IconButton, Dialog, DialogTitle,
  DialogContent, DialogActions, TextField, Alert, CircularProgress, Tooltip,
  ToggleButtonGroup, ToggleButton, Divider, Avatar,
} from '@mui/material';
import {
  Inbox, CheckCircle, Cancel, Visibility, Refresh, Search,
  Warning, LocationOn, AccessTime, PhotoCamera, Shield,
} from '@mui/icons-material';
import api from '../../services/api';

const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000/api';
const UPLOAD_BASE = API_URL.replace('/api', '');

const SEVERITY_COLORS = {
  CRITICAL: { bg: '#FEE2E2', color: '#991B1B' },
  HIGH: { bg: '#FED7AA', color: '#9A3412' },
  MEDIUM: { bg: '#FEF3C7', color: '#92400E' },
  LOW: { bg: '#D1FAE5', color: '#065F46' },
};

const STATUS_COLORS = {
  pending: { bg: '#FED7AA', color: '#9A3412', label: 'Sugaya' },
  assigned: { bg: '#DBEAFE', color: '#1E3A8A', label: 'La Qaaday' },
  investigating: { bg: '#EDE9FE', color: '#5B21B6', label: 'Baadhitaan' },
  resolved: { bg: '#D1FAE5', color: '#065F46', label: 'La Xaliyay' },
  disputed: { bg: '#FEE2E2', color: '#991B1B', label: 'Khilaaf' },
  rejected: { bg: '#F3F4F6', color: '#374151', label: 'La Diiday' },
};

const IncomingPublicReportsPage = () => {
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('pending');
  const [selected, setSelected] = useState(null);
  const [feedback, setFeedback] = useState(null);

  const [rejectDialog, setRejectDialog] = useState({ open: false, report: null, reason: '' });
  const [resolveDialog, setResolveDialog] = useState({ open: false, report: null, notes: '' });

  const fetchReports = async () => {
    setLoading(true);
    try {
      const params = filter !== 'all' ? { status: filter } : {};
      const res = await api.get('/civilian-reports', { params });
      setReports(res.data.reports || []);
    } catch (err) {
      setFeedback({ severity: 'error', text: 'Failed to load reports.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReports();
  }, [filter]); // eslint-disable-line

  const handleAccept = async (report) => {
    if (!window.confirm(`Accept and assign yourself to ${report.submission_code}?`)) return;
    try {
      await api.post(`/civilian-reports/${report.id}/accept`);
      setFeedback({ severity: 'success', text: 'Report accepted.' });
      setSelected(null);
      fetchReports();
    } catch (err) {
      setFeedback({ severity: 'error', text: err.response?.data?.message || 'Failed.' });
    }
  };

  const handleReject = async () => {
    try {
      await api.post(`/civilian-reports/${rejectDialog.report.id}/reject`, {
        reason: rejectDialog.reason,
      });
      setFeedback({ severity: 'success', text: 'Report rejected.' });
      setRejectDialog({ open: false, report: null, reason: '' });
      setSelected(null);
      fetchReports();
    } catch (err) {
      setFeedback({ severity: 'error', text: err.response?.data?.message || 'Failed.' });
    }
  };

  const handleResolve = async () => {
    try {
      await api.post(`/civilian-reports/${resolveDialog.report.id}/resolve`, {
        notes: resolveDialog.notes,
      });
      setFeedback({ severity: 'success', text: 'Report resolved. Civilian notified.' });
      setResolveDialog({ open: false, report: null, notes: '' });
      setSelected(null);
      fetchReports();
    } catch (err) {
      setFeedback({ severity: 'error', text: err.response?.data?.message || 'Failed.' });
    }
  };

  return (
    <Box>
      {/* Header */}
      <Box sx={{ mb: 3, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <Box>
          <Typography variant="h5" sx={{ fontWeight: 500, display: 'flex', alignItems: 'center', gap: 1 }}>
            <Inbox sx={{ color: '#1B3A6B' }} />
            Incoming Public Reports
          </Typography>
          <Typography variant="caption" color="text.secondary" sx={{ letterSpacing: 1, textTransform: 'uppercase' }}>
            Reports from civilians · {reports.length} {filter}
          </Typography>
        </Box>
        <IconButton onClick={fetchReports}><Refresh /></IconButton>
      </Box>

      {feedback && (
        <Alert severity={feedback.severity} sx={{ mb: 2 }} onClose={() => setFeedback(null)}>
          {feedback.text}
        </Alert>
      )}

      <Card sx={{ p: 2, mb: 2 }}>
        <ToggleButtonGroup exclusive size="small" value={filter} onChange={(e, v) => v && setFilter(v)}>
          <ToggleButton value="pending">Pending</ToggleButton>
          <ToggleButton value="assigned">Assigned</ToggleButton>
          <ToggleButton value="investigating">Investigating</ToggleButton>
          <ToggleButton value="resolved">Resolved</ToggleButton>
          <ToggleButton value="disputed">Disputed</ToggleButton>
          <ToggleButton value="all">All</ToggleButton>
        </ToggleButtonGroup>
      </Card>

      {loading ? (
        <Box sx={{ textAlign: 'center', py: 4 }}><CircularProgress /></Box>
      ) : reports.length === 0 ? (
        <Card sx={{ p: 4, textAlign: 'center', color: 'text.secondary' }}>
          <Inbox sx={{ fontSize: 48, opacity: 0.3, mb: 1 }} />
          <Typography>No {filter} reports.</Typography>
        </Card>
      ) : (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
          {reports.map(r => {
            const sev = SEVERITY_COLORS[r.severity] || SEVERITY_COLORS.MEDIUM;
            const status = STATUS_COLORS[r.status] || STATUS_COLORS.pending;
            return (
              <Card key={r.id} sx={{ p: 2, borderLeft: `4px solid ${sev.color}`, '&:hover': { boxShadow: 3 } }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
                  <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                    <Chip label={r.severity} size="small" sx={{ bgcolor: sev.bg, color: sev.color, fontWeight: 600, fontSize: 10, height: 20 }} />
                    <Chip label={status.label} size="small" sx={{ bgcolor: status.bg, color: status.color, fontSize: 10, height: 20 }} />
                    <Typography sx={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 11, color: 'text.secondary' }}>
                      {r.submission_code}
                    </Typography>
                  </Box>
                  <Typography sx={{ fontSize: 11, color: 'text.disabled' }}>
                    <AccessTime sx={{ fontSize: 12, verticalAlign: 'middle' }} /> {new Date(r.created_at).toLocaleString('en-GB')}
                  </Typography>
                </Box>

                <Typography sx={{ fontSize: 14, fontWeight: 600, mb: 0.5 }}>
                  {r.crime_type}
                </Typography>

                <Typography sx={{ fontSize: 12, color: 'text.secondary', mb: 1, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                  {r.description}
                </Typography>

                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mt: 1 }}>
                  <Box sx={{ display: 'flex', gap: 2, fontSize: 11, color: 'text.secondary' }}>
                    <span><LocationOn sx={{ fontSize: 12, verticalAlign: 'middle' }} /> {r.district_name}{r.sector ? ` · ${r.sector}` : ''}</span>
                    <span><Shield sx={{ fontSize: 12, verticalAlign: 'middle' }} /> Anonymous citizen</span>
                    {r.photo_path && <span><PhotoCamera sx={{ fontSize: 12, verticalAlign: 'middle' }} /> Photo</span>}
                  </Box>
                  <Box sx={{ display: 'flex', gap: 1 }}>
                    <Tooltip title="View details">
                      <IconButton size="small" onClick={() => setSelected(r)}>
                        <Visibility sx={{ fontSize: 18 }} />
                      </IconButton>
                    </Tooltip>
                    {r.status === 'pending' && (
                      <>
                        <Button size="small" variant="contained" startIcon={<CheckCircle />}
                          onClick={() => handleAccept(r)} sx={{ bgcolor: '#16A34A', '&:hover': { bgcolor: '#15803D' } }}>
                          Accept
                        </Button>
                        <Button size="small" variant="outlined" color="error" startIcon={<Cancel />}
                          onClick={() => setRejectDialog({ open: true, report: r, reason: '' })}>
                          Reject
                        </Button>
                      </>
                    )}
                    {(r.status === 'assigned' || r.status === 'investigating' || r.status === 'disputed') && (
                      <Button size="small" variant="contained" startIcon={<CheckCircle />}
                        onClick={() => setResolveDialog({ open: true, report: r, notes: '' })}
                        sx={{ bgcolor: '#1B3A6B' }}>
                        Mark Resolved
                      </Button>
                    )}
                  </Box>
                </Box>
              </Card>
            );
          })}
        </Box>
      )}

      {/* Detail Dialog */}
      <Dialog open={!!selected} onClose={() => setSelected(null)} maxWidth="md" fullWidth>
        {selected && (
          <>
            <DialogTitle>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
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
                  <Typography sx={{ fontSize: 10, letterSpacing: 1, color: 'text.secondary' }}>STATUS</Typography>
                  <Chip label={STATUS_COLORS[selected.status]?.label} size="small" sx={{ mt: 0.5 }} />
                </Box>
                <Box>
                  <Typography sx={{ fontSize: 10, letterSpacing: 1, color: 'text.secondary' }}>DISTRICT</Typography>
                  <Typography sx={{ fontSize: 13 }}>{selected.district_name}</Typography>
                </Box>
                <Box>
                  <Typography sx={{ fontSize: 10, letterSpacing: 1, color: 'text.secondary' }}>SECTOR</Typography>
                  <Typography sx={{ fontSize: 13 }}>{selected.sector || '—'}</Typography>
                </Box>
                <Box>
                  <Typography sx={{ fontSize: 10, letterSpacing: 1, color: 'text.secondary' }}>REPORTER</Typography>
                  <Typography sx={{ fontSize: 13 }}>{selected.full_name}</Typography>
                </Box>
                <Box>
                  <Typography sx={{ fontSize: 10, letterSpacing: 1, color: 'text.secondary' }}>SUBMITTED</Typography>
                  <Typography sx={{ fontSize: 13 }}>{new Date(selected.created_at).toLocaleString('en-GB')}</Typography>
                </Box>
              </Box>

              <Divider sx={{ my: 2 }} />

              <Typography sx={{ fontSize: 10, letterSpacing: 1, color: 'text.secondary', mb: 0.5 }}>DESCRIPTION</Typography>
              <Typography sx={{ fontSize: 13, mb: 2, whiteSpace: 'pre-wrap' }}>{selected.description}</Typography>

              {selected.photo_path && (
                <>
                  <Typography sx={{ fontSize: 10, letterSpacing: 1, color: 'text.secondary', mb: 0.5 }}>PHOTO EVIDENCE</Typography>
                  <Box sx={{ mb: 2 }}>
                    <img src={`${UPLOAD_BASE}${selected.photo_path}`} alt="evidence"
                      style={{ maxWidth: '100%', maxHeight: 400, borderRadius: 4 }} />
                  </Box>
                </>
              )}

              <Typography sx={{ fontSize: 10, letterSpacing: 1, color: 'text.secondary', mb: 0.5 }}>LOCATION</Typography>
              <Typography sx={{ fontSize: 12, fontFamily: 'monospace' }}>
                {parseFloat(selected.latitude).toFixed(6)}, {parseFloat(selected.longitude).toFixed(6)}
              </Typography>
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setSelected(null)}>Close</Button>
              {selected.status === 'pending' && (
                <>
                  <Button color="error" onClick={() => setRejectDialog({ open: true, report: selected, reason: '' })}>
                    Reject
                  </Button>
                  <Button variant="contained" onClick={() => handleAccept(selected)} sx={{ bgcolor: '#16A34A' }}>
                    Accept
                  </Button>
                </>
              )}
            </DialogActions>
          </>
        )}
      </Dialog>

      {/* Reject Dialog */}
      <Dialog open={rejectDialog.open} onClose={() => setRejectDialog({ open: false, report: null, reason: '' })} maxWidth="xs" fullWidth>
        <DialogTitle>Reject Report</DialogTitle>
        <DialogContent>
          <Typography sx={{ mb: 2, fontSize: 13 }}>
            Why are you rejecting <strong>{rejectDialog.report?.submission_code}</strong>?
          </Typography>
          <TextField fullWidth multiline rows={3} size="small" autoFocus
            value={rejectDialog.reason}
            onChange={(e) => setRejectDialog({ ...rejectDialog, reason: e.target.value })}
            placeholder="Reason (spam, false report, duplicate, etc)..." />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setRejectDialog({ open: false, report: null, reason: '' })}>Cancel</Button>
          <Button variant="contained" color="error" onClick={handleReject}>Reject</Button>
        </DialogActions>
      </Dialog>

      {/* Resolve Dialog */}
      <Dialog open={resolveDialog.open} onClose={() => setResolveDialog({ open: false, report: null, notes: '' })} maxWidth="xs" fullWidth>
        <DialogTitle>Mark as Resolved</DialogTitle>
        <DialogContent>
          <Typography sx={{ mb: 2, fontSize: 13 }}>
            Marking <strong>{resolveDialog.report?.submission_code}</strong> as resolved. Civilian will be notified.
          </Typography>
          <TextField fullWidth multiline rows={3} size="small" autoFocus
            value={resolveDialog.notes}
            onChange={(e) => setResolveDialog({ ...resolveDialog, notes: e.target.value })}
            placeholder="Notes (action taken, outcome)..." />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setResolveDialog({ open: false, report: null, notes: '' })}>Cancel</Button>
          <Button variant="contained" onClick={handleResolve}>Mark Resolved</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default IncomingPublicReportsPage;
