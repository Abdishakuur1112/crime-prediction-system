import React, { useState, useEffect, useMemo } from 'react';
import {
  Box, Card, Typography, Table, TableHead, TableBody, TableRow, TableCell,
  TableContainer, Chip, IconButton, TextField, InputAdornment, CircularProgress,
  Dialog, DialogTitle, DialogContent, DialogActions, Button, MenuItem,
} from '@mui/material';
import {
  Inventory2, Search, Refresh, Visibility, Download,
} from '@mui/icons-material';
import api, { reportsAPI } from '../../services/api';

const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000/api';
const UPLOAD_BASE = API_URL.replace('/api', '');

const STATUS_META = {
  resolved: { label: 'Resolved', bg: '#D1FAE5', color: '#065F46' },
  closed: { label: 'Transferred', bg: '#E5E7EB', color: '#374151' },
};
const SEV_META = {
  P1: { bg: '#FEF2F2', color: '#991B1B' }, P2: { bg: '#FFF7ED', color: '#9A3412' },
  P3: { bg: '#FEFCE8', color: '#854D0E' }, P4: { bg: '#F0FDF4', color: '#166534' },
};

const EvidenceArchivePage = () => {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [districtFilter, setDistrictFilter] = useState('all');
  const [viewer, setViewer] = useState({ open: false, caseItem: null, items: [], loading: false });

  const fetchData = async () => {
    setLoading(true);
    try {
      const res = await reportsAPI.evidenceArchive();
      setRows(res.data.cases || []);
    } catch {
      setRows([]);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { fetchData(); }, []);

  const districts = useMemo(() => {
    const names = [...new Set(rows.map(r => r.district_name).filter(Boolean))];
    return names.sort();
  }, [rows]);

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    return rows.filter(r => {
      if (districtFilter !== 'all' && r.district_name !== districtFilter) return false;
      if (!q) return true;
      return (r.report_code || '').toLowerCase().includes(q) ||
        (r.source_code || '').toLowerCase().includes(q) ||
        (r.crime_type_name || '').toLowerCase().includes(q) ||
        (r.district_name || '').toLowerCase().includes(q);
    });
  }, [rows, search, districtFilter]);

  const openViewer = async (caseItem) => {
    setViewer({ open: true, caseItem, items: [], loading: true });
    try {
      const res = await reportsAPI.evidence(caseItem.id);
      setViewer({ open: true, caseItem, items: res.data.evidence || [], loading: false });
    } catch {
      setViewer({ open: true, caseItem, items: [], loading: false });
    }
  };

  const [downloadingId, setDownloadingId] = useState(null);

  const handleDownloadAll = async (caseItem) => {
    setDownloadingId(caseItem.id);
    try {
      const res = await api.get(`/reports/${caseItem.id}/evidence/download`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/zip' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `evidence-${caseItem.report_code || caseItem.id}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      let msg = 'Failed to download evidence zip.';
      try {
        if (err.response?.data instanceof Blob) {
          const text = await err.response.data.text();
          const parsed = JSON.parse(text);
          if (parsed.message) msg = parsed.message;
        } else if (err.response?.data?.message) {
          msg = err.response.data.message;
        }
      } catch (_) {}
      alert(msg);
    } finally {
      setDownloadingId(null);
    }
  };

  const fmtDate = (d) => d ? new Date(d).toLocaleString('en-GB') : '—';
  const totalFiles = useMemo(() => rows.reduce((s, r) => s + Number(r.evidence_count || 0), 0), [rows]);

  return (
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 2, flexWrap: 'wrap', gap: 1 }}>
        <Box>
          <Typography variant="h5" sx={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: 1 }}>
            <Inventory2 color="primary" /> Evidence Archive
          </Typography>
          <Typography sx={{ fontSize: 12, color: 'text.secondary', textTransform: 'uppercase', letterSpacing: 0.5 }}>
            Evidence preserved from resolved &amp; transferred cases · {rows.length} cases · {totalFiles} files
          </Typography>
        </Box>
        <IconButton onClick={fetchData} title="Refresh"><Refresh /></IconButton>
      </Box>

      <Box sx={{ display: 'flex', gap: 1.5, mb: 2, flexWrap: 'wrap' }}>
        <TextField
          size="small" placeholder="Search by report code, type, district…"
          value={search} onChange={(e) => setSearch(e.target.value)}
          sx={{ flex: 1, minWidth: 240 }}
          InputProps={{ startAdornment: <InputAdornment position="start"><Search /></InputAdornment> }}
        />
        <TextField
          select size="small" label="District"
          value={districtFilter} onChange={(e) => setDistrictFilter(e.target.value)}
          sx={{ minWidth: 200 }}
        >
          <MenuItem value="all">All districts</MenuItem>
          {districts.map(name => (
            <MenuItem key={name} value={name}>{name}</MenuItem>
          ))}
        </TextField>
      </Box>

      <Card>
        {loading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}><CircularProgress /></Box>
        ) : filtered.length === 0 ? (
          <Box sx={{ textAlign: 'center', py: 6, color: 'text.secondary' }}>
            <Inventory2 sx={{ fontSize: 48, opacity: 0.4 }} />
            <Typography sx={{ mt: 1, fontSize: 14 }}>No archived evidence yet.</Typography>
            <Typography sx={{ fontSize: 12 }}>
              When a case with evidence is resolved or transferred, its files appear here.
            </Typography>
          </Box>
        ) : (
          <TableContainer>
            <Table size="small" sx={{ minWidth: 650 }}>
              <TableHead>
                <TableRow>
                  <TableCell>CASE</TableCell>
                  <TableCell>TYPE</TableCell>
                  <TableCell>SEVERITY</TableCell>
                  <TableCell>DISTRICT</TableCell>
                  <TableCell>STATUS</TableCell>
                  <TableCell>FINALIZED</TableCell>
                  <TableCell align="center">FILES</TableCell>
                  <TableCell align="right">ACTIONS</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {filtered.map(r => {
                  const st = STATUS_META[r.status] || STATUS_META.resolved;
                  const sv = SEV_META[r.severity] || SEV_META.P3;
                  return (
                    <TableRow key={r.id} hover>
                      <TableCell>
                        <Typography className="mono" sx={{ fontSize: 11, fontWeight: 600 }}>{r.report_code}</Typography>
                        {r.source_code && (
                          <Typography className="mono" sx={{ fontSize: 9, color: 'text.secondary' }}>{r.source_code}</Typography>
                        )}
                      </TableCell>
                      <TableCell sx={{ fontSize: 12 }}>{r.crime_type_name}</TableCell>
                      <TableCell>
                        <Chip label={r.severity} size="small" sx={{ bgcolor: sv.bg, color: sv.color, fontWeight: 600, fontSize: 10 }} />
                      </TableCell>
                      <TableCell sx={{ fontSize: 12 }}>{r.district_name}</TableCell>
                      <TableCell>
                        <Chip label={st.label} size="small" sx={{ bgcolor: st.bg, color: st.color, fontWeight: 500, fontSize: 10 }} />
                      </TableCell>
                      <TableCell sx={{ fontSize: 11, color: 'text.secondary' }}>{fmtDate(r.resolved_at)}</TableCell>
                      <TableCell align="center">
                        <Chip label={r.evidence_count} size="small" sx={{ fontWeight: 700, fontSize: 11 }} />
                      </TableCell>
                      <TableCell align="right">
                        <IconButton size="small" title="View evidence" onClick={() => openViewer(r)}>
                          <Visibility sx={{ fontSize: 16 }} />
                        </IconButton>
                        <IconButton size="small" title="Download all (zip)"
                          disabled={downloadingId === r.id}
                          onClick={() => handleDownloadAll(r)}>
                          {downloadingId === r.id
                            ? <CircularProgress size={14} />
                            : <Download sx={{ fontSize: 16 }} />}
                        </IconButton>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Card>

      {/* Evidence viewer */}
      <Dialog open={viewer.open} onClose={() => setViewer({ open: false, caseItem: null, items: [], loading: false })}
        maxWidth="md" fullWidth>
        {viewer.caseItem && (
          <>
            <DialogTitle>
              Evidence — {viewer.caseItem.report_code}
              <Typography variant="caption" display="block" color="text.secondary">
                {viewer.caseItem.crime_type_name} · {viewer.caseItem.district_name} ·
                {' '}{(STATUS_META[viewer.caseItem.status] || {}).label || viewer.caseItem.status}
              </Typography>
            </DialogTitle>
            <DialogContent dividers>
              {viewer.loading ? (
                <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}><CircularProgress /></Box>
              ) : viewer.items.length === 0 ? (
                <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>No evidence files.</Typography>
              ) : (
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                  {viewer.items.map(ev => (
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
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 0.5 }}>
                        <Typography sx={{ fontSize: 11, color: 'text.secondary', flex: 1 }}>
                          {ev.original_name || ev.file_type} · {new Date(ev.created_at).toLocaleString('en-GB')}
                        </Typography>
                        <Button size="small" variant="outlined" startIcon={<Download />}
                          component="a" href={`${UPLOAD_BASE}${ev.file_path}`} target="_blank" download>
                          Download
                        </Button>
                      </Box>
                    </Box>
                  ))}
                </Box>
              )}
            </DialogContent>
            <DialogActions sx={{ px: 3, pb: 2 }}>
              <Button variant="outlined" startIcon={<Download />}
                disabled={downloadingId === viewer.caseItem.id || viewer.items.length === 0}
                onClick={() => handleDownloadAll(viewer.caseItem)}>
                Download all (zip)
              </Button>
              <Box sx={{ flex: 1 }} />
              <Button onClick={() => setViewer({ open: false, caseItem: null, items: [], loading: false })}>Close</Button>
            </DialogActions>
          </>
        )}
      </Dialog>
    </Box>
  );
};

export default EvidenceArchivePage;
