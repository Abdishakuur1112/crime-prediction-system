import React, { useState, useEffect } from 'react';
import {
  Box, Card, Typography, Button, Switch, FormControlLabel, Chip, Dialog,
  DialogTitle, DialogContent, DialogActions, TextField, Alert, CircularProgress,
  Grid, IconButton,
} from '@mui/material';
import {
  CheckCircle, Timer, LocationOn, Star, Search, Done, HourglassEmpty,
} from '@mui/icons-material';
import api from '../../services/api';
import { getSocket } from '../../services/socket';

const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000/api';
const UPLOAD_BASE = API_URL.replace('/api', '');

const SPF_NAVY = '#1B3A6B';
const SPF_GOLD = '#C9A961';

const SEVERITY_COLORS = {
  P1: { bg: '#FEE2E2', color: '#991B1B', label: 'CRITICAL' },
  P2: { bg: '#FED7AA', color: '#9A3412', label: 'HIGH' },
  P3: { bg: '#FEF3C7', color: '#92400E', label: 'MEDIUM' },
  P4: { bg: '#D1FAE5', color: '#065F46', label: 'LOW' },
};

const STATUS_COLORS = {
  dispatched: { bg: '#FED7AA', color: '#9A3412', label: 'Awaiting Investigation' },
  acknowledged: { bg: '#DBEAFE', color: '#1E3A8A', label: 'Under Investigation' },
  in_progress: { bg: '#EDE9FE', color: '#5B21B6', label: 'Under Investigation' },
  completed: { bg: '#D1FAE5', color: '#065F46', label: 'Resolved' },
  timed_out: { bg: '#FEE2E2', color: '#991B1B', label: 'Timed Out' },
  reassigned: { bg: '#F3F4F6', color: '#374151', label: 'Reassigned' },
};

const formatDuration = (seconds) => {
  if (!seconds) return '—';
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
};

const AssignmentTimer = ({ deadlineMinutes, dispatchedAt }) => {
  const [remaining, setRemaining] = useState(0);
  useEffect(() => {
    const update = () => {
      const t = new Date(dispatchedAt).getTime() + deadlineMinutes * 60 * 1000;
      setRemaining(Math.max(0, Math.floor((t - Date.now()) / 1000)));
    };
    update();
    const interval = setInterval(update, 1000);
    return () => clearInterval(interval);
  }, [deadlineMinutes, dispatchedAt]);

  const isUrgent = remaining < 60;
  const isCritical = remaining < 30;
  return (
    <Box sx={{
      display: 'flex', alignItems: 'center', gap: 1,
      bgcolor: isCritical ? '#FEE2E2' : isUrgent ? '#FED7AA' : '#FEF3C7',
      color: isCritical ? '#991B1B' : isUrgent ? '#9A3412' : '#92400E',
      px: 1.5, py: 0.5, borderRadius: 1, fontWeight: 600,
    }}>
      <Timer sx={{ fontSize: 16 }} />
      <Typography sx={{ fontSize: 13, fontWeight: 700, fontFamily: 'JetBrains Mono, monospace' }}>
        {remaining > 0 ? formatDuration(remaining) : 'OVERDUE'}
      </Typography>
    </Box>
  );
};

