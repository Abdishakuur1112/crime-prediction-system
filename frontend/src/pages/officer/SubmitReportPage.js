import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import api, { reportsAPI } from '../../services/api';
import { MapContainer, TileLayer, Marker, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import {
  Box, Card, Typography, TextField, Button, Grid, Alert, CircularProgress,
  Chip, Divider, MenuItem, IconButton,
} from '@mui/material';
import {
  AddCircle, Save, ArrowBack, LocationOn, Warning,
  Description as DescIcon, Person, MyLocation,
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
  const [commanders, setCommanders] = useState([]);
  const [photoFile, setPhotoFile] = useState(null);
  const [photoPreview, setPhotoPreview] = useState(null);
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
    commander_id: '',
    witnesses_count: 0,
    casualties_count: 0,
    estimated_loss_usd: 0,
  });

  useEffect(() => {
    const fetchData = async () => {
      try {
        const dRes = await reportsAPI.getDistricts();
        setDistricts(dRes.data.districts);
        if (user?.district_id) {
          const cRes = await api.get(`/commander/available-commanders/${user.district_id}`);
          setCommanders(cRes.data.commanders || []);
        }
      } catch (err) {
        setError('Failed to load form data.');
      }
    };
    fetchData();
  }, [user]);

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

    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('crime_type_text', form.crime_type_text);
      fd.append('sector', form.sector || '');
      fd.append('latitude', form.latitude);
      fd.append('longitude', form.longitude);
      fd.append('description', form.description || '');
      fd.append('severity', form.severity);
      fd.append('occurred_at', new Date().toISOString().slice(0, 19).replace('T', ' '));
      if (form.commander_id) fd.append('commander_id', form.commander_id);
      fd.append('witnesses_count', parseInt(form.witnesses_count) || 0);
      fd.append('casualties_count', parseInt(form.casualties_count) || 0);
      fd.append('estimated_loss_usd', parseFloat(form.estimated_loss_usd) || 0);
      if (photoFile) fd.append('photo', photoFile);

      const res = await api.post('/reports', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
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
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.75 }}>
                Severity *
              </Typography>
              <Box sx={{ display: 'flex', gap: 1 }}>
                {[{ p: 'P1', l: 'Critical' }, { p: 'P2', l: 'High' }, { p: 'P3', l: 'Medium' }, { p: 'P4', l: 'Low' }].map(s => (
                  <Box key={s.p} onClick={() => setForm({ ...form, severity: s.p })}
                    sx={{
                      flex: 1, cursor: 'pointer', textAlign: 'center', py: 0.9, borderRadius: 1.5,
                      border: '1.5px solid',
                      borderColor: form.severity === s.p ? severityColors[s.p].color : 'divider',
                      bgcolor: form.severity === s.p ? severityColors[s.p].bg : 'transparent',
                      color: form.severity === s.p ? severityColors[s.p].color : 'text.secondary',
                      transition: 'all .15s',
                    }}>
                    <Typography sx={{ fontSize: 11, fontWeight: 700, lineHeight: 1.2 }}>{s.p}</Typography>
                    <Typography sx={{ fontSize: 10, lineHeight: 1.2 }}>{s.l}</Typography>
                  </Box>
                ))}
              </Box>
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
                fullWidth size="small"
                label="Area / sector"
                value={form.sector}
                onChange={(e) => setForm({ ...form, sector: e.target.value })}
                placeholder="e.g. KM4 junction, Bakaaro market..."
                helperText="Optional"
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
                  attribution='&copy; <a href="https://carto.com/">CARTO</a> &copy; OpenStreetMap contributors'
                  url="https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png"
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

          {/* ===== DISPATCH & EVIDENCE ===== */}
          <Typography sx={{
            fontSize: 11, letterSpacing: 1, textTransform: 'uppercase',
            color: 'text.secondary', fontWeight: 500, mb: 1.5,
          }}>
            <Person sx={{ fontSize: 14, mr: 0.5, verticalAlign: 'middle' }} />
            Dispatch &amp; evidence
          </Typography>

          <Grid container spacing={2}>
            <Grid item xs={12} md={6}>
              <TextField
                select fullWidth size="small"
                label="Assign to commander"
                value={form.commander_id}
                onChange={(e) => setForm({ ...form, commander_id: e.target.value })}
                helperText={commanders.length ? 'Available commanders in your district' : 'No available commander right now'}
              >
                <MenuItem value=""><em>None — leave open</em></MenuItem>
                {commanders.map(c => (
                  <MenuItem key={c.id} value={c.id}>
                    {c.full_name}{c.rank ? ` · ${c.rank}` : ''} ({c.service_id})
                  </MenuItem>
                ))}
              </TextField>
            </Grid>
            <Grid item xs={12} md={6}>
              <Button variant="outlined" component="label" fullWidth size="small" sx={{ height: 40 }}>
                {photoFile ? 'Change scene photo' : 'Add scene photo (optional)'}
                <input type="file" hidden accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => {
                    const f = e.target.files[0];
                    setPhotoFile(f || null);
                    setPhotoPreview(f ? URL.createObjectURL(f) : null);
                  }} />
              </Button>
              {photoPreview && (
                <Box sx={{ mt: 1 }}>
                  <img src={photoPreview} alt="scene preview" style={{ maxHeight: 120, borderRadius: 6 }} />
                </Box>
              )}
            </Grid>
          </Grid>

          <Divider sx={{ my: 2.5 }} />

          {/* ===== TIME & IMPACT ===== */}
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
