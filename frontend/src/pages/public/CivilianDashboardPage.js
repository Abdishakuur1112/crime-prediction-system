// ============================================================
// CivilianDashboardPage.js (v63) — /civilian/dashboard
// Welcome + report summary cards + quick actions
// ============================================================

import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box, Grid, Paper, Typography, Button, Card, CardContent,
  CircularProgress, Alert, Chip, Stack
} from '@mui/material';
import AddCircleIcon from '@mui/icons-material/AddCircle';
import ListAltIcon from '@mui/icons-material/ListAlt';
import AssignmentIcon from '@mui/icons-material/Assignment';
import HourglassEmptyIcon from '@mui/icons-material/HourglassEmpty';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import GavelIcon from '@mui/icons-material/Gavel';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import { civilianAuthAPI, getCivilianUser, apiErrorMessage } from '../../services/civilianAuthApi';

const NAVY = '#0d1b2a';

const STAT_CARDS = [
  { key: 'total', label: 'Wadarta Warbixinnada', icon: <AssignmentIcon />, color: '#1b3a5c' },
  { key: 'pending', label: 'Sugaya', icon: <HourglassEmptyIcon />, color: '#e8a33d' },
  { key: 'accepted', label: 'La aqbalay', icon: <GavelIcon />, color: '#2f80ed' },
  { key: 'transferred', label: 'La wareejiyay', icon: <SwapHorizIcon />, color: '#8e44ad' },
  { key: 'resolved', label: 'La xalliyay', icon: <CheckCircleIcon />, color: '#27ae60' },
];

export default function CivilianDashboardPage() {
  const navigate = useNavigate();
  const user = getCivilianUser() || {};
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const res = await civilianAuthAPI.myReports();
        if (mounted) setSummary(res.data.summary);
      } catch (err) {
        if (mounted) setError(apiErrorMessage(err));
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => { mounted = false; };
  }, []);

  return (
    <Box>
      {/* Welcome banner */}
      <Paper
        elevation={0}
        sx={{
          p: { xs: 3, md: 4 }, mb: 4, borderRadius: 3,
          background: `linear-gradient(135deg, ${NAVY} 0%, #1b3a5c 100%)`,
          color: 'white'
        }}
      >
        <Typography variant="h4" fontWeight={700} gutterBottom>
          Ku soo dhawoow, {user.full_name?.split(' ')[0] || ''} 👋
        </Typography>
        <Typography variant="body1" sx={{ opacity: 0.85, mb: 3 }}>
          Halkan waxaad ka gudbin kartaa warbixino, ka raadin kartaa xaaladdooda, oo aad
          la socon kartaa dhammaan warbixinnadaadii hore.
        </Typography>
        <Stack direction="row" spacing={2} flexWrap="wrap" useFlexGap>
          <Button
            variant="contained"
            size="large"
            startIcon={<AddCircleIcon />}
            onClick={() => navigate('/civilian/submit')}
            sx={{ bgcolor: 'white', color: NAVY, fontWeight: 700, '&:hover': { bgcolor: '#e3e8ee' } }}
          >
            Samee Warbixin Cusub
          </Button>
          <Button
            variant="outlined"
            size="large"
            startIcon={<ListAltIcon />}
            onClick={() => navigate('/civilian/my-reports')}
            sx={{ color: 'white', borderColor: 'rgba(255,255,255,0.5)', '&:hover': { borderColor: 'white', bgcolor: 'rgba(255,255,255,0.08)' } }}
          >
            Eeg Warbixinnadayda
          </Button>
        </Stack>
      </Paper>

      {error && <Alert severity="error" sx={{ mb: 3 }}>{error}</Alert>}

      {/* Summary cards */}
      <Typography variant="h6" fontWeight={700} sx={{ mb: 2 }}>
        Guudmar Warbixinnada
      </Typography>

      {loading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}>
          <CircularProgress />
        </Box>
      ) : (
        <Grid container spacing={3}>
          {STAT_CARDS.map((card) => (
            <Grid item xs={6} sm={4} md={2.4} key={card.key}>
              <Card elevation={2} sx={{ borderRadius: 3, height: '100%' }}>
                <CardContent>
                  <Box sx={{
                    width: 48, height: 48, borderRadius: 2, bgcolor: card.color,
                    color: 'white', display: 'flex', alignItems: 'center',
                    justifyContent: 'center', mb: 1.5
                  }}>
                    {card.icon}
                  </Box>
                  <Typography variant="h4" fontWeight={700}>
                    {summary?.[card.key] ?? 0}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    {card.label}
                  </Typography>
                </CardContent>
              </Card>
            </Grid>
          ))}
        </Grid>
      )}

      {!loading && summary?.rejected > 0 && (
        <Box sx={{ mt: 2 }}>
          <Chip
            label={`${summary.rejected} warbixin oo la diiday`}
            color="error" variant="outlined"
          />
        </Box>
      )}
    </Box>
  );
}