const CommanderDashboard = () => {
  const [assignments, setAssignments] = useState([]);
  const [performance, setPerformance] = useState(null);
  const [isAvailable, setIsAvailable] = useState(true);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState(null);
  const [completeDialog, setCompleteDialog] = useState({ open: false, assignment: null, notes: '' });
  const [uploadingId, setUploadingId] = useState(null);
  const [evidenceDialog, setEvidenceDialog] = useState({ open: false, assignment: null, files: [] });
  const [existingEvidence, setExistingEvidence] = useState([]);

  const classifyKind = (f) => {
    const m = f.type || '';
    if (m.startsWith('image/')) return 'image';
    if (m.startsWith('video/')) return 'video';
    if (m.startsWith('audio/')) return 'audio';
    return 'document';
  };

  const addEvidenceFiles = (fileList) => {
    const incoming = Array.from(fileList || []);
    setEvidenceDialog(prev => {
      const next = [...prev.files];
      for (const f of incoming) {
        if (next.length >= 6) break;
        if (f.size > 25 * 1024 * 1024) continue;
        const kind = classifyKind(f);
        next.push({ file: f, kind, preview: (kind === 'image' || kind === 'video') ? URL.createObjectURL(f) : null });
      }
      return { ...prev, files: next };
    });
  };

  const openEvidenceDialog = async (assignment) => {
    setEvidenceDialog({ open: true, assignment, files: [] });
    setExistingEvidence([]);
    try {
      const res = await api.get(`/reports/${assignment.crime_report_id}/evidence`);
      setExistingEvidence(res.data.evidence || []);
    } catch {
      setExistingEvidence([]);
    }
  };

  const handleRemoveExisting = async (evidenceId) => {
    const assignment = evidenceDialog.assignment;
    if (!assignment) return;
    try {
      await api.delete(`/commander/cases/${assignment.crime_report_id}/evidence/${evidenceId}`);
      setExistingEvidence(prev => prev.filter(ev => ev.id !== evidenceId));
      setFeedback({ severity: 'success', text: 'Evidence removed.' });
    } catch (err) {
      setFeedback({ severity: 'error', text: err.response?.data?.message || 'Failed to remove evidence.' });
    }
  };

  const handleEvidenceUpload = async () => {
    const { assignment, files } = evidenceDialog;
    if (!assignment || files.length === 0) return;
    setUploadingId(assignment.id);
    try {
      const fd = new FormData();
      files.forEach(ev => fd.append('evidence', ev.file));
      const res = await api.post(`/commander/cases/${assignment.crime_report_id}/evidence`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setFeedback({ severity: 'success', text: res.data.message || 'Evidence uploaded. Officer notified.' });
      setEvidenceDialog({ open: false, assignment: null, files: [] });
    } catch (err) {
      setFeedback({ severity: 'error', text: err.response?.data?.message || 'Upload failed.' });
    } finally {
      setUploadingId(null);
    }
  };

  const fetchAll = async () => {
    setLoading(true);
    try {
      const [a, p] = await Promise.all([
        api.get('/commander/my-assignments'),
        api.get('/commander/performance'),
      ]);
      setAssignments(a.data.assignments || []);
      setPerformance(p.data.performance);
    } catch (err) {
      setFeedback({ severity: 'error', text: 'Failed to load.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAll();
    const interval = setInterval(fetchAll, 15000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;
    const handler = (data) => {
      setFeedback({ severity: 'warning', text: data.message });
      fetchAll();
    };
    socket.on('commander_assignment', handler);
    return () => socket.off('commander_assignment', handler);
  }, []);

  const handleToggleDuty = async (e) => {
    const newVal = e.target.checked;
    setIsAvailable(newVal);
    try {
      const res = await api.post('/commander/toggle-availability', { is_available: newVal });
      setFeedback({ severity: 'success', text: res.data.message });
    } catch (err) {
      setIsAvailable(!newVal);
      setFeedback({ severity: 'error', text: 'Failed.' });
    }
  };

  const handleStartInvestigation = async (id) => {
    try {
      await api.post(`/commander/assignments/${id}/acknowledge`);
      setFeedback({ severity: 'success', text: 'Investigation started. Officer notified.' });
      fetchAll();
    } catch (err) {
      setFeedback({ severity: 'error', text: err.response?.data?.message || 'Failed.' });
    }
  };

  const handleReferBack = async (id) => {
    try {
      const res = await api.post(`/commander/assignments/${id}/refer-back`, {});
      setFeedback({ severity: 'success', text: res.data.message });
      fetchAll();
    } catch (err) {
      setFeedback({ severity: 'error', text: err.response?.data?.message || 'Failed.' });
    }
  };

  const handleComplete = async () => {
    if (!completeDialog.notes || completeDialog.notes.trim().length < 5) {
      setFeedback({ severity: 'warning', text: 'Please provide completion notes (min 5 chars).' });
      return;
    }
    try {
      await api.post(`/commander/assignments/${completeDialog.assignment.id}/complete`, {
        completion_notes: completeDialog.notes,
      });
      setFeedback({ severity: 'success', text: 'Case resolved. Civilian notified automatically.' });
      setCompleteDialog({ open: false, assignment: null, notes: '' });
      fetchAll();
    } catch (err) {
      setFeedback({ severity: 'error', text: err.response?.data?.message || 'Failed.' });
    }
  };

  const activeAssignments = assignments.filter(a =>
    ['dispatched', 'acknowledged', 'in_progress'].includes(a.status));
  const completedAssignments = assignments.filter(a => a.status === 'completed');

  if (loading) return <Box sx={{ textAlign: 'center', p: 4 }}><CircularProgress /></Box>;

  return (
    <Box>
      <Box sx={{ mb: 3, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <Box>
          <Typography variant="h5" sx={{ fontWeight: 500, display: 'flex', alignItems: 'center', gap: 1 }}>
            <Star sx={{ color: SPF_GOLD }} />
            Commander Dashboard
          </Typography>
          <Typography variant="caption" color="text.secondary" sx={{ letterSpacing: 1, textTransform: 'uppercase' }}>
            Active assignments: {activeAssignments.length}
          </Typography>
        </Box>
        <Card sx={{ p: 1.5, display: 'flex', alignItems: 'center', gap: 1.5 }}>
          <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: isAvailable ? '#22C55E' : '#9CA3AF' }} />
          <FormControlLabel
            control={<Switch checked={isAvailable} onChange={handleToggleDuty} color="success" />}
            label={<Typography sx={{ fontSize: 13, fontWeight: 600 }}>{isAvailable ? 'ON DUTY' : 'OFF DUTY'}</Typography>}
          />
        </Card>
      </Box>

      {feedback && <Alert severity={feedback.severity} sx={{ mb: 2 }} onClose={() => setFeedback(null)}>{feedback.text}</Alert>}

      {performance && (
        <Grid container spacing={2} sx={{ mb: 3 }}>
          <Grid item xs={6} md={3}><Card sx={{ p: 2 }}>
            <Typography sx={{ fontSize: 10, letterSpacing: 1, color: 'text.secondary' }}>TOTAL</Typography>
            <Typography variant="h4" sx={{ fontWeight: 600 }}>{performance.total_assignments || 0}</Typography>
          </Card></Grid>
          <Grid item xs={6} md={3}><Card sx={{ p: 2, borderLeft: '4px solid #16A34A' }}>
            <Typography sx={{ fontSize: 10, letterSpacing: 1, color: 'text.secondary' }}>RESOLVED</Typography>
            <Typography variant="h4" sx={{ fontWeight: 600, color: '#16A34A' }}>{performance.completed || 0}</Typography>
          </Card></Grid>
          <Grid item xs={6} md={3}><Card sx={{ p: 2, borderLeft: '4px solid #5B21B6' }}>
            <Typography sx={{ fontSize: 10, letterSpacing: 1, color: 'text.secondary' }}>INVESTIGATING</Typography>
            <Typography variant="h4" sx={{ fontWeight: 600, color: '#5B21B6' }}>{performance.active || 0}</Typography>
          </Card></Grid>
          <Grid item xs={6} md={3}><Card sx={{ p: 2, borderLeft: '4px solid #DC2626' }}>
            <Typography sx={{ fontSize: 10, letterSpacing: 1, color: 'text.secondary' }}>TIMED OUT</Typography>
            <Typography variant="h4" sx={{ fontWeight: 600, color: '#DC2626' }}>{performance.timed_out || 0}</Typography>
          </Card></Grid>
        </Grid>
      )}

      <Typography sx={{ fontSize: 12, letterSpacing: 1.5, textTransform: 'uppercase', color: 'text.secondary', mb: 1 }}>
        Active Cases
      </Typography>
      {activeAssignments.length === 0 ? (
        <Card sx={{ p: 4, textAlign: 'center', color: 'text.secondary', mb: 3 }}>
          <CheckCircle sx={{ fontSize: 36, opacity: 0.3, mb: 1 }} />
          <Typography>No active cases. {isAvailable ? "You're ON DUTY and ready." : 'Toggle ON DUTY to receive.'}</Typography>
        </Card>
      ) : (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, mb: 3 }}>
          {activeAssignments.map(a => {
            const sev = SEVERITY_COLORS[a.severity_at_dispatch] || SEVERITY_COLORS.P3;
            const status = STATUS_COLORS[a.status];
            const isPending = a.status === 'dispatched';
            return (
              <Card key={a.id} sx={{ p: 2, borderLeft: `4px solid ${sev.color}` }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 1 }}>
                  <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
                    <Chip label={sev.label} size="small" sx={{ bgcolor: sev.bg, color: sev.color, fontWeight: 700, fontSize: 10, height: 22 }} />
                    <Chip label={status.label} size="small" sx={{ bgcolor: status.bg, color: status.color, fontSize: 10, height: 22 }} />
                    {a.is_reassignment && <Chip label="REASSIGNED" size="small" sx={{ bgcolor: '#FECACA', color: '#991B1B', fontSize: 9, height: 20 }} />}
                    <Typography sx={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 11, color: 'text.secondary' }}>
                      {a.report_code}
                    </Typography>
                  </Box>
                  {isPending && (
                    <AssignmentTimer
                      deadlineMinutes={a.response_deadline_minutes}
                      dispatchedAt={a.dispatched_at}
                    />
                  )}
                </Box>

                <Typography sx={{ fontSize: 15, fontWeight: 600, mb: 0.5 }}>{a.crime_type_text}</Typography>
                <Typography sx={{ fontSize: 12, color: 'text.secondary', mb: 1.5 }}>{a.description}</Typography>

                <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', fontSize: 11, color: 'text.secondary', mb: 1.5 }}>
                  <span><LocationOn sx={{ fontSize: 12, verticalAlign: 'middle' }} /> {a.district_name}{a.sector ? ` · ${a.sector}` : ''}</span>
                  <span>Dispatched by: {a.dispatched_by_name}</span>
                  <span>Deadline: {a.response_deadline_minutes} min</span>
                </Box>

                {a.dispatch_notes && (
                  <Box sx={{ bgcolor: 'action.hover', p: 1, borderRadius: 0.5, mb: 1.5, borderLeft: '3px solid #C9A961' }}>
                    <Typography sx={{ fontSize: 11, fontStyle: 'italic' }}>"{a.dispatch_notes}"</Typography>
                  </Box>
                )}

                <Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end' }}>
                  <Button variant="outlined" size="small" color="warning"
                    onClick={() => handleReferBack(a.id)}>
                    Refer back
                  </Button>
                  {isPending && (
                    <Button variant="contained" size="small" startIcon={<Search />}
                      onClick={() => handleStartInvestigation(a.id)}
                      sx={{ bgcolor: SPF_NAVY }}>
                      Start Investigation
                    </Button>
                  )}
                  {a.status === 'in_progress' && (
                    <Button variant="outlined" size="small"
                      onClick={() => openEvidenceDialog(a)}>
                      📎 Add evidence
                    </Button>
                  )}
                  {(a.status === 'acknowledged' || a.status === 'in_progress') && (
                    <Button variant="contained" size="small" startIcon={<Done />}
                      onClick={() => setCompleteDialog({ open: true, assignment: a, notes: '' })}
                      sx={{ bgcolor: '#16A34A' }}>
                      Submit report
                    </Button>
                  )}
                </Box>
              </Card>
            );
          })}
        </Box>
      )}

      {completedAssignments.length > 0 && (
        <>
          <Typography sx={{ fontSize: 12, letterSpacing: 1.5, textTransform: 'uppercase', color: 'text.secondary', mb: 1, mt: 3 }}>
            Recently Resolved
          </Typography>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, mb: 3 }}>
            {completedAssignments.slice(0, 5).map(a => (
              <Card key={a.id} sx={{ p: 1.5, opacity: 0.7 }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                  <Typography sx={{ fontSize: 13 }}>
                    <CheckCircle sx={{ fontSize: 14, color: '#16A34A', verticalAlign: 'middle', mr: 0.5 }} />
                    {a.report_code} · {a.crime_type_text}
                  </Typography>
                  <Typography sx={{ fontSize: 11, color: 'text.secondary' }}>
                    {a.completed_at && new Date(a.completed_at).toLocaleString('en-GB')}
                  </Typography>
                </Box>
              </Card>
            ))}
          </Box>
        </>
      )}

      <Dialog open={completeDialog.open} onClose={() => setCompleteDialog({ open: false, assignment: null, notes: '' })} maxWidth="sm" fullWidth>
        <DialogTitle>Submit Investigation Report</DialogTitle>
        <DialogContent>
          <Typography sx={{ mb: 2 }}>
            Submitting your report for <strong>{completeDialog.assignment?.report_code}</strong> to the dispatching officer.
            The officer will review it (with your evidence) and close the case — the civilian is notified at closure.
          </Typography>
          <TextField
            label="Investigation Report *" fullWidth multiline rows={4} autoFocus
            value={completeDialog.notes}
            onChange={(e) => setCompleteDialog({ ...completeDialog, notes: e.target.value })}
            placeholder="Findings, what was done, outcome, any actions taken..."
            helperText="This will be visible to the officer and in the case audit trail."
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setCompleteDialog({ open: false, assignment: null, notes: '' })}>Cancel</Button>
          <Button variant="contained" onClick={handleComplete} sx={{ bgcolor: '#16A34A' }}>
            Submit to Officer
          </Button>
        </DialogActions>
      </Dialog>

      {/* === Add Evidence Dialog (preview before upload) === */}
      <Dialog open={evidenceDialog.open}
        onClose={() => uploadingId === null && setEvidenceDialog({ open: false, assignment: null, files: [] })}
        maxWidth="sm" fullWidth>
        <DialogTitle>
          📎 Add Evidence — {evidenceDialog.assignment?.report_code}
        </DialogTitle>
        <DialogContent>
          <Typography sx={{ fontSize: 13, color: 'text.secondary', mb: 2 }}>
            Photos, video, audio, or documents from the field. Max 6 files, 25MB each.
            The dispatching officer is notified on upload.
          </Typography>

          {existingEvidence.length > 0 && (
            <Box sx={{ mb: 2 }}>
              <Typography sx={{ fontSize: 10, letterSpacing: 0.5, textTransform: 'uppercase', color: 'text.secondary', mb: 0.8 }}>
                Previously uploaded ({existingEvidence.length})
              </Typography>
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                {existingEvidence.map(ev => (
                  <Box key={ev.id} sx={{ display: 'flex', alignItems: 'center', gap: 0.8, px: 1, py: 0.5, border: '1px solid rgba(0,0,0,0.12)', borderRadius: 1, maxWidth: 240 }}>
                    {ev.file_type === 'image' ? (
                      <img src={`${UPLOAD_BASE}${ev.file_path}`} alt=""
                        style={{ width: 34, height: 34, objectFit: 'cover', borderRadius: 4 }} />
                    ) : (
                      <span style={{ fontSize: 18 }}>{ev.file_type === 'video' ? '🎬' : ev.file_type === 'audio' ? '🎵' : '📄'}</span>
                    )}
                    <Typography sx={{ fontSize: 10, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {ev.original_name || ev.file_type}
                    </Typography>
                    <IconButton size="small" sx={{ p: 0.2, ml: 'auto' }} title="Remove"
                      disabled={uploadingId !== null}
                      onClick={() => handleRemoveExisting(ev.id)}>
                      ×
                    </IconButton>
                  </Box>
                ))}
              </Box>
            </Box>
          )}

          <Button variant="outlined" component="label" fullWidth sx={{ mb: 2, py: 1.2 }}
            disabled={evidenceDialog.files.length >= 6}>
            Choose files ({evidenceDialog.files.length}/6)
            <input type="file" hidden multiple
              accept="image/png,image/jpeg,image/webp,video/mp4,video/webm,video/quicktime,audio/mpeg,audio/wav,audio/ogg,audio/mp4,application/pdf,.doc,.docx"
              onChange={(e) => { addEvidenceFiles(e.target.files); e.target.value = ''; }} />
          </Button>

          {evidenceDialog.files.length === 0 ? (
            <Box sx={{ textAlign: 'center', py: 3, color: 'text.secondary', border: '1px dashed rgba(0,0,0,0.2)', borderRadius: 1 }}>
              <Typography sx={{ fontSize: 13 }}>No files selected yet.</Typography>
            </Box>
          ) : (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.2 }}>
              {evidenceDialog.files.map((ev, idx) => (
                <Box key={idx} sx={{ display: 'flex', alignItems: 'center', gap: 1.5, p: 1, border: '1px solid rgba(0,0,0,0.12)', borderRadius: 1 }}>
                  {ev.kind === 'image' && ev.preview && (
                    <img src={ev.preview} alt="" style={{ width: 64, height: 64, objectFit: 'cover', borderRadius: 6 }} />
                  )}
                  {ev.kind === 'video' && ev.preview && (
                    <video src={ev.preview} muted style={{ width: 64, height: 64, objectFit: 'cover', borderRadius: 6, background: '#000' }} />
                  )}
                  {(ev.kind === 'audio' || ev.kind === 'document') && (
                    <Box sx={{ width: 64, height: 64, borderRadius: 1.5, bgcolor: 'action.hover', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 26 }}>
                      {ev.kind === 'audio' ? '🎵' : '📄'}
                    </Box>
                  )}
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography sx={{ fontSize: 13, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {ev.file.name}
                    </Typography>
                    <Typography sx={{ fontSize: 11, color: 'text.secondary', textTransform: 'uppercase' }}>
                      {ev.kind} · {(ev.file.size / 1024 / 1024).toFixed(1)} MB
                    </Typography>
                  </Box>
                  <Button size="small" color="error" disabled={uploadingId !== null}
                    onClick={() => setEvidenceDialog(prev => ({ ...prev, files: prev.files.filter((_, i) => i !== idx) }))}>
                    Remove
                  </Button>
                </Box>
              ))}
            </Box>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button disabled={uploadingId !== null}
            onClick={() => setEvidenceDialog({ open: false, assignment: null, files: [] })}>
            Cancel
          </Button>
          <Button variant="contained" onClick={handleEvidenceUpload}
            disabled={evidenceDialog.files.length === 0 || uploadingId !== null}>
            {uploadingId !== null ? 'Uploading…' : `Upload ${evidenceDialog.files.length || ''} file${evidenceDialog.files.length === 1 ? '' : 's'}`}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default CommanderDashboard;
