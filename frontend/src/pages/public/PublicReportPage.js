import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box, Paper, Typography, TextField, Button, MenuItem, Select, FormControl,
  InputLabel, RadioGroup, Radio, FormControlLabel, Alert, CircularProgress,
  Chip, IconButton,
} from '@mui/material';
import {
  PhotoCamera, LocationOn, Send, ArrowBack, Warning,
} from '@mui/icons-material';
import { MapContainer, TileLayer, Marker, useMapEvents } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';

const SPF_NAVY = '#1B3A6B';
const SPF_GOLD = '#C9A961';

const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000/api';

const SEVERITY_OPTIONS = [
  { value: 'CRITICAL', label: 'CRITICAL', desc: 'Life threatening · Urgent response', color: '#DC2626', bg: '#FEE2E2' },
  { value: 'HIGH', label: 'HIGH', desc: 'Serious crime in progress', color: '#D97706', bg: '#FED7AA' },
  { value: 'MEDIUM', label: 'MEDIUM', desc: 'Past crime · No immediate danger', color: '#CA8A04', bg: '#FEF3C7' },
  { value: 'LOW', label: 'LOW', desc: 'Minor issue · Information only', color: '#16A34A', bg: '#D1FAE5' },
];

const LocationPicker = ({ position, onChange }) => {
  useMapEvents({
    click(e) {
      onChange({ lat: e.latlng.lat, lng: e.latlng.lng });
    },
  });
  return position.lat ? <Marker position={[position.lat, position.lng]} /> : null;
};

