// ============================================================
// CivilianMyReportsPage.js (v63) — /civilian/my-reports
// Lists the logged-in civilian's reports + status + tracking code
// ============================================================

import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box, Typography, Paper, Chip, CircularProgress, Alert, Button,
  Table, TableBody, TableCell, TableContainer, TableHead, TableRow,
  Card, CardContent, Stack, useMediaQuery, useTheme
} from '@mui/material';
import AddCircleIcon from '@mui/icons-material/AddCircle';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { civilianAuthAPI, apiErrorMessage } from '../../services/civilianAuthApi';

const NAVY = '#0d1b2a';

function statusChip(status) {
  const s = (status || '').toLowerCase();
  let color = 'default';
  let label = status || 'Sugaya';
  if (s.includes('pend')) { color = 'warning'; label = 'Sugaya'; }
  else if (s.includes('resolv')) { color = 'success'; label = 'La xalliyay'; }
  else if (s.includes('reject')) { color = 'error'; label = 'La diiday'; }
  else if (s.includes('officer_closed') || s.includes('closed') || s.includes('transfer') || s.includes('refer')) { color = 'secondary'; label = 'La wareejiyay'; }
  else if (s.includes('dispatch') || s.includes('assign')) { color = 'info'; label = 'Loo diray Commander'; }
  else if (s.includes('investigat') || s.includes('progress')) { color = 'primary'; label = 'Baaritaan socda'; }
  else if (s.includes('accept')) { color = 'info'; label = 'La aqbalay'; }
  return <Chip label={label} color={color} size="small" />;
}

function severityChip(sev) {
  const map = { CRITICAL: 'error', HIGH: 'warning', MEDIUM: 'info', LOW: 'default' };
  return <Chip label={sev || 'MEDIUM'} color={map[sev] || 'default'} size="small" variant="outlined" />;
}

function formatDate(d) {
  if (!d) return '—';
  try {
    return new Date(d).toLocaleString('en-GB', {
      day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
    });
  } catch { return d; }
}

export default function CivilianMyReportsPage() {
  const navigate = useNavigate();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));

  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const res = await civilianAuthAPI.myReports();
        if (mounted) setReports(res.data.reports || []);
      } catch (err) {
        if (mounted) setError(apiErrorMessage(err));
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => { mounted = false; };
  }, []);

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box>
      <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 3 }} flexWrap="wrap" useFlexGap>
        <Typography variant="h5" fontWeight={700}>Warbixinnadayda</Typography>
        <Button
          variant="contained"
          startIcon={<AddCircleIcon />}
          onClick={() => navigate('/civilian/submit')}
          sx={{ bgcolor: NAVY, '&:hover': { bgcolor: '#1b2d44' } }}
        >
          Samee Warbixin
        </Button>
      </Stack>

      {error && <Alert severity="error" sx={{ mb: 3 }}>{error}</Alert>}

      {reports.length === 0 ? (
        <Paper elevation={1} sx={{ p: 5, textAlign: 'center', borderRadius: 3 }}>
          <Typography variant="h6" color="text.secondary" gutterBottom>
            Weli warbixin ma aadan gudbin
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
            Marka aad warbixin gudbiso adigoo gashan, halkan ayey ka soo muuqan doontaa.
          </Typography>
          <Button
            variant="contained"
            startIcon={<AddCircleIcon />}
            onClick={() => navigate('/civilian/submit')}
            sx={{ bgcolor: NAVY, '&:hover': { bgcolor: '#1b2d44' } }}
          >
            Samee Warbixin Cusub
          </Button>
        </Paper>
      ) : isMobile ? (
        // Mobile: cards
        <Stack spacing={2}>
          {reports.map((r) => (
            <Card key={r.id} elevation={2} sx={{ borderRadius: 3 }}>
              <CardContent>
                <Stack direction="row" justifyContent="space-between" alignItems="flex-start">
                  <Typography fontWeight={700}>{r.crime_type}</Typography>
                  {statusChip(r.status)}
                </Stack>
                <Typography variant="caption" color="text.secondary">{r.submission_code}</Typography>
                <Typography variant="body2" sx={{ my: 1 }} noWrap>{r.description}</Typography>
                <Stack direction="row" spacing={1} alignItems="center">
                  {severityChip(r.severity)}
                  <Typography variant="caption" color="text.secondary">{formatDate(r.created_at)}</Typography>
                </Stack>
                <Button
                  size="small" sx={{ mt: 1 }} endIcon={<OpenInNewIcon />}
                  onClick={() => navigate(`/civilian/report/${r.submission_code}`)}
                >
                  Faahfaahin
                </Button>
              </CardContent>
            </Card>
          ))}
        </Stack>
      ) : (
        // Desktop: table
        <TableContainer component={Paper} elevation={2} sx={{ borderRadius: 3 }}>
          <Table>
            <TableHead>
              <TableRow sx={{ bgcolor: 'action.hover' }}>
                <TableCell sx={{ fontWeight: 700 }}>Code</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>Nooca Dembiga</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>Darajada</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>Xaaladda</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>Taariikhda</TableCell>
                <TableCell sx={{ fontWeight: 700 }} align="right">Falal</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {reports.map((r) => (
                <TableRow key={r.id} hover>
                  <TableCell><Typography variant="body2" fontWeight={600}>{r.submission_code}</Typography></TableCell>
                  <TableCell>{r.crime_type}</TableCell>
                  <TableCell>{severityChip(r.severity)}</TableCell>
                  <TableCell>{statusChip(r.status)}</TableCell>
                  <TableCell><Typography variant="body2" color="text.secondary">{formatDate(r.created_at)}</Typography></TableCell>
                  <TableCell align="right">
                    <Button
                      size="small" endIcon={<OpenInNewIcon />}
                      onClick={() => navigate(`/civilian/report/${r.submission_code}`)}
                    >
                      Faahfaahin
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}
    </Box>
  );
}
