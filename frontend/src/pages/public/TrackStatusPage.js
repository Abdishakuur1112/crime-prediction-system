import React, { useState, useEffect } from 'react';
import { useParams, useLocation, useNavigate } from 'react-router-dom';
import {
  Box, Paper, Typography, Chip, Button, TextField, Alert, CircularProgress,
  Divider, Avatar, Rating } from '@mui/material';
import {
  CheckCircle, AccessTime, HourglassEmpty, AssignmentTurnedIn,
  ThumbUp, ThumbDown, Send, Search, Shield, ContentCopy,
} from '@mui/icons-material';

const SPF_NAVY = '#1B3A6B';
const SPF_GOLD = '#C9A961';
const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000/api';

const STATUS_CONFIG = {
  pending: { label: 'Sugaya', color: '#D97706', bg: '#FED7AA', icon: <HourglassEmpty /> },
  assigned: { label: 'La Qaaday', color: '#1E3A8A', bg: '#DBEAFE', icon: <AssignmentTurnedIn /> },
  investigating: { label: 'Baadhitaan', color: '#7C3AED', bg: '#EDE9FE', icon: <Search /> },
  resolved: { label: 'Waa La Xaliyay', color: '#16A34A', bg: '#D1FAE5', icon: <CheckCircle /> },
  disputed: { label: 'Khilaaf', color: '#DC2626', bg: '#FEE2E2', icon: <ThumbDown /> },
  rejected: { label: 'Lama Aqbalin', color: '#6B7280', bg: '#F3F4F6', icon: <ThumbDown /> },
  transferred: { label: 'Waa La Gudbiyay (Transfer)', color: '#374151', bg: '#E5E7EB', icon: <CheckCircle /> },
};

