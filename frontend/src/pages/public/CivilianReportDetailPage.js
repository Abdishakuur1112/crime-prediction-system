// ============================================================
// CivilianReportDetailPage.js (v69) — /civilian/report/:code
// Portal report detail: header + milestone timeline + police
// messages + feedback (5-star). Theme-aware (dark/light).
// ============================================================

import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Box, Paper, Typography, Chip, CircularProgress, Alert, Button, Divider,
  Stack, Rating, TextField, Avatar, useTheme
} from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import RadioButtonUncheckedIcon from '@mui/icons-material/RadioButtonUnchecked';
import RadioButtonCheckedIcon from '@mui/icons-material/RadioButtonChecked';
import CancelIcon from '@mui/icons-material/Cancel';
import ShieldIcon from '@mui/icons-material/Shield';
import SendIcon from '@mui/icons-material/Send';
import { civilianAuthAPI, apiErrorMessage } from '../../services/civilianAuthApi';

function statusChip(status) {
  const s = (status || '').toLowerCase();
  if (s.includes('pend')) return { color: 'warning', label: 'Sugaya' };
  if (s.includes('resolv')) return { color: 'success', label: 'La xalliyay' };
  if (s.includes('reject')) return { color: 'error', label: 'La diiday' };
  if (s.includes('officer_closed') || s.includes('closed') || s.includes('transfer')) return { color: 'secondary', label: 'La wareejiyay' };
  if (s.includes('dispatch') || s.includes('assign')) return { color: 'info', label: 'Loo diray Commander' };
  if (s.includes('investigat') || s.includes('progress')) return { color: 'primary', label: 'Baaritaan socda' };
  return { color: 'default', label: status || 'Sugaya' };
}

function fmt(d) {
  if (!d) return null;
  try {
    return new Date(d).toLocaleString('en-GB', {
      day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
    });
  } catch { return d; }
}

