import React, { useState, useEffect } from 'react';
import { predictionsAPI } from '../../services/api';
import {
  Box, Card, Typography, Grid, Chip, Button, Table, TableHead, TableBody,
  TableRow, TableCell, TableContainer, CircularProgress, LinearProgress,
  Alert, IconButton, Tooltip, Divider,
} from '@mui/material';
import {
  Psychology, Refresh, Whatshot, AccessTime, Warning, TrendingUp,
  Settings, AutoAwesome, LocationOn, BarChart as BarChartIcon,
} from '@mui/icons-material';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip as RTooltip, ResponsiveContainer,
  Cell, RadialBarChart, RadialBar, PolarAngleAxis,
} from 'recharts';

const riskColors = {
  CRITICAL: { bg: '#FEF2F2', color: '#991B1B', main: '#DC2626' },
  HIGH: { bg: '#FFF7ED', color: '#9A3412', main: '#D97706' },
  MEDIUM: { bg: '#EFF6FF', color: '#1E40AF', main: '#2563EB' },
  LOW: { bg: '#F0FDF4', color: '#166534', main: '#16A34A' },
};

const AIPredictionsPage = () => {
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [riskLevels, setRiskLevels] = useState([]);
  const [hotspots, setHotspots] = useState([]);
  const [peakHours, setPeakHours] = useState([]);
  const [crimeTypes, setCrimeTypes] = useState([]);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const fetchAll = async () => {
    setLoading(true);
    try {
      const [r1, r2, r3, r4] = await Promise.all([
        predictionsAPI.riskLevels(),
        predictionsAPI.hotspots(),
        predictionsAPI.peakHours(),
        predictionsAPI.crimeTypes(),
      ]);
      setRiskLevels(r1.data.predictions);
      setHotspots(r2.data.hotspots);
      setPeakHours(r3.data.hours);
      setCrimeTypes(r4.data.crime_types);
    } catch (err) {
      setError('Failed to load AI predictions.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchAll(); }, []);

  const handleRunPredictions = async () => {
    setRunning(true);
    setError('');
    setSuccess('');
    try {
      const res = await predictionsAPI.run();
      setSuccess(`Predictions recalculated · ${res.data.result.training_data_points} data points · ${res.data.result.hotspots_detected} hotspots`);
      await fetchAll();
    } catch (err) {
      setError(err.response?.data?.message || 'AI engine unreachable. Make sure Python service is running on port 5001.');
    } finally {
      setRunning(false);
    }
  };

  if (loading) {
    return <Box sx={{ display: 'flex', justifyContent: 'center', mt: 10 }}><CircularProgress /></Box>;
  }

  const peakHourData = peakHours.map(h => ({
    hour: `${String(h.hour).padStart(2, '0')}:00`,
    count: h.count,
  }));

  return (
    <Box>
      {/* Header */}
      <Box sx={{ mb: 3, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <Box>
          <Typography variant="h5" sx={{ fontWeight: 500 }}>
            <Psychology sx={{ fontSize: 22, mr: 1, verticalAlign: 'middle', color: 'primary.main' }} />
            AI predictions
          </Typography>
          <Typography variant="caption" color="text.secondary" sx={{ letterSpacing: 1, textTransform: 'uppercase' }}>
            Machine learning forecasts · K-Means hotspots · Decision Tree classification
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 1 }}>
          <Tooltip title="Refresh data"><IconButton size="small" onClick={fetchAll}><Refresh /></IconButton></Tooltip>
          <Button
            variant="contained" size="small"
            startIcon={running ? <CircularProgress size={14} color="inherit" /> : <AutoAwesome />}
            onClick={handleRunPredictions} disabled={running}
          >
            {running ? 'Running AI models...' : 'Retrain AI models'}
          </Button>
        </Box>
      </Box>

      {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>{error}</Alert>}
      {success && <Alert severity="success" sx={{ mb: 2 }} onClose={() => setSuccess('')}>{success}</Alert>}

      <Grid container spacing={2}>
        {/* District Risk Levels */}
        <Grid item xs={12} md={7}>
          <Card sx={{ p: 0, height: '100%' }}>
            <Box sx={{ p: 2, borderBottom: '1px solid', borderColor: 'divider' }}>
              <Typography sx={{ fontSize: 14, fontWeight: 500 }}>
                <Warning sx={{ fontSize: 16, mr: 0.5, verticalAlign: 'middle' }} />
                District risk levels
              </Typography>
              <Typography variant="caption" color="text.secondary">Forecast for next 72 hours</Typography>
            </Box>
            <TableContainer>
              <Table size="small" sx={{ minWidth: 650 }}>
                <TableHead>
                  <TableRow sx={{ '& th': { fontSize: 10, letterSpacing: 1, textTransform: 'uppercase', color: 'text.secondary' } }}>
                    <TableCell>District</TableCell>
                    <TableCell>Risk score</TableCell>
                    <TableCell>Level</TableCell>
                    <TableCell>Peak window</TableCell>
                    <TableCell>Predicted type</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {riskLevels.map(p => (
                    <TableRow key={p.id} sx={{ '&:hover': { bgcolor: 'action.hover' } }}>
                      <TableCell sx={{ fontSize: 12, fontWeight: 500 }}>{p.district_name}</TableCell>
                      <TableCell>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                          <LinearProgress
                            variant="determinate" value={p.risk_score * 10}
                            sx={{
                              width: 60, height: 5, borderRadius: 2,
                              '& .MuiLinearProgress-bar': { bgcolor: riskColors[p.risk_level].main }
                            }}
                          />
                          <Typography className="mono" sx={{ fontSize: 11 }}>{p.risk_score}</Typography>
                        </Box>
                      </TableCell>
                      <TableCell>
                        <Chip label={p.risk_level} size="small" sx={{
                          bgcolor: riskColors[p.risk_level].bg,
                          color: riskColors[p.risk_level].color,
                          fontWeight: 500, fontSize: 10, height: 20,
                        }} />
                      </TableCell>
                      <TableCell sx={{ fontSize: 11 }} className="mono">
                        {p.peak_hour_start}:00 – {p.peak_hour_end}:00
                      </TableCell>
                      <TableCell sx={{ fontSize: 12 }}>{p.predicted_crime_type_name || '—'}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </Card>
        </Grid>

        {/* Hotspots */}
        <Grid item xs={12} md={5}>
          <Card sx={{ p: 0, height: '100%' }}>
            <Box sx={{ p: 2, borderBottom: '1px solid', borderColor: 'divider' }}>
              <Typography sx={{ fontSize: 14, fontWeight: 500 }}>
                <Whatshot sx={{ fontSize: 16, mr: 0.5, verticalAlign: 'middle' }} />
                Detected hotspots
              </Typography>
              <Typography variant="caption" color="text.secondary">K-Means clustering of recent incidents</Typography>
            </Box>
            <Box sx={{ p: 2 }}>
              {hotspots.map(h => (
                <Box key={h.id} sx={{
                  p: 1.5, mb: 1, borderRadius: 1,
                  border: '1px solid', borderColor: 'divider',
                  '&:hover': { borderColor: riskColors[h.risk_level].main },
                }}>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                      <Box sx={{
                        width: 28, height: 28, borderRadius: 0.5,
                        bgcolor: riskColors[h.risk_level].bg,
                        color: riskColors[h.risk_level].color,
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        fontWeight: 600, fontSize: 11,
                      }}>
                        {h.zone_code}
                      </Box>
                      <Box>
                        <Typography sx={{ fontSize: 12, fontWeight: 500 }}>{h.district_name}</Typography>
                        <Typography variant="caption" sx={{ fontSize: 10 }} className="mono" color="text.secondary">
                          {parseFloat(h.center_latitude).toFixed(4)}, {parseFloat(h.center_longitude).toFixed(4)}
                        </Typography>
                      </Box>
                    </Box>
                    <Box sx={{ textAlign: 'right' }}>
                      <Chip label={h.risk_level} size="small" sx={{
                        bgcolor: riskColors[h.risk_level].bg,
                        color: riskColors[h.risk_level].color,
                        fontSize: 9, fontWeight: 500, height: 18, mb: 0.5,
                      }} />
                      <Typography variant="caption" display="block" sx={{ fontSize: 10 }}>
                        {h.incident_count} incidents · {h.intensity}/10
                      </Typography>
                    </Box>
                  </Box>
                </Box>
              ))}
              {hotspots.length === 0 && (
                <Box sx={{ p: 3, textAlign: 'center', color: 'text.secondary' }}>
                  <Typography variant="body2">No hotspots detected. Run AI models.</Typography>
                </Box>
              )}
            </Box>
          </Card>
        </Grid>

        {/* Peak Hours */}
        <Grid item xs={12} md={7}>
          <Card sx={{ p: 2 }}>
            <Box sx={{ mb: 2 }}>
              <Typography sx={{ fontSize: 14, fontWeight: 500 }}>
                <AccessTime sx={{ fontSize: 16, mr: 0.5, verticalAlign: 'middle' }} />
                Peak crime hours
              </Typography>
              <Typography variant="caption" color="text.secondary">Distribution over 24 hours (last 30 days)</Typography>
            </Box>
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={peakHourData}>
                <XAxis dataKey="hour" style={{ fontSize: 10 }} interval={1} />
                <YAxis style={{ fontSize: 10 }} />
                <RTooltip />
                <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                  {peakHourData.map((entry, i) => (
                    <Cell key={i} fill={entry.count > 5 ? '#DC2626' : entry.count > 2 ? '#D97706' : '#2563EB'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </Card>
        </Grid>

        {/* Crime Type Distribution */}
        <Grid item xs={12} md={5}>
          <Card sx={{ p: 2 }}>
            <Box sx={{ mb: 2 }}>
              <Typography sx={{ fontSize: 14, fontWeight: 500 }}>
                <BarChartIcon sx={{ fontSize: 16, mr: 0.5, verticalAlign: 'middle' }} />
                Crime type predictions
              </Typography>
              <Typography variant="caption" color="text.secondary">Based on historical patterns</Typography>
            </Box>
            <Box sx={{ maxHeight: 260, overflowY: 'auto' }}>
              {crimeTypes.map((ct, i) => (
                <Box key={ct.id} sx={{ mb: 1.5 }}>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
                    <Typography sx={{ fontSize: 12, fontWeight: 500 }}>{ct.name}</Typography>
                    <Typography sx={{ fontSize: 11 }} className="mono" color="text.secondary">
                      {ct.predicted_percentage}%
                    </Typography>
                  </Box>
                  <LinearProgress
                    variant="determinate" value={parseFloat(ct.predicted_percentage)}
                    sx={{
                      height: 6, borderRadius: 3,
                      '& .MuiLinearProgress-bar': {
                        bgcolor: i === 0 ? '#DC2626' : i === 1 ? '#D97706' : '#2563EB',
                      }
                    }}
                  />
                </Box>
              ))}
            </Box>
          </Card>
        </Grid>
      </Grid>
    </Box>
  );
};

export default AIPredictionsPage;
