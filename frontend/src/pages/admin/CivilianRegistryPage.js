import React, { useState, useEffect, useMemo } from 'react';
import {
  Box, Card, Typography, Table, TableHead, TableBody, TableRow, TableCell,
  TableContainer, Chip, IconButton, TextField, InputAdornment, CircularProgress,
  Dialog, DialogTitle, DialogContent, DialogActions, Button, Grid, Divider,
  Select, MenuItem, FormControl, InputLabel, Stack,
} from '@mui/material';
import {
  People, Search, Refresh, Visibility, Phone, Email, LocationOn, PhotoCamera, Place,
} from '@mui/icons-material';
import { civilianReportsAPI } from '../../services/api';

const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000/api';
const UPLOAD_BASE = API_URL.replace('/api', '');

const sevColor = {
  CRITICAL: { bg: '#FEF2F2', color: '#991B1B' },
  HIGH: { bg: '#FFF7ED', color: '#9A3412' },
  MEDIUM: { bg: '#FEFCE8', color: '#854D0E' },
  LOW: { bg: '#F0FDF4', color: '#166534' },
};
const statusColor = {
  pending: { bg: '#FEF9C3', color: '#854D0E', label: 'Pending' },
  assigned: { bg: '#E0E7FF', color: '#3730A3', label: 'Assigned' },
  dispatched: { bg: '#E0F2FE', color: '#075985', label: 'Dispatched' },
  investigating: { bg: '#DBEAFE', color: '#1E40AF', label: 'Investigating' },
  resolved: { bg: '#DCFCE7', color: '#166534', label: 'Resolved' },
  officer_closed: { bg: '#EDE9FE', color: '#5B21B6', label: 'Transferred' },
  disputed: { bg: '#FEE2E2', color: '#991B1B', label: 'Disputed' },
  rejected: { bg: '#F1F5F9', color: '#475569', label: 'Rejected' },
};