export default function CivilianReportDetailPage() {
  const { code } = useParams();
  const navigate = useNavigate();
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Feedback
  const [rating, setRating] = useState(0);
  const [fbText, setFbText] = useState('');
  const [fbSubmitting, setFbSubmitting] = useState(false);
  const [fbMsg, setFbMsg] = useState({ type: '', text: '' });

  const load = async () => {
    try {
      const res = await civilianAuthAPI.trackReport(code);
      setData(res.data);
    } catch (err) {
      setError(apiErrorMessage(err, 'Warbixinta lama helin.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); /* eslint-disable-next-line */ }, [code]);

  const handleFeedback = async () => {
    setFbMsg({ type: '', text: '' });
    if (rating < 1) { setFbMsg({ type: 'error', text: 'Fadlan dooro xiddigaha (1-5).' }); return; }
    setFbSubmitting(true);
    try {
      await civilianAuthAPI.submitFeedback(code, { rating, text: fbText });
      setFbMsg({ type: 'success', text: 'Mahadsanid! Feedback-kaaga waa la helay. ⭐' });
      await load();
    } catch (err) {
      setFbMsg({ type: 'error', text: apiErrorMessage(err) });
    } finally {
      setFbSubmitting(false);
    }
  };

  if (loading) {
    return <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}><CircularProgress /></Box>;
  }
  if (error) {
    return (
      <Box>
        <Button startIcon={<ArrowBackIcon />} onClick={() => navigate('/civilian/my-reports')} sx={{ mb: 2 }}>
          Ku noqo
        </Button>
        <Alert severity="error">{error}</Alert>
      </Box>
    );
  }

  const { report, messages = [], timeline = [] } = data;
  const chip = statusChip(report.status);
  const isClosed = ['resolved', 'officer_closed'].includes((report.status || '').toLowerCase())
    || (report.status || '').toLowerCase().includes('closed');
  const alreadyRated = !!report.feedback_rating;

  return (
    <Box>
      <Button startIcon={<ArrowBackIcon />} onClick={() => navigate('/civilian/my-reports')} sx={{ mb: 2 }}>
        Warbixinnadayda
      </Button>

      {/* Header */}
      <Paper
        elevation={0}
        sx={{
          p: { xs: 2.5, md: 3.5 }, mb: 3, borderRadius: 3, color: 'white',
          background: 'linear-gradient(135deg, #0d1b2a 0%, #1b3a5c 100%)',
        }}
      >
        <Stack direction="row" justifyContent="space-between" alignItems="flex-start" flexWrap="wrap" useFlexGap>
          <Box>
            <Typography variant="caption" sx={{ opacity: 0.7, letterSpacing: 1 }}>SUBMISSION CODE</Typography>
            <Typography variant="h5" fontWeight={700} sx={{ fontFamily: 'monospace' }}>{report.submission_code}</Typography>
          </Box>
          <Chip label={chip.label} color={chip.color} sx={{ fontWeight: 700 }} />
        </Stack>
        <Divider sx={{ my: 2, borderColor: 'rgba(255,255,255,0.15)' }} />
        <Stack direction="row" spacing={4} flexWrap="wrap" useFlexGap>
          <Box><Typography variant="caption" sx={{ opacity: 0.7 }}>NOOCA</Typography><Typography fontWeight={600}>{report.crime_type}</Typography></Box>
          <Box><Typography variant="caption" sx={{ opacity: 0.7 }}>KHATAR</Typography><Typography fontWeight={600}>{report.severity}</Typography></Box>
          <Box><Typography variant="caption" sx={{ opacity: 0.7 }}>DAGMADA</Typography><Typography fontWeight={600}>{report.district_name || '—'}</Typography></Box>
          <Box><Typography variant="caption" sx={{ opacity: 0.7 }}>WAQTI</Typography><Typography fontWeight={600}>{fmt(report.created_at)}</Typography></Box>
        </Stack>
      </Paper>

      {/* Timeline */}
      <Paper elevation={2} sx={{ p: 3, mb: 3, borderRadius: 3 }}>
        <Typography variant="h6" fontWeight={700} sx={{ mb: 2 }}>Socodka Kiiska</Typography>
        <Stack spacing={0}>
          {timeline.map((step, i) => {
            const last = i === timeline.length - 1;
            let icon, iconColor;
            if (step.rejected) { icon = <CancelIcon />; iconColor = theme.palette.error.main; }
            else if (step.done) { icon = <CheckCircleIcon />; iconColor = theme.palette.success.main; }
            else if (step.current) { icon = <RadioButtonCheckedIcon />; iconColor = theme.palette.primary.main; }
            else { icon = <RadioButtonUncheckedIcon />; iconColor = theme.palette.text.disabled; }

            return (
              <Box key={step.key} sx={{ display: 'flex', gap: 2 }}>
                <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                  <Box sx={{ color: iconColor, display: 'flex' }}>{icon}</Box>
                  {!last && (
                    <Box sx={{
                      width: 2, flexGrow: 1, minHeight: 32,
                      bgcolor: step.done ? theme.palette.success.main : theme.palette.divider,
                    }} />
                  )}
                </Box>
                <Box sx={{ pb: last ? 0 : 2, pt: 0.2 }}>
                  <Typography fontWeight={step.current || step.done ? 700 : 500}
                    color={step.done || step.current || step.rejected ? 'text.primary' : 'text.disabled'}>
                    {step.label}
                  </Typography>
                  {step.at && <Typography variant="caption" color="text.secondary">{fmt(step.at)}</Typography>}
                  {step.current && <Typography variant="caption" color="primary" sx={{ display: 'block' }}>Halkan ayuu marayaa hadda</Typography>}
                </Box>
              </Box>
            );
          })}
        </Stack>
      </Paper>

      {/* Description */}
      {report.description && (
        <Paper elevation={2} sx={{ p: 3, mb: 3, borderRadius: 3 }}>
          <Typography variant="h6" fontWeight={700} sx={{ mb: 1 }}>Sharaxaad</Typography>
          <Typography color="text.secondary">{report.description}</Typography>
        </Paper>
      )}

      {/* Police messages */}
      {messages.length > 0 && (
        <Paper elevation={2} sx={{ p: 3, mb: 3, borderRadius: 3 }}>
          <Typography variant="h6" fontWeight={700} sx={{ mb: 2 }}>Fariimaha</Typography>
          <Stack spacing={2}>
            {messages.map((m) => {
              const police = m.sender_type === 'police';
              return (
                <Box key={m.id} sx={{ display: 'flex', gap: 1.5 }}>
                  <Avatar sx={{ width: 34, height: 34, bgcolor: police ? '#1b3a5c' : theme.palette.grey[500] }}>
                    {police ? <ShieldIcon fontSize="small" /> : (m.sender_name?.[0] || 'Y')}
                  </Avatar>
                  <Box sx={{
                    flexGrow: 1, p: 1.5, borderRadius: 2,
                    bgcolor: isDark ? 'rgba(255,255,255,0.05)' : '#f4f6f8',
                  }}>
                    <Stack direction="row" justifyContent="space-between">
                      <Typography variant="body2" fontWeight={700}>{police ? 'Crime Intelligence Platform' : 'Adiga'}</Typography>
                      <Typography variant="caption" color="text.secondary">{fmt(m.created_at)}</Typography>
                    </Stack>
                    <Typography variant="body2" sx={{ mt: 0.5 }}>{m.message}</Typography>
                  </Box>
                </Box>
              );
            })}
          </Stack>
        </Paper>
      )}

      {/* Feedback */}
      {isClosed && (
        <Paper elevation={2} sx={{ p: 3, borderRadius: 3 }}>
          <Typography variant="h6" fontWeight={700} sx={{ mb: 1 }}>Qiimaynta Adeegga</Typography>
          {alreadyRated ? (
            <Box>
              <Rating value={report.feedback_rating} readOnly />
              {report.feedback_text && <Typography color="text.secondary" sx={{ mt: 1 }}>"{report.feedback_text}"</Typography>}
              <Alert severity="success" sx={{ mt: 2 }}>Mahadsanid qiimayntaada!</Alert>
            </Box>
          ) : (
            <Box>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
                Sidee bay kuu ahayd adeegga aad heshay?
              </Typography>
              {fbMsg.text && <Alert severity={fbMsg.type} sx={{ mb: 2 }}>{fbMsg.text}</Alert>}
              <Rating value={rating} onChange={(e, v) => setRating(v || 0)} size="large" sx={{ mb: 2 }} />
              <TextField
                fullWidth multiline minRows={2} placeholder="Faallo (ikhtiyaari)..."
                value={fbText} onChange={(e) => setFbText(e.target.value)} sx={{ mb: 2 }}
              />
              <Button
                variant="contained" startIcon={<SendIcon />} onClick={handleFeedback} disabled={fbSubmitting}
                sx={{ bgcolor: '#0d1b2a', '&:hover': { bgcolor: '#1b2d44' } }}
              >
                {fbSubmitting ? 'Waa la dirayaa...' : 'Dir Feedback'}
              </Button>
            </Box>
          )}
        </Paper>
      )}
    </Box>
  );
}
