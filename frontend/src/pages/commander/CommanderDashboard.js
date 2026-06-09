import React, { useState, useEffect } from 'react';
import {
  Box, Card, Typography, Button, Switch, FormControlLabel, Chip, Dialog,
  DialogTitle, DialogContent, DialogActions, TextField, Alert, CircularProgress,
  Grid,
} from '@mui/material';
import {
  CheckCircle, Timer, LocationOn, Star, Search, Done, HourglassEmpty,
} from '@mui/icons-material';
import api from '../../services/api';
import { getSocket } from '../../services/socket';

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
                  {(a.status === 'acknowledged' || a.status === 'in_progress') && (
                    <Button variant="contained" size="small" startIcon={<Done />}
                      onClick={() => setCompleteDialog({ open: true, assignment: a, notes: '' })}
                      sx={{ bgcolor: '#16A34A' }}>
                      Mark Resolved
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
        <DialogTitle>Mark Case Resolved</DialogTitle>
        <DialogContent>
          <Typography sx={{ mb: 2 }}>
            Marking <strong>{completeDialog.assignment?.report_code}</strong> as resolved.
            Civilian will be notified automatically and asked for feedback (satisfied/dispute).
          </Typography>
          <TextField
            label="Resolution Notes *" fullWidth multiline rows={4} autoFocus
            value={completeDialog.notes}
            onChange={(e) => setCompleteDialog({ ...completeDialog, notes: e.target.value })}
            placeholder="What was done, outcome, any actions taken..."
            helperText="This will be visible in the case audit trail."
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setCompleteDialog({ open: false, assignment: null, notes: '' })}>Cancel</Button>
          <Button variant="contained" onClick={handleComplete} sx={{ bgcolor: '#16A34A' }}>
            Resolve & Notify Civilian
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default CommanderDashboard;
