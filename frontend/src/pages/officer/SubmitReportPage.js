import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { reportsAPI } from '../../services/api';
import { MapContainer, TileLayer, Marker, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import {
  Box, Card, Typography, TextField, Button, Grid, Alert, CircularProgress,
  Chip, ToggleButton, ToggleButtonGroup, InputAdornment, Divider,
} from '@mui/material';
import {
  AddCircle, Save, ArrowBack, LocationOn, Warning,
  AccessTime, Description as DescIcon, Person, AttachMoney, MyLocation,
} from '@mui/icons-material';

// Fix Leaflet default marker icons
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

const severityColors = {
  P1: { bg: '#FEF2F2', color: '#991B1B', border: '#FECACA' },
  P2: { bg: '#FFF7ED', color: '#9A3412', border: '#FED7AA' },
  P3: { bg: '#EFF6FF', color: '#1E40AF', border: '#BFDBFE' },
  P4: { bg: '#F0FDF4', color: '#166534', border: '#BBF7D0' },
};

// Lets the officer click the map to drop / move the incident marker
const LocationPicker = ({ position, onPick }) => {
  useMapEvents({
    click(e) {
      onPick(e.latlng.lat, e.latlng.lng);
    },
  });
  return position ? <Marker position={position} /> : null;
};

const SubmitReportPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [districts, setDistricts] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(null);
  const [error, setError] = useState('');
  const mapRef = useRef(null);

  // The officer's own district (locked — cannot be changed)
  const officerDistrict = districts.find(d => d.id === user?.district_id);

  const [form, setForm] = useState({
    crime_type_text: '',
    sector: '',
    latitude: '',
    longitude: '',
    description: '',
    severity: 'P3',
    occurred_at: new Date().toISOString().slice(0, 16),
    witnesses_count: 0,
    casualties_count: 0,
    estimated_loss_usd: 0,
  });

  useEffect(() => {
    const fetchData = async () => {
      try {
        const dRes = await reportsAPI.getDistricts();
        setDistricts(dRes.data.districts);
      } catch (err) {
        setError('Failed to load form data.');
      }
    };
    fetchData();
  }, []);

  // Default the map + coordinates to the centre of the officer's district
  useEffect(() => {
    if (officerDistrict && !form.latitude) {
      setForm(f => ({
        ...f,
        latitude: officerDistrict.center_latitude,
        longitude: officerDistrict.center_longitude,
      }));
    }
  }, [officerDistrict]);

  const handleMapPick = (lat, lng) => {
    setForm(f => ({
      ...f,
      latitude: parseFloat(lat).toFixed(7),
      longitude: parseFloat(lng).toFixed(7),
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!form.crime_type_text.trim()) {
      setError('Please enter the crime type.');
      return;
    }
    if (!form.sector.trim()) {
      setError('Please enter the area / sector.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await reportsAPI.create({
        ...form,
        latitude: parseFloat(form.latitude),
        longitude: parseFloat(form.longitude),
        witnesses_count: parseInt(form.witnesses_count) || 0,
        casualties_count: parseInt(form.casualties_count) || 0,
        estimated_loss_usd: parseFloat(form.estimated_loss_usd) || 0,
      });
      setSuccess(res.data.report);
      setTimeout(() => navigate('/officer/my-reports'), 2500);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to submit report.');
    } finally {
      setSubmitting(false);
    }
  };

  if (success) {
    return (
      <Box sx={{ maxWidth: 700, mx: 'auto' }}>
        <Card sx={{ p: 4, textAlign: 'center' }}>
          <Box sx={{
            width: 64, height: 64, borderRadius: '50%', bgcolor: '#F0FDF4',
            color: '#16A34A', display: 'inline-flex', alignItems: 'center',
            justifyContent: 'center', mx: 'auto', mb: 2,
          }}>
            <AddCircle sx={{ fontSize: 40 }} />
          </Box>
          <Typography variant="h5" sx={{ mb: 1 }}>Report submitted</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            Reference: <span className="mono">{success.report_code}</span>
          </Typography>
          <Chip label={`Severity: ${success.severity}`} sx={{
            bgcolor: severityColors[success.severity].bg,
            color: severityColors[success.severity].color,
            border: '1px solid', borderColor: severityColors[success.severity].border,
            mb: 2,
          }} />
          <Typography variant="caption" display="block" color="text.secondary">
            Command has been notified. Redirecting to your reports...
          </Typography>
        </Card>
      </Box>
    );
  }

  const mapCenter = form.latitude && form.longitude
    ? [parseFloat(form.latitude), parseFloat(form.longitude)]
    : [2.0469, 45.3182];

  return (
    <Box sx={{ maxWidth: 900 }}>
      {/* Header */}
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 2 }}>
        <Box>
          <Typography variant="h5">File new incident report</Typography>
          <Typography variant="caption" color="text.secondary" sx={{ letterSpacing: 1, textTransform: 'uppercase' }}>
            Officer · {user?.full_name}
          </Typography>
        </Box>
        <Button startIcon={<ArrowBack />} size="small" onClick={() => navigate(-1)}>
          Back
        </Button>
      </Box>

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      <Card sx={{ p: 3 }}>
        <Box component="form" onSubmit={handleSubmit}>
          {/* ===== INCIDENT CLASSIFICATION ===== */}
          <Typography sx={{
            fontSize: 11, letterSpacing: 1, textTransform: 'uppercase',
            color: 'text.secondary', fontWeight: 500, mb: 1.5,
          }}>
            <Warning sx={{ fontSize: 14, mr: 0.5, verticalAlign: 'middle' }} />
            Incident classification
          </Typography>

          <Grid container spacing={2}>
            <Grid item xs={12} md={6}>
              <TextField
                fullWidth size="small" required
                label="Crime type"
                value={form.crime_type_text}
                onChange={(e) => setForm({ ...form, crime_type_text: e.target.value })}
                placeholder="e.g. Armed robbery, Theft, Assault..."
                helperText="Type the crime type"
              />
            </Grid>

            <Grid item xs={12} md={6}>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>
                Severity level
              </Typography>
              <ToggleButtonGroup
                exclusive size="small" value={form.severity}
                onChange={(e, val) => val && setForm({ ...form, severity: val })}
                sx={{ width: '100%', '& .MuiToggleButton-root': { flex: 1, py: 0.6 } }}
              >
                {['P1', 'P2', 'P3', 'P4'].map(p => (
                  <ToggleButton key={p} value={p} sx={{
                    fontSize: 11, fontWeight: 500,
                    '&.Mui-selected': {
                      bgcolor: severityColors[p].bg,
                      color: severityColors[p].color,
                    }
                  }}>
                    {p} {p === 'P1' ? 'Critical' : p === 'P2' ? 'High' : p === 'P3' ? 'Medium' : 'Low'}
                  </ToggleButton>
                ))}
              </ToggleButtonGroup>
            </Grid>
          </Grid>

          <Divider sx={{ my: 2.5 }} />

          {/* ===== LOCATION ===== */}
          <Typography sx={{
            fontSize: 11, letterSpacing: 1, textTransform: 'uppercase',
            color: 'text.secondary', fontWeight: 500, mb: 1.5,
          }}>
            <LocationOn sx={{ fontSize: 14, mr: 0.5, verticalAlign: 'middle' }} />
            Location
          </Typography>

          <Grid container spacing={2}>
            <Grid item xs={12} md={6}>
              <TextField
                fullWidth size="small"
                label="District (assigned)"
                value={officerDistrict?.name || 'Loading...'}
                disabled
                helperText="Automatically set to your assigned district"
              />
            </Grid>

            <Grid item xs={12} md={6}>
              <TextField
                fullWidth size="small" required
                label="Area / sector"
                value={form.sector}
                onChange={(e) => setForm({ ...form, sector: e.target.value })}
                placeholder="e.g. KM4 junction, Bakaaro market..."
                helperText="Required — specify the exact area"
              />
            </Grid>
          </Grid>

          {/* Map picker */}
          <Box sx={{ mt: 2 }}>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 0.8 }}>
              <MyLocation sx={{ fontSize: 14 }} />
              Click on the map to mark the exact incident location
            </Typography>
            <Box sx={{
              height: 300, borderRadius: 1, overflow: 'hidden',
              border: '1px solid', borderColor: 'divider',
            }}>
              <MapContainer
                center={mapCenter} zoom={14}
                style={{ height: '100%', width: '100%' }}
                whenCreated={(map) => { mapRef.current = map; }}
              >
                <TileLayer
                  attribution='&copy; OpenStreetMap contributors'
                  url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                />
                <LocationPicker
                  position={form.latitude && form.longitude
                    ? [parseFloat(form.latitude), parseFloat(form.longitude)]
                    : null}
                  onPick={handleMapPick}
                />
              </MapContainer>
            </Box>

            {/* Coordinates display (read-only, filled by map click) */}
            <Grid container spacing={2} sx={{ mt: 0.2 }}>
              <Grid item xs={6}>
                <TextField
                  fullWidth size="small" label="Latitude" value={form.latitude}
                  InputProps={{ readOnly: true, sx: { fontFamily: 'JetBrains Mono, monospace', fontSize: 12 } }}
                />
              </Grid>
              <Grid item xs={6}>
                <TextField
                  fullWidth size="small" label="Longitude" value={form.longitude}
                  InputProps={{ readOnly: true, sx: { fontFamily: 'JetBrains Mono, monospace', fontSize: 12 } }}
                />
              </Grid>
            </Grid>
          </Box>

          <Divider sx={{ my: 2.5 }} />

          {/* ===== TIME & IMPACT ===== */}
          <Typography sx={{
            fontSize: 11, letterSpacing: 1, textTransform: 'uppercase',
            color: 'text.secondary', fontWeight: 500, mb: 1.5,
          }}>
            <AccessTime sx={{ fontSize: 14, mr: 0.5, verticalAlign: 'middle' }} />
            Time & impact
          </Typography>

          <Grid container spacing={2}>
            <Grid item xs={12} md={6}>
              <TextField
                fullWidth size="small" type="datetime-local" required
                label="When did it occur?"
                value={form.occurred_at}
                onChange={(e) => setForm({ ...form, occurred_at: e.target.value })}
                InputLabelProps={{ shrink: true }}
              />
            </Grid>
            <Grid item xs={4} md={2}>
              <TextField
                fullWidth size="small" type="number" label="Witnesses"
                value={form.witnesses_count}
                onChange={(e) => setForm({ ...form, witnesses_count: e.target.value })}
                InputProps={{
                  startAdornment: <InputAdornment position="start"><Person sx={{ fontSize: 16 }} /></InputAdornment>
                }}
              />
            </Grid>
            <Grid item xs={4} md={2}>
              <TextField
                fullWidth size="small" type="number" label="Casualties"
                value={form.casualties_count}
                onChange={(e) => setForm({ ...form, casualties_count: e.target.value })}
              />
            </Grid>
            <Grid item xs={4} md={2}>
              <TextField
                fullWidth size="small" type="number" label="Loss (USD)"
                value={form.estimated_loss_usd}
                onChange={(e) => setForm({ ...form, estimated_loss_usd: e.target.value })}
                InputProps={{
                  startAdornment: <InputAdornment position="start"><AttachMoney sx={{ fontSize: 16 }} /></InputAdornment>
                }}
              />
            </Grid>
          </Grid>

          <Divider sx={{ my: 2.5 }} />

          {/* ===== DESCRIPTION ===== */}
          <Typography sx={{
            fontSize: 11, letterSpacing: 1, textTransform: 'uppercase',
            color: 'text.secondary', fontWeight: 500, mb: 1.5,
          }}>
            <DescIcon sx={{ fontSize: 14, mr: 0.5, verticalAlign: 'middle' }} />
            Incident description
          </Typography>

          <TextField
            fullWidth multiline rows={5} required
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            placeholder="Describe what happened, suspects involved, any evidence, witnesses' statements, etc."
            inputProps={{ maxLength: 2000 }}
            helperText={`${form.description.length} / 2000 characters`}
          />

          <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1, mt: 3 }}>
            <Button variant="outlined" onClick={() => navigate(-1)} disabled={submitting}>
              Cancel
            </Button>
            <Button
              type="submit" variant="contained" disabled={submitting}
              startIcon={submitting ? <CircularProgress size={14} color="inherit" /> : <Save />}
            >
              {submitting ? 'Submitting...' : 'Submit report'}
            </Button>
          </Box>
        </Box>
      </Card>
    </Box>
  );
};

export default SubmitReportPage;