const PublicReportPage = () => {
  const navigate = useNavigate();
  const fileInputRef = useRef(null);
  const [districts, setDistricts] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const [form, setForm] = useState({
    full_name: '',
    phone: '',
    email: '',
    crime_type: '',
    description: '',
    severity: 'MEDIUM',
    district_id: '',
    sector: '',
    latitude: 2.0469,
    longitude: 45.3182,
  });

  const [photo, setPhoto] = useState(null);
  const [photoPreview, setPhotoPreview] = useState(null);

  useEffect(() => {
    fetch(`${API_URL}/public/districts`)
      .then(r => r.json())
      .then(d => setDistricts(d.districts || []))
      .catch(() => {});
  }, []);

  const handlePhotoSelect = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setError('File too large. Max 5MB.');
      return;
    }
    setPhoto(file);
    setPhotoPreview(URL.createObjectURL(file));
    setError(null);
  };

  const handleSubmit = async () => {
    setError(null);

    // Validation
    if (!form.full_name || !form.phone || !form.email || !form.crime_type ||
        !form.description || !form.district_id || !form.latitude || !form.longitude) {
      setError('Fadlan buuxi dhammaan beeraha la rabo.');
      return;
    }

    setSubmitting(true);

    try {
      const formData = new FormData();
      Object.entries(form).forEach(([k, v]) => formData.append(k, v));
      if (photo) formData.append('photo', photo);

      const res = await fetch(`${API_URL}/public/submit-report`, {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();

      if (!data.success) {
        setError(data.message || 'Failed to submit.');
        setSubmitting(false);
        return;
      }

      // Navigate to success page
      navigate(`/track/${data.submission_code}`, { state: { just_submitted: true } });
    } catch (err) {
      setError('Connection error. Please try again.');
      setSubmitting(false);
    }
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
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 2, mb: 1 }}>
            <Box component="img" src="/spf_logo.png" alt="SPF" sx={{ width: 50, height: 50 }} />
            <Box sx={{ textAlign: 'left' }}>
              <Typography variant="h6" sx={{ fontWeight: 600 }}>Somali Police Force</Typography>
              <Typography sx={{ fontSize: 11, letterSpacing: 1.5, color: SPF_GOLD }}>
                Public Crime Reporting Portal
              </Typography>
            </Box>
          </Box>
        </Paper>

        <Paper sx={{ p: 3 }}>
          <Typography variant="h5" sx={{ mb: 1, fontWeight: 500 }}>
            Sheegid Falka Dembi
          </Typography>
          <Typography sx={{ mb: 3, color: 'text.secondary', fontSize: 13 }}>
            Buuxi foomka hoose si aad u sheegtid fal dembi ah. Police-ka ayaa lagu wargelin doonaa isla markaaba.
          </Typography>

          {error && (
            <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
              {error}
            </Alert>
          )}

          {/* Personal Info */}
          <Typography sx={{ fontSize: 11, letterSpacing: 1.5, textTransform: 'uppercase', color: 'text.secondary', mb: 1, mt: 2 }}>
            Macluumaadkaaga
          </Typography>
          <TextField
            label="Magaca buuxa *" fullWidth size="small" sx={{ mb: 2 }}
            value={form.full_name}
            onChange={(e) => setForm({ ...form, full_name: e.target.value })}
          />
          <Box sx={{ display: 'flex', gap: 2, mb: 2 }}>
            <TextField
              label="Telefoonka *" fullWidth size="small"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              placeholder="+252612345678"
            />
            <TextField
              label="Email *" fullWidth size="small" type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </Box>


          {/* Crime details */}
          <Typography sx={{ fontSize: 11, letterSpacing: 1.5, textTransform: 'uppercase', color: 'text.secondary', mb: 1, mt: 3 }}>
            Falka Dembiga
          </Typography>
          <TextField
            label="Nooca dembiga *" fullWidth size="small" sx={{ mb: 2 }}
            value={form.crime_type}
            onChange={(e) => setForm({ ...form, crime_type: e.target.value })}
            placeholder="Tusaale: Tuugnimo, Boobid, Dhaawac, Dhicis..."
          />
          <TextField
            label="Sharaxaad buuxda *" fullWidth multiline rows={4} size="small" sx={{ mb: 2 }}
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            placeholder="Sharax si tafsilliyan waxa dhacay, marka, halka, iyo cidda ku lugleh..."
          />

          {/* Severity */}
          <Typography sx={{ fontSize: 11, letterSpacing: 1.5, textTransform: 'uppercase', color: 'text.secondary', mb: 1, mt: 2 }}>
            Heerka Khatarta
          </Typography>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, mb: 3 }}>
            {SEVERITY_OPTIONS.map(opt => (
              <Paper
                key={opt.value}
                onClick={() => setForm({ ...form, severity: opt.value })}
                sx={{
                  p: 1.5, cursor: 'pointer',
                  border: '2px solid',
                  borderColor: form.severity === opt.value ? opt.color : 'transparent',
                  bgcolor: form.severity === opt.value ? opt.bg : 'background.paper',
                  display: 'flex', alignItems: 'center', gap: 2,
                  transition: 'all 0.2s',
                }}>
                <Box sx={{
                  width: 18, height: 18, borderRadius: '50%',
                  border: '2px solid', borderColor: opt.color,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}>
                  {form.severity === opt.value && (
                    <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: opt.color }} />
                  )}
                </Box>
                <Box sx={{ flex: 1 }}>
                  <Typography sx={{ fontSize: 13, fontWeight: 600, color: opt.color }}>
                    {opt.label}
                  </Typography>
                  <Typography sx={{ fontSize: 11, color: 'text.secondary' }}>
                    {opt.desc}
                  </Typography>
                </Box>
                {(opt.value === 'CRITICAL' || opt.value === 'HIGH') && form.severity === opt.value && (
                  <Warning sx={{ color: opt.color, fontSize: 18 }} />
                )}
              </Paper>
            ))}
          </Box>

          {/* Location */}
          <Typography sx={{ fontSize: 11, letterSpacing: 1.5, textTransform: 'uppercase', color: 'text.secondary', mb: 1, mt: 2 }}>
            Halka Falka uu dhacay
          </Typography>
          <Box sx={{ display: 'flex', gap: 2, mb: 2 }}>
            <FormControl size="small" fullWidth>
              <InputLabel>Dagmada *</InputLabel>
              <Select
                value={form.district_id} label="Dagmada *"
                onChange={(e) => setForm({ ...form, district_id: e.target.value })}>
                {districts.map(d => (
                  <MenuItem key={d.id} value={d.id}>{d.name}</MenuItem>
                ))}
              </Select>
            </FormControl>
            <TextField
              label="Sector / Goob" size="small" fullWidth
              value={form.sector}
              onChange={(e) => setForm({ ...form, sector: e.target.value })}
            />
          </Box>

          <Typography sx={{ fontSize: 11, mb: 1, color: 'text.secondary' }}>
            <LocationOn sx={{ fontSize: 12, verticalAlign: 'middle' }} /> Guji map-ka si aad u dooratid goobta saxda ah
          </Typography>
          <Box sx={{ height: 280, mb: 2, borderRadius: 1, overflow: 'hidden', border: '1px solid', borderColor: 'divider' }}>
            <MapContainer
              center={[form.latitude, form.longitude]}
              zoom={13}
              style={{ height: '100%', width: '100%' }}
            >
              <TileLayer
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                attribution='&copy; OpenStreetMap'
              />
              <LocationPicker
                position={{ lat: form.latitude, lng: form.longitude }}
                onChange={({ lat, lng }) => setForm({ ...form, latitude: lat, longitude: lng })}
              />
            </MapContainer>
          </Box>

          {/* Photo */}
          <Typography sx={{ fontSize: 11, letterSpacing: 1.5, textTransform: 'uppercase', color: 'text.secondary', mb: 1, mt: 2 }}>
            Sawir (Ikhtiyaari)
          </Typography>
          <input
            ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/webp"
            onChange={handlePhotoSelect}
            style={{ display: 'none' }}
          />
          {photoPreview ? (
            <Box sx={{ mb: 2, position: 'relative' }}>
              <img src={photoPreview} alt="preview" style={{ width: '100%', maxHeight: 200, objectFit: 'cover', borderRadius: 4 }} />
              <IconButton
                onClick={() => { setPhoto(null); setPhotoPreview(null); }}
                sx={{ position: 'absolute', top: 8, right: 8, bgcolor: 'rgba(0,0,0,0.6)', color: 'white', '&:hover': { bgcolor: 'rgba(0,0,0,0.8)' } }}
                size="small"
              >
                ×
              </IconButton>
            </Box>
          ) : (
            <Button
              variant="outlined" startIcon={<PhotoCamera />} fullWidth
              onClick={() => fileInputRef.current?.click()}
              sx={{ mb: 2, py: 1.5 }}
            >
              Ku dar sawir (max 5MB)
            </Button>
          )}

          {/* Submit */}
          <Button
            variant="contained" fullWidth size="large"
            startIcon={submitting ? <CircularProgress size={20} color="inherit" /> : <Send />}
            onClick={handleSubmit}
            disabled={submitting}
            sx={{ mt: 2, py: 1.5, bgcolor: SPF_NAVY, '&:hover': { bgcolor: '#0F2547' } }}
          >
            {submitting ? 'Loo Diraya...' : 'U Dir Booliska'}
          </Button>

          <Typography sx={{ fontSize: 10, color: 'text.disabled', textAlign: 'center', mt: 2, fontStyle: 'italic' }}>
            Kahortag iyo U adeegid · Protect &amp; Serve
          </Typography>
        </Paper>
      </Box>
    </Box>
  );
};

export default PublicReportPage;