const CivilianRegistryPage = () => {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [districtFilter, setDistrictFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selected, setSelected] = useState(null);
  const [evidenceList, setEvidenceList] = useState([]);

  const openDetail = async (r) => {
    setSelected(r);
    setEvidenceList([]);
    try {
      const res = await civilianReportsAPI.evidence(r.id);
      setEvidenceList(res.data.evidence || []);
    } catch {
      setEvidenceList([]);
    }
  };

  const fetchData = async () => {
    setLoading(true);
    try {
      const res = await civilianReportsAPI.list();
      setRows(res.data.reports || []);
    } catch {
      setRows([]);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { fetchData(); }, []);

  const counts = useMemo(() => ({
    total: rows.length,
    pending: rows.filter(r => r.status === 'pending').length,
    investigating: rows.filter(r => ['investigating', 'assigned', 'dispatched'].includes(r.status)).length,
    resolved: rows.filter(r => r.status === 'resolved').length,
  }), [rows]);

  // Unique districts present in the data (for the dropdown)
  const districtOptions = useMemo(() => {
    const set = new Set(rows.map(r => r.district_name).filter(Boolean));
    return Array.from(set).sort();
  }, [rows]);

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    return rows.filter(r => {
      const matchesSearch = !q || (
        (r.full_name || '').toLowerCase().includes(q) ||
        (r.phone || '').toLowerCase().includes(q) ||
        (r.email || '').toLowerCase().includes(q) ||
        (r.submission_code || '').toLowerCase().includes(q) ||
        (r.crime_type || '').toLowerCase().includes(q)
      );
      const matchesDistrict = districtFilter === 'all' || r.district_name === districtFilter;
      const matchesStatus = statusFilter === 'all' || (r.status || '') === statusFilter;
      return matchesSearch && matchesDistrict && matchesStatus;
    });
  }, [rows, search, districtFilter, statusFilter]);

  const stat = [
    { label: 'Total civilians', value: counts.total, color: '#1E3A8A' },
    { label: 'Pending', value: counts.pending, color: '#854D0E' },
    { label: 'In progress', value: counts.investigating, color: '#1E40AF' },
    { label: 'Resolved', value: counts.resolved, color: '#166534' },
  ];

  const fmtDate = (d) => d ? new Date(d).toLocaleString('en-GB') : '—';

  return (
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 2, flexWrap: 'wrap', gap: 1 }}>
        <Box>
          <Typography variant="h5" sx={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: 1 }}>
            <People color="primary" /> Civilians
          </Typography>
          <Typography sx={{ fontSize: 12, color: 'text.secondary', textTransform: 'uppercase', letterSpacing: 0.5 }}>
            Civilian reporters &amp; their submitted data
          </Typography>
        </Box>
        <IconButton onClick={fetchData} title="Refresh"><Refresh /></IconButton>
      </Box>

      {/* Summary */}
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(4, 1fr)' }, gap: 1.5, mb: 2 }}>
        {stat.map(s => (
          <Card key={s.label} sx={{ p: 1.8, borderLeft: `4px solid ${s.color}` }}>
            <Typography sx={{ fontSize: 10, letterSpacing: 0.5, textTransform: 'uppercase', color: 'text.secondary' }}>{s.label}</Typography>
            <Typography sx={{ fontSize: 26, fontWeight: 700, color: s.color, lineHeight: 1.2 }}>{s.value}</Typography>
          </Card>
        ))}
      </Box>

      {/* Search + filters */}
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5} sx={{ mb: 2 }}>
        <TextField
          fullWidth size="small" placeholder="Search by name, phone, email, code, crime type…"
          value={search} onChange={(e) => setSearch(e.target.value)}
          InputProps={{ startAdornment: <InputAdornment position="start"><Search /></InputAdornment> }}
        />
        <FormControl size="small" sx={{ minWidth: 180 }}>
          <InputLabel>Dagmada</InputLabel>
          <Select label="Dagmada" value={districtFilter} onChange={(e) => setDistrictFilter(e.target.value)}>
            <MenuItem value="all">Dhammaan dagmooyinka</MenuItem>
            {districtOptions.map(d => <MenuItem key={d} value={d}>{d}</MenuItem>)}
          </Select>
        </FormControl>
        <FormControl size="small" sx={{ minWidth: 180 }}>
          <InputLabel>Xaaladda</InputLabel>
          <Select label="Xaaladda" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <MenuItem value="all">Dhammaan xaaladaha</MenuItem>
            <MenuItem value="pending">Pending</MenuItem>
            <MenuItem value="assigned">Assigned</MenuItem>
            <MenuItem value="dispatched">Dispatched</MenuItem>
            <MenuItem value="investigating">Investigating</MenuItem>
            <MenuItem value="resolved">Resolved</MenuItem>
            <MenuItem value="officer_closed">Officer closed (Transferred)</MenuItem>
            <MenuItem value="rejected">Rejected</MenuItem>
          </Select>
        </FormControl>
      </Stack>

      <Card>
        {loading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}><CircularProgress /></Box>
        ) : (
          <TableContainer>
            <Table size="small" sx={{ minWidth: 650 }}>
              <TableHead>
                <TableRow>
                  <TableCell>CODE</TableCell>
                  <TableCell>NAME</TableCell>
                  <TableCell>PHONE</TableCell>
                  <TableCell>CRIME TYPE</TableCell>
                  <TableCell>SEVERITY</TableCell>
                  <TableCell>DISTRICT</TableCell>
                  <TableCell>STATUS</TableCell>
                  <TableCell>DATE</TableCell>
                  <TableCell align="right">VIEW</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {filtered.map(r => {
                  const sc = statusColor[r.status] || { bg: '#F1F5F9', color: '#475569', label: r.status };
                  const sv = sevColor[r.severity] || { bg: '#F1F5F9', color: '#475569' };
                  return (
                    <TableRow key={r.id} hover>
                      <TableCell className="mono" sx={{ fontSize: 11 }}>{r.submission_code}</TableCell>
                      <TableCell sx={{ fontSize: 12, fontWeight: 600 }}>{r.full_name}</TableCell>
                      <TableCell sx={{ fontSize: 12 }}>{r.phone}</TableCell>
                      <TableCell sx={{ fontSize: 12 }}>{r.crime_type}</TableCell>
                      <TableCell>
                        <Chip label={r.severity} size="small" sx={{ bgcolor: sv.bg, color: sv.color, fontWeight: 600, fontSize: 10 }} />
                      </TableCell>
                      <TableCell sx={{ fontSize: 12 }}>{r.district_name || '—'}</TableCell>
                      <TableCell>
                        <Chip label={sc.label} size="small" sx={{ bgcolor: sc.bg, color: sc.color, fontWeight: 500, fontSize: 10 }} />
                      </TableCell>
                      <TableCell sx={{ fontSize: 11, color: 'text.secondary' }}>{fmtDate(r.created_at)}</TableCell>
                      <TableCell align="right">
                        <IconButton size="small" onClick={() => openDetail(r)}>
                          <Visibility sx={{ fontSize: 16 }} />
                        </IconButton>
                      </TableCell>
                    </TableRow>
                  );
                })}
                {filtered.length === 0 && (
                  <TableRow><TableCell colSpan={9} align="center" sx={{ py: 4, color: 'text.secondary' }}>
                    No civilian records found.
                  </TableCell></TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Card>

      {/* Detail dialog */}
      <Dialog open={!!selected} onClose={() => setSelected(null)} maxWidth="sm" fullWidth>
        {selected && (
          <>
            <DialogTitle sx={{ pb: 1 }}>
              <Typography variant="h6" sx={{ fontWeight: 600 }}>{selected.full_name}</Typography>
              <Typography className="mono" variant="caption" color="text.secondary">{selected.submission_code}</Typography>
            </DialogTitle>
            <DialogContent dividers>
              <Grid container spacing={2}>
                {[
                  ['Phone', selected.phone, <Phone sx={{ fontSize: 13 }} />],
                  ['Email', selected.email, <Email sx={{ fontSize: 13 }} />],
                  ['Crime type', selected.crime_type, null],
                  ['Severity', selected.severity, null],
                  ['District', selected.district_name, <LocationOn sx={{ fontSize: 13 }} />],
                  ['Status', (statusColor[selected.status] || {}).label || selected.status, null],
                  ['Coordinates', (selected.latitude && selected.longitude) ? `${Number(selected.latitude).toFixed(5)}, ${Number(selected.longitude).toFixed(5)}` : '—', null],
                  ['Submitted', fmtDate(selected.created_at), null],
                ].map(([label, value]) => (
                  <Grid item xs={6} key={label}>
                    <Typography sx={{ fontSize: 10, letterSpacing: 0.5, textTransform: 'uppercase', color: 'text.secondary' }}>{label}</Typography>
                    <Typography sx={{ fontSize: 13, fontWeight: 500 }}>{value || '—'}</Typography>
                  </Grid>
                ))}
              </Grid>
              <Typography sx={{ fontSize: 10, letterSpacing: 0.5, textTransform: 'uppercase', color: 'text.secondary', mt: 2, mb: 0.5 }}>Description</Typography>
              <Typography sx={{ fontSize: 13, whiteSpace: 'pre-wrap', lineHeight: 1.6 }}>{selected.description || '—'}</Typography>
              {(evidenceList.length > 0 || selected.photo_path) && (
                <Box sx={{ mt: 2 }}>
                  <Typography sx={{ fontSize: 10, letterSpacing: 0.5, textTransform: 'uppercase', color: 'text.secondary', mb: 0.5 }}>
                    <PhotoCamera sx={{ fontSize: 13, verticalAlign: 'middle', mr: 0.5 }} />Evidence ({evidenceList.length || 1})
                  </Typography>
                  {evidenceList.length === 0 && selected.photo_path && (
                    <img src={`${UPLOAD_BASE}${selected.photo_path}`} alt="evidence"
                      style={{ width: '100%', maxHeight: 320, objectFit: 'contain', borderRadius: 8, border: '1px solid rgba(0,0,0,0.1)' }} />
                  )}
                  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                    {evidenceList.map(ev => (
                      <Box key={ev.id}>
                        {ev.file_type === 'image' && (
                          <img src={`${UPLOAD_BASE}${ev.file_path}`} alt={ev.original_name || 'evidence'}
                            style={{ width: '100%', maxHeight: 320, objectFit: 'contain', borderRadius: 8, border: '1px solid rgba(0,0,0,0.1)' }} />
                        )}
                        {ev.file_type === 'video' && (
                          <video src={`${UPLOAD_BASE}${ev.file_path}`} controls
                            style={{ width: '100%', maxHeight: 320, borderRadius: 8, border: '1px solid rgba(0,0,0,0.1)' }} />
                        )}
                        {ev.file_type === 'audio' && (
                          <audio src={`${UPLOAD_BASE}${ev.file_path}`} controls style={{ width: '100%' }} />
                        )}
                        {ev.file_type === 'document' && (
                          <Button size="small" variant="outlined" component="a" target="_blank"
                            href={`${UPLOAD_BASE}${ev.file_path}`}>
                            📄 {ev.original_name || 'Open document'}
                          </Button>
                        )}
                        {ev.original_name && ev.file_type !== 'document' && (
                          <Typography sx={{ fontSize: 10, color: 'text.secondary', mt: 0.3 }}>{ev.original_name}</Typography>
                        )}
                      </Box>
                    ))}
                  </Box>
                </Box>
              )}
            </DialogContent>
            <DialogActions sx={{ px: 3, pb: 2 }}>
              {(selected.latitude && selected.longitude) && (
                <Button size="small" startIcon={<Place />}
                  onClick={() => window.open(`https://www.openstreetmap.org/?mlat=${selected.latitude}&mlon=${selected.longitude}#map=17/${selected.latitude}/${selected.longitude}`, '_blank')}>
                  Open in map
                </Button>
              )}
              <Box sx={{ flex: 1 }} />
              <Button onClick={() => setSelected(null)}>Close</Button>
            </DialogActions>
          </>
        )}
      </Dialog>
    </Box>
  );
};

export default CivilianRegistryPage;