const TrackStatusPage = () => {
  const { code: paramCode } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [code, setCode] = useState(paramCode || '');
  const [loading, setLoading] = useState(!!paramCode);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [feedbackText, setFeedbackText] = useState('');
  const [ratingValue, setRatingValue] = useState(0);
  const [submittingFeedback, setSubmittingFeedback] = useState(false);

  const justSubmitted = location.state?.just_submitted;

  const fetchStatus = async (lookupCode) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${API_URL}/public/track/${encodeURIComponent(lookupCode)}`);
      const json = await res.json();
      if (!json.success) {
        setError(json.message || 'Submission not found.');
        setData(null);
      } else {
        setData(json);
      }
    } catch (err) {
      setError('Connection error.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (paramCode) fetchStatus(paramCode);
  }, [paramCode]);

  const handleSearch = () => {
    if (code.trim()) {
      navigate(`/track/${code.trim()}`);
    }
  };

  const handleFeedback = async () => {
    setSubmittingFeedback(true);
    try {
      const res = await fetch(`${API_URL}/public/feedback/${paramCode}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rating: ratingValue, text: feedbackText }),
      });
      const json = await res.json();
      if (json.success) {
        await fetchStatus(paramCode);
        setFeedbackText('');
      } else {
        setError(json.message);
      }
    } catch {
      setError('Failed to submit feedback.');
    } finally {
      setSubmittingFeedback(false);
    }
  };

  const copyCode = () => {
    navigator.clipboard.writeText(paramCode);
  };

  return (
    <Box sx={{ minHeight: '100vh', bgcolor: '#F4F7FA', py: 4 }}>
      <Box sx={{ maxWidth: 700, mx: 'auto', px: 2 }}>
        {/* Header */}
        <Paper sx={{
          p: 3, mb: 3, bgcolor: SPF_NAVY, color: 'white',
          borderBottom: `4px solid ${SPF_GOLD}`,
          textAlign: 'center',
        }}>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 2 }}>
            <Box component="img" src="/cip_logo.png" alt="CIP" sx={{ width: 50, height: 50 }} />
            <Box sx={{ textAlign: 'left' }}>
              <Typography variant="h6" sx={{ fontWeight: 600 }}>Track Your Report</Typography>
              <Typography sx={{ fontSize: 11, letterSpacing: 1.5, color: SPF_GOLD }}>
                Raac warbixintaada
              </Typography>
            </Box>
          </Box>
        </Paper>

        {/* Just submitted banner */}
        {justSubmitted && (
          <Alert severity="success" sx={{ mb: 2 }} icon={<CheckCircle />}>
            <Typography sx={{ fontWeight: 600, mb: 0.5 }}>
              Mahadsanid! Warbixintaadu si guul leh ayaa loo helay.
            </Typography>
            <Typography sx={{ fontSize: 13 }}>
              Submission code-kaaga waa: <strong>{paramCode}</strong>
              <Button size="small" startIcon={<ContentCopy />} onClick={copyCode} sx={{ ml: 1 }}>
                Copy
              </Button>
            </Typography>
            <Typography sx={{ fontSize: 12, mt: 1, color: 'text.secondary' }}>
              Xafid code-kan si aad u raacdo xaaladda case-kaaga.
            </Typography>
          </Alert>
        )}

        {/* Search */}
        {!paramCode && (
          <Paper sx={{ p: 3, mb: 3 }}>
            <Typography sx={{ mb: 2, fontSize: 14 }}>
              Geli submission code-kaaga (tusaale: CIV-2026-0001)
            </Typography>
            <Box sx={{ display: 'flex', gap: 1 }}>
              <TextField
                fullWidth size="small" value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="CIV-2026-0001"
                onKeyPress={(e) => e.key === 'Enter' && handleSearch()}
              />
              <Button variant="contained" onClick={handleSearch} sx={{ bgcolor: SPF_NAVY }}>
                <Search />
              </Button>
            </Box>
          </Paper>
        )}

        {loading && (
          <Box sx={{ textAlign: 'center', py: 4 }}>
            <CircularProgress />
          </Box>
        )}

        {error && (
          <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>
        )}

        {data && data.report && (
          <>
            {/* Status card */}
            <Paper sx={{ p: 3, mb: 2 }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 2 }}>
                <Box>
                  <Typography sx={{ fontSize: 11, letterSpacing: 1, color: 'text.secondary' }}>
                    SUBMISSION CODE
                  </Typography>
                  <Typography sx={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 16, fontWeight: 600 }}>
                    {data.report.submission_code}
                  </Typography>
                </Box>
                {(() => {
                  const cfg = (data.report.case_status === 'closed' ? STATUS_CONFIG.transferred : null) || STATUS_CONFIG[data.report.status] || STATUS_CONFIG.pending;
                  return (
                    <Chip
                      icon={cfg.icon}
                      label={cfg.label}
                      sx={{ bgcolor: cfg.bg, color: cfg.color, fontWeight: 600 }}
                    />
                  );
                })()}
              </Box>

              <Divider sx={{ my: 2 }} />

              <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 2 }}>
                <Box>
                  <Typography sx={{ fontSize: 10, letterSpacing: 1, color: 'text.secondary' }}>NOOCA</Typography>
                  <Typography sx={{ fontSize: 13 }}>{data.report.crime_type}</Typography>
                </Box>
                <Box>
                  <Typography sx={{ fontSize: 10, letterSpacing: 1, color: 'text.secondary' }}>KHATAR</Typography>
                  <Chip label={data.report.severity} size="small" />
                </Box>
                <Box>
                  <Typography sx={{ fontSize: 10, letterSpacing: 1, color: 'text.secondary' }}>DAGMADA</Typography>
                  <Typography sx={{ fontSize: 13 }}>{data.report.district_name}</Typography>
                </Box>
                <Box>
                  <Typography sx={{ fontSize: 10, letterSpacing: 1, color: 'text.secondary' }}>WAQTI</Typography>
                  <Typography sx={{ fontSize: 13 }}>
                    {new Date(data.report.created_at).toLocaleString('en-GB')}
                  </Typography>
                </Box>
              </Box>
            </Paper>

            {/* Messages */}
            <Paper sx={{ p: 3, mb: 2 }}>
              <Typography sx={{ fontSize: 11, letterSpacing: 1.5, textTransform: 'uppercase', color: 'text.secondary', mb: 2 }}>
                Fariimaha
              </Typography>
              {data.messages.length === 0 ? (
                <Typography sx={{ color: 'text.disabled', fontSize: 13 }}>No messages yet.</Typography>
              ) : (
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                  {data.messages.map(msg => (
                    <Box key={msg.id} sx={{ display: 'flex', gap: 1.5 }}>
                      <Avatar sx={{
                        width: 32, height: 32, fontSize: 11,
                        bgcolor: msg.sender_type === 'civilian' ? '#16A34A' : SPF_NAVY,
                      }}>
                        {msg.sender_type === 'civilian' ? 'Adi' : <Shield sx={{ fontSize: 16 }} />}
                      </Avatar>
                      <Box sx={{ flex: 1 }}>
                        <Typography sx={{ fontSize: 11, color: 'text.secondary', fontWeight: 500 }}>
                          {msg.sender_name} · {new Date(msg.created_at).toLocaleString('en-GB')}
                        </Typography>
                        <Typography sx={{ fontSize: 13, mt: 0.5 }}>
                          {msg.message}
                        </Typography>
                      </Box>
                    </Box>
                  ))}
                </Box>
              )}
            </Paper>

            {/* Feedback (only if resolved without prior feedback) */}
            {data.report.status === 'resolved' && data.report.feedback_rating == null && data.report.feedback_satisfied === null && (
              <Paper sx={{ p: 3, mb: 2, border: `2px solid ${SPF_GOLD}` }}>
                <Typography sx={{ fontSize: 13, fontWeight: 600, mb: 1 }}>
                  Qiimee adeegga — Rate our service
                </Typography>
                <Typography sx={{ fontSize: 12, color: 'text.secondary', mb: 1.5 }}>
                  Booliska ayaa case-kaaga xaliyay. Immisa xiddigood ayaad siinaysaa shaqada la qabtay?
                </Typography>
                <Box sx={{ display: 'flex', justifyContent: 'center', mb: 0.5 }}>
                  <Rating
                    value={ratingValue}
                    onChange={(e, v) => setRatingValue(v || 0)}
                    size="large"
                  />
                </Box>
                <Typography sx={{ textAlign: 'center', fontSize: 11, color: 'text.secondary', mb: 2 }}>
                  {ratingValue === 0 ? 'Xiddigaha taabo' :
                    ['', 'Aad u liita', 'Liita', 'Dhexdhexaad', 'Wanaagsan', 'Aad u wanaagsan'][ratingValue]}
                </Typography>
                <TextField
                  fullWidth size="small" multiline rows={2} sx={{ mb: 2 }}
                  placeholder="Fariin feedback ah (ikhtiyaari)..."
                  value={feedbackText}
                  onChange={(e) => setFeedbackText(e.target.value)}
                />
                <Button
                  fullWidth variant="contained"
                  onClick={handleFeedback}
                  disabled={submittingFeedback || ratingValue === 0}
                  sx={{ bgcolor: SPF_NAVY }}
                >
                  Submit Feedback
                </Button>
              </Paper>
            )}

            {/* Feedback shown */}
            {data.report.feedback_rating != null && (
              <Alert severity="success" sx={{ mb: 2 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                  Mahadsanid feedback-kaaga!
                  <Rating value={Number(data.report.feedback_rating)} readOnly size="small" />
                  ({data.report.feedback_rating}/5)
                </Box>
              </Alert>
            )}
            {data.report.feedback_rating == null && data.report.feedback_satisfied !== null && (
              <Alert severity={data.report.feedback_satisfied ? 'success' : 'warning'} sx={{ mb: 2 }}>
                {data.report.feedback_satisfied
                  ? 'Mahadsanid feedback-kaaga. Case-kaaga waa la xidhay.'
                  : 'Feedback-kaaga waa la helay. Booliska ayaa dib u eegi doona arrintaada.'}
              </Alert>
            )}
          </>
        )}

        <Box sx={{ textAlign: 'center', mt: 3 }}>
          <Button onClick={() => navigate('/report-crime')} sx={{ color: SPF_NAVY }}>
            ← Sheeg fal kale
          </Button>
        </Box>
      </Box>
    </Box>
  );
};

export default TrackStatusPage;
