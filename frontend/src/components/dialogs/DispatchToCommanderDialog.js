import React, { useState, useEffect } from 'react';
import {
  Dialog, DialogTitle, DialogContent, DialogActions, Button, TextField,
  FormControl, InputLabel, Select, MenuItem, Box, Typography, Chip,
  Alert, CircularProgress, Divider,
} from '@mui/material';
import { Send, Star, Schedule, Warning } from '@mui/icons-material';
import api from '../../services/api';

const SEVERITY_DEADLINES = { P1: 5, P2: 10, P3: 20, P4: 30 };
const SEVERITY_OPTIONS = [
  { p: 'P1', label: 'CRITICAL', desc: 'Life threatening · Urgent', color: '#DC2626' },
  { p: 'P2', label: 'HIGH', desc: 'Serious crime', color: '#D97706' },
  { p: 'P3', label: 'MEDIUM', desc: 'No immediate danger', color: '#CA8A04' },
  { p: 'P4', label: 'LOW', desc: 'Minor / info only', color: '#16A34A' },
];

// Accept either P1-P4 or CRITICAL/HIGH/MEDIUM/LOW and normalize to a P-value.
const SEVERITY_WORD_TO_P = { CRITICAL: 'P1', HIGH: 'P2', MEDIUM: 'P3', LOW: 'P4' };
const normalizeP = (sev) => {
  if (!sev) return 'P3';
  const s = String(sev).toUpperCase();
  if (['P1', 'P2', 'P3', 'P4'].includes(s)) return s;
  return SEVERITY_WORD_TO_P[s] || 'P3';
};

const DispatchToCommanderDialog = ({ open, onClose, report, onSuccess, isReassignment, previousAssignmentId }) => {
  const [commanders, setCommanders] = useState([]);
  const [selected, setSelected] = useState('');
  const [notes, setNotes] = useState('');
  const [severityP, setSeverityP] = useState('P3');
  const [loading, setLoading] = useState(false);
  const [dispatching, setDispatching] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (open && report?.district_id) {
      setLoading(true);
      setError(null);
      setSeverityP(normalizeP(report?.severity));
      api.get(`/commander/available-commanders/${report.district_id}`)
        .then(res => {
          setCommanders(res.data.commanders || []);
        })
        .catch(err => {
          setError(err.response?.data?.message || 'Failed to load commanders.');
        })
        .finally(() => setLoading(false));
    } else {
      setSelected('');
      setNotes('');
      setError(null);
    }
  }, [open, report]);

  const handleDispatch = async () => {
    if (!selected) {
      setError('Please select a commander.');
      return;
    }
    setDispatching(true);
    try {
      let crimeReportId = report.id;
      // Not-yet-accepted civilian report: create the official record now, so
      // nothing is committed if the officer cancels before this point.
      if (report.civilianReportId) {
        const acc = await api.post(`/civilian-reports/${report.civilianReportId}/accept`, {
          severity: severityP, // pass the confirmed P-severity (defaults to AI value)
        });
        crimeReportId = acc.data.crime_report_id;
      }
      const res = await api.post('/commander/dispatch', {
        crime_report_id: crimeReportId,
        commander_id: selected,
        notes,
        severity: severityP,
        is_reassignment: isReassignment || false,
        previous_assignment_id: previousAssignmentId || null,
      });
      onSuccess && onSuccess(res.data);
      onClose();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to dispatch.');
    } finally {
      setDispatching(false);
    }
  };

  const deadline = SEVERITY_DEADLINES[severityP] || 30;

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <Star sx={{ color: '#C9A961' }} />
          {isReassignment ? 'Reassign to Commander' : 'Dispatch to Commander'}
        </Box>
      </DialogTitle>
      <DialogContent>
        {report && (
          <>
            <Box sx={{ mb: 2, p: 1.5, bgcolor: 'action.hover', borderRadius: 1 }}>
              <Typography sx={{ fontSize: 11, color: 'text.secondary' }}>REPORT</Typography>
              <Typography sx={{ fontSize: 13, fontWeight: 600 }}>
                {report.report_code || report.crime_type} · {report.severity}
              </Typography>
              <Box sx={{ display: 'flex', gap: 2, mt: 0.5, fontSize: 11, color: 'text.secondary' }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                  <Schedule sx={{ fontSize: 14 }} />
                  Response deadline: <strong>{deadline} min</strong>
                </Box>
              </Box>
            </Box>

            <Box sx={{ mb: 2, p: 1.2, borderRadius: 1, bgcolor: 'action.hover',
              display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
              <Typography sx={{ fontSize: 11, color: 'text.secondary' }}>
                🤖 Heerka khatarta (AI):
              </Typography>
              {(() => {
                const o = SEVERITY_OPTIONS.find(x => x.p === severityP) || SEVERITY_OPTIONS[2];
                return (
                  <Chip size="small" label={`${o.p} · ${o.label}`}
                    sx={{ bgcolor: o.color, color: '#fff', fontWeight: 700, fontSize: 11 }} />
                );
              })()}
              <Typography sx={{ fontSize: 11, color: 'text.secondary' }}>
                · si toos ah ayaa loo go'aamiyay
              </Typography>
            </Box>

            {isReassignment && (
              <Alert severity="warning" sx={{ mb: 2 }} icon={<Warning />}>
                Civilian disputed the previous resolution. Choose a commander to reassign — same or different.
              </Alert>
            )}

            {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

            {loading ? (
              <Box sx={{ textAlign: 'center', py: 2 }}><CircularProgress size={24} /></Box>
            ) : commanders.length === 0 ? (
              <Alert severity="info">No commanders available in this district.</Alert>
            ) : (
              <>
                <FormControl fullWidth size="small" sx={{ mb: 2 }}>
                  <InputLabel>Select Commander *</InputLabel>
                  <Select
                    value={selected}
                    label="Select Commander *"
                    onChange={(e) => setSelected(e.target.value)}
                  >
                    {commanders.map(c => (
                      <MenuItem key={c.id} value={c.id} disabled={!c.is_available}>
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', width: '100%', alignItems: 'center' }}>
                          <Box>
                            <Typography sx={{ fontSize: 13, fontWeight: 500 }}>
                              {c.rank} {c.full_name}
                            </Typography>
                            <Typography sx={{ fontSize: 10, color: 'text.secondary' }}>
                              {c.service_id} · {c.active_assignments} active
                            </Typography>
                          </Box>
                          <Chip
                            label={c.is_available ? 'ON DUTY' : 'OFF DUTY'}
                            size="small"
                            sx={{
                              bgcolor: c.is_available ? '#D1FAE5' : '#F3F4F6',
                              color: c.is_available ? '#065F46' : '#6B7280',
                              fontSize: 9, height: 18, ml: 1,
                            }}
                          />
                        </Box>
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>

                <TextField
                  label="Dispatch Notes (optional)" fullWidth multiline rows={3} size="small"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Briefing notes, urgency, special instructions..."
                />
              </>
            )}
          </>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={dispatching}>Cancel</Button>
        <Button
          variant="contained" startIcon={<Send />}
          onClick={handleDispatch}
          disabled={dispatching || !selected || loading}
          sx={{ bgcolor: '#1B3A6B' }}
        >
          {dispatching ? 'Dispatching...' : (isReassignment ? 'Reassign' : 'Dispatch')}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default DispatchToCommanderDialog;
