import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box, Paper, Typography, TextField, Button, MenuItem, Select, FormControl,
  InputLabel, RadioGroup, Radio, FormControlLabel, Alert, CircularProgress,
  Chip, IconButton,
} from '@mui/material';
import {
  PhotoCamera, LocationOn, Send, ArrowBack,
} from '@mui/icons-material';
import { MapContainer, TileLayer, Marker, useMapEvents } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { civilianAuthAPI, isCivilianLoggedIn } from '../../services/civilianAuthApi';

const SPF_NAVY = '#1B3A6B';
const SPF_GOLD = '#C9A961';

const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000/api';


const LocationPicker = ({ position, onChange }) => {
  useMapEvents({
    click(e) {
      onChange({ lat: e.latlng.lat, lng: e.latlng.lng });
    },
  });
  return position.lat ? <Marker position={[position.lat, position.lng]} /> : null;
};

const PublicReportPage = ({ embedded = false }) => {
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
    district_id: '',
    sector: '',
    latitude: 2.0469,
    longitude: 45.3182,
  });

  const [photo, setPhoto] = useState(null);
  const [photoPreview, setPhotoPreview] = useState(null);

  // v64: logged-in civilian → autofill identity (read-only)
  const loggedIn = isCivilianLoggedIn();
  const [identityLocked, setIdentityLocked] = useState(false);

  useEffect(() => {
    fetch(`${API_URL}/public/districts`)
      .then(r => r.json())
      .then(d => setDistricts(d.districts || []))
      .catch(() => {});

    // Autofill name/phone/email from the civilian account
    if (loggedIn) {
      civilianAuthAPI.getMe()
        .then(res => {
          const u = res.data.user || {};
          setForm(prev => ({
            ...prev,
            full_name: u.full_name || prev.full_name,
            phone: u.phone || prev.phone,
            email: u.email || prev.email,
          }));
          setIdentityLocked(true);
        })
        .catch(() => { /* token expired etc — leave fields editable */ });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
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

    // Validation (logged-in identity comes from account; email optional there)
    const identityMissing = identityLocked
      ? !form.full_name || !form.phone
      : !form.full_name || !form.phone || !form.email;
    if (identityMissing || !form.crime_type ||
        !form.description || !form.district_id || !form.latitude || !form.longitude) {
      setError('Fadlan buuxi dhammaan beeraha la rabo.');
      return;
    }

    setSubmitting(true);

    try {
      const formData = new FormData();
      Object.entries(form).forEach(([k, v]) => formData.append(k, v));
      if (photo) formData.append('photo', photo);

      // v63: if a civilian is logged in, attach token so the report links to their account
      const civilianToken = localStorage.getItem('civilianToken');
      const submitHeaders = civilianToken ? { Authorization: `Bearer ${civilianToken}` } : {};

      const res = await fetch(`${API_URL}/public/submit-report`, {
        method: 'POST',
        headers: submitHeaders,
        body: formData,
      });
      const data = await res.json();

      if (!data.success) {
        setError(data.message || 'Failed to submit.');
        setSubmitting(false);
        return;
      }

      // v63: logged-in civilians return to their reports list; anonymous → track page
      if (civilianToken) {
        navigate('/civilian/my-reports');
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
    <Box sx={embedded ? {} : { minHeight: '100vh', bgcolor: '#F4F7FA', py: 4 }}>
      <Box sx={embedded ? {} : { maxWidth: 700, mx: 'auto', px: 2 }}>
        {/* Header — hidden inside the civilian portal (layout already has one) */}
        {!embedded && (
          <Paper sx={{
            p: 3, mb: 3, bgcolor: SPF_NAVY, color: 'white',
            borderBottom: `4px solid ${SPF_GOLD}`,
            textAlign: 'center',
          }}>
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 2, mb: 1 }}>
              <Box component="img" src="/cip_logo.png" alt="CIP" sx={{ width: 50, height: 50 }} />
              <Box sx={{ textAlign: 'left' }}>
                <Typography variant="h6" sx={{ fontWeight: 600 }}>Crime Intelligence Platform</Typography>
                <Typography sx={{ fontSize: 11, letterSpacing: 1.5, color: SPF_GOLD }}>
                  Public Crime Reporting Portal
                </Typography>
              </Box>
            </Box>
          </Paper>
        )}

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
          {identityLocked && (
            <Alert severity="info" sx={{ mb: 2 }}>
              Macluumaadkaaga waxaa laga soo qaatay account-kaaga. Si aad u beddesho, tag <strong>Settings</strong>.
            </Alert>
          )}
          <TextField
            label="Magaca buuxa *" fullWidth size="small" sx={{ mb: 2 }}
            value={form.full_name}
            onChange={(e) => setForm({ ...form, full_name: e.target.value })}
            InputProps={{ readOnly: identityLocked }}
            disabled={identityLocked}
          />
          <Box sx={{ display: 'flex', flexDirection: { xs: 'column', sm: 'row' }, gap: 2, mb: 2 }}>
            <TextField
              label="Telefoonka *" fullWidth size="small"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              placeholder="+252612345678"
              InputProps={{ readOnly: identityLocked }}
              disabled={identityLocked}
            />
            <TextField
              label="Email *" fullWidth size="small" type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              InputProps={{ readOnly: identityLocked }}
              disabled={identityLocked}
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

          {/* Location */}
          <Typography sx={{ fontSize: 11, letterSpacing: 1.5, textTransform: 'uppercase', color: 'text.secondary', mb: 1, mt: 2 }}>
            Halka Falka uu dhacay
          </Typography>
          <Box sx={{ display: 'flex', flexDirection: { xs: 'column', sm: 'row' }, gap: 2, mb: 2 }}>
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
                url="https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png"
                attribution='&copy; <a href="https://carto.com/">CARTO</a> &copy; OpenStreetMap'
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
