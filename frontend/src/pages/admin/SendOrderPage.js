import React, { useState, useEffect } from 'react';
import { ordersAPI, reportsAPI } from '../../services/api';
import {
  Box, Card, Typography, TextField, Button, Grid, Alert, CircularProgress,
  Chip, ToggleButton, ToggleButtonGroup, IconButton, Tooltip,
  Avatar, Dialog, DialogTitle, DialogContent, DialogActions, FormControl,
  InputLabel, Select, MenuItem, OutlinedInput, Checkbox, ListItemText,
  LinearProgress,
} from '@mui/material';
import {
  Send, Campaign, Refresh, Warning, Schedule,
  ArrowForward, Group, LocationCity,
} from '@mui/icons-material';

const priorityColors = {
  normal: { bg: '#EFF6FF', color: '#1E40AF', label: 'Normal' },
  urgent: { bg: '#FEF2F2', color: '#991B1B', label: 'Urgent' },
};

const replyColors = {
  pending: { bg: '#F1F5F9', color: '#475569', label: 'Pending' },
  yes_sir: { bg: '#F0FDF4', color: '#166534', label: 'Yes Sir' },
  acknowledged: { bg: '#EFF6FF', color: '#1E40AF', label: 'Acknowledged' },
  need_info: { bg: '#FFF7ED', color: '#9A3412', label: 'Need info' },
};

const timeAgo = (date) => {
  const diff = (Date.now() - new Date(date)) / 1000;
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
};

const SendOrderPage = () => {
  const [districts, setDistricts] = useState([]);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);

  // Compose state
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [priority, setPriority] = useState('normal');
  const [targetMode, setTargetMode] = useState('all'); // 'all' or 'specific'
  const [selectedDistricts, setSelectedDistricts] = useState([]);
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState(null);

  // Detail dialog
  const [detail, setDetail] = useState({ open: false, order: null, recipients: [] });

  const fetchAll = async () => {
    setLoading(true);
    try {
      const [dRes, oRes] = await Promise.all([
        reportsAPI.getDistricts(),
        ordersAPI.list(),
      ]);
      setDistricts(dRes.data.districts || []);
      setOrders(oRes.data.orders || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchAll(); }, []);

  const handleSend = async () => {
    setFeedback(null);
    if (!subject.trim() || !message.trim()) {
      setFeedback({ severity: 'error', text: 'Subject and message are required.' });
      return;
    }
    const target = targetMode === 'all' ? 'all' :
      selectedDistricts.length > 0 ? selectedDistricts.join(',') : null;
    if (!target) {
      setFeedback({ severity: 'error', text: 'Pick at least one district (or All).' });
      return;
    }

    setSending(true);
    try {
      const res = await ordersAPI.send({
        subject: subject.trim(),
        message: message.trim(),
        priority,
        target_districts: target,
      });
      setFeedback({ severity: 'success', text: res.data.message });
      setSubject('');
      setMessage('');
      setPriority('normal');
      setTargetMode('all');
      setSelectedDistricts([]);
      await fetchAll();
    } catch (err) {
      setFeedback({ severity: 'error', text: err.response?.data?.message || 'Failed to send.' });
    } finally {
      setSending(false);
    }
  };

  const openDetail = async (order) => {
    try {
      const res = await ordersAPI.get(order.id);
      setDetail({
        open: true,
        order: res.data.order || order,
        recipients: res.data.recipients || [],
      });
    } catch (err) {
      console.error(err);
    }
  };

  const closeDetail = () => setDetail({ open: false, order: null, recipients: [] });

  // Render the target districts string into chips
  const renderTargetChips = (spec) => {
    if (!spec || spec === 'all') return <Chip label="All districts" size="small" sx={{ fontSize: 10, height: 18 }} />;
    const ids = String(spec).split(',').map(s => parseInt(s)).filter(n => !isNaN(n));
    if (ids.length === 0) return <Chip label="All districts" size="small" sx={{ fontSize: 10, height: 18 }} />;
    return (
      <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>
        {ids.map(id => {
          const d = districts.find(x => x.id === id);
          return <Chip key={id} label={d?.name || `District ${id}`} size="small" sx={{ fontSize: 10, height: 18 }} />;
        })}
      </Box>
    );
  };

  return (
    <Box sx={{ maxWidth: 1100 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', mb: 3 }}>
        <Box>
          <Typography variant="h5" sx={{ fontWeight: 500 }}>
            <Campaign sx={{ fontSize: 22, mr: 1, verticalAlign: 'middle', color: 'primary.main' }} />
            Send Order
          </Typography>
          <Typography variant="caption" color="text.secondary" sx={{ letterSpacing: 1, textTransform: 'uppercase' }}>
            Issue directives to district officers
          </Typography>
        </Box>
        <Tooltip title="Refresh"><IconButton size="small" onClick={fetchAll}><Refresh /></IconButton></Tooltip>
      </Box>

      <Grid container spacing={2}>
        {/* ===== COMPOSE ===== */}
        <Grid item xs={12} md={5}>
          <Card sx={{ p: 2.5 }}>
            <Typography sx={{ fontSize: 11, letterSpacing: 1, textTransform: 'uppercase', color: 'text.secondary', fontWeight: 500, mb: 0.3 }}>
              <Send sx={{ fontSize: 13, verticalAlign: 'middle', mr: 0.5 }} />
              Compose new order
            </Typography>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 2 }}>
              Target one district, several, or all
            </Typography>

            {feedback && <Alert severity={feedback.severity} sx={{ mb: 2 }}>{feedback.text}</Alert>}

            <TextField
              fullWidth size="small" required
              label="Subject" placeholder="e.g. Increase patrols tonight"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              sx={{ mb: 2 }} inputProps={{ maxLength: 200 }}
            />

            <TextField
              fullWidth multiline rows={4} required
              label="Message" placeholder="Detailed instructions..."
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              sx={{ mb: 2 }} inputProps={{ maxLength: 2000 }}
              helperText={`${(message || '').length} / 2000`}
            />

            <Typography sx={{ fontSize: 10, letterSpacing: 1, textTransform: 'uppercase', color: 'text.secondary', mb: 0.5 }}>
              Priority
            </Typography>
            <ToggleButtonGroup
              exclusive size="small" fullWidth value={priority}
              onChange={(e, val) => val && setPriority(val)}
              sx={{ mb: 2, '& .MuiToggleButton-root': { flex: 1, py: 0.6, fontSize: 12 } }}
            >
              <ToggleButton value="normal" sx={{
                '&.Mui-selected': { bgcolor: '#EFF6FF', color: '#1E40AF' }
              }}>Normal</ToggleButton>
              <ToggleButton value="urgent" sx={{
                '&.Mui-selected': { bgcolor: '#FEF2F2', color: '#991B1B' }
              }}>
                <Warning sx={{ fontSize: 14, mr: 0.5 }} />
                Urgent
              </ToggleButton>
            </ToggleButtonGroup>

            <Typography sx={{ fontSize: 10, letterSpacing: 1, textTransform: 'uppercase', color: 'text.secondary', mb: 0.5 }}>
              Target
            </Typography>
            <ToggleButtonGroup
              exclusive size="small" fullWidth value={targetMode}
              onChange={(e, val) => val && setTargetMode(val)}
              sx={{ mb: 2, '& .MuiToggleButton-root': { flex: 1, py: 0.6, fontSize: 12 } }}
            >
              <ToggleButton value="all">
                <Group sx={{ fontSize: 14, mr: 0.5 }} />
                All districts
              </ToggleButton>
              <ToggleButton value="specific">
                <LocationCity sx={{ fontSize: 14, mr: 0.5 }} />
                Specific
              </ToggleButton>
            </ToggleButtonGroup>

            {targetMode === 'specific' && (
              <FormControl fullWidth size="small" sx={{ mb: 2 }}>
                <InputLabel>Select districts</InputLabel>
                <Select
                  multiple value={selectedDistricts}
                  onChange={(e) => setSelectedDistricts(e.target.value)}
                  input={<OutlinedInput label="Select districts" />}
                  renderValue={(selected) => (
                    <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>
                      {selected.map(id => {
                        const d = districts.find(x => x.id === id);
                        return <Chip key={id} label={d?.name} size="small" />;
                      })}
                    </Box>
                  )}
                >
                  {districts.map(d => (
                    <MenuItem key={d.id} value={d.id}>
                      <Checkbox checked={selectedDistricts.indexOf(d.id) > -1} />
                      <ListItemText primary={d.name} />
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            )}

            <Button
              fullWidth variant="contained" disabled={sending}
              startIcon={sending ? <CircularProgress size={14} color="inherit" /> : <Send />}
              onClick={handleSend}
              sx={{ mt: 1 }}
            >
              {sending ? 'Sending...' : 'Send order'}
            </Button>
          </Card>
        </Grid>

        {/* ===== HISTORY ===== */}
        <Grid item xs={12} md={7}>
          <Card sx={{ p: 2 }}>
            <Typography sx={{ fontSize: 11, letterSpacing: 1, textTransform: 'uppercase', color: 'text.secondary', fontWeight: 500, mb: 0.3, pl: 0.5 }}>
              <Schedule sx={{ fontSize: 13, verticalAlign: 'middle', mr: 0.5 }} />
              Recent orders ({orders.length})
            </Typography>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1.5, pl: 0.5 }}>
              Tap an order to see who replied
            </Typography>

            {loading ? (
              <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}><CircularProgress /></Box>
            ) : orders.length === 0 ? (
              <Box sx={{ textAlign: 'center', py: 6, color: 'text.secondary' }}>
                <Campaign sx={{ fontSize: 40, opacity: 0.3, mb: 1 }} />
                <Typography variant="body2">No orders sent yet.</Typography>
              </Box>
            ) : (
              orders.map((o, i) => {
                const pc = priorityColors[o.priority] || priorityColors.normal;
                const recipientCount = Number(o.recipient_count) || 0;
                const repliedCount = Number(o.replied_count) || 0;
                const replyPct = recipientCount > 0
                  ? Math.round((repliedCount / recipientCount) * 100) : 0;
                return (
                  <Box key={o.id}
                    onClick={() => openDetail(o)}
                    sx={{
                      py: 1.5, px: 1.5, borderRadius: 1, cursor: 'pointer',
                      borderBottom: i < orders.length - 1 ? '1px solid' : 'none',
                      borderColor: 'divider',
                      '&:hover': { bgcolor: 'action.hover' },
                    }}
                  >
                    <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1.2 }}>
                      <Box sx={{
                        width: 32, height: 32, borderRadius: 1, flexShrink: 0,
                        bgcolor: pc.bg, color: pc.color,
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                      }}>
                        {o.priority === 'urgent' ? <Warning sx={{ fontSize: 16 }} /> : <Campaign sx={{ fontSize: 16 }} />}
                      </Box>
                      <Box sx={{ flex: 1, minWidth: 0 }}>
                        <Box sx={{ display: 'flex', gap: 0.8, alignItems: 'center', mb: 0.3 }}>
                          <Typography sx={{ fontSize: 13, fontWeight: 500 }} noWrap>{o.subject}</Typography>
                          <Chip label={pc.label} size="small" sx={{
                            bgcolor: pc.bg, color: pc.color, fontSize: 9, height: 16, fontWeight: 600,
                          }} />
                        </Box>
                        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>
                          {timeAgo(o.created_at)} · {renderTargetChips(o.target_districts)}
                        </Typography>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                          <Box sx={{ flex: 1 }}>
                            <LinearProgress
                              variant="determinate" value={replyPct}
                              sx={{
                                height: 4, borderRadius: 2, bgcolor: 'action.hover',
                                '& .MuiLinearProgress-bar': { bgcolor: replyPct === 100 ? '#16A34A' : '#2563EB' },
                              }}
                            />
                          </Box>
                          <Typography sx={{ fontSize: 11, color: 'text.secondary', fontFamily: 'JetBrains Mono, monospace' }}>
                            {repliedCount}/{recipientCount} replied
                          </Typography>
                        </Box>
                      </Box>
                      <ArrowForward sx={{ fontSize: 16, color: 'text.secondary', alignSelf: 'center' }} />
                    </Box>
                  </Box>
                );
              })
            )}
          </Card>
        </Grid>
      </Grid>

      {/* ===== DETAIL DIALOG ===== */}
      <Dialog open={detail.open} onClose={closeDetail} maxWidth="md" fullWidth>
        <DialogTitle sx={{ pb: 1 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            {detail.order?.priority === 'urgent' && <Warning sx={{ color: '#DC2626', fontSize: 20 }} />}
            <Typography variant="h6" sx={{ fontWeight: 500 }}>{detail.order?.subject}</Typography>
          </Box>
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
            Sent {detail.order && timeAgo(detail.order.created_at)} by {detail.order?.sender_name}
          </Typography>
        </DialogTitle>
        <DialogContent dividers>
          <Typography sx={{ fontSize: 10, letterSpacing: 1, textTransform: 'uppercase', color: 'text.secondary', mb: 0.5 }}>
            Message
          </Typography>
          <Typography sx={{ fontSize: 13, whiteSpace: 'pre-wrap', mb: 2, p: 1.5, bgcolor: 'action.hover', borderRadius: 1 }}>
            {detail.order?.message}
          </Typography>

          <Typography sx={{ fontSize: 10, letterSpacing: 1, textTransform: 'uppercase', color: 'text.secondary', mb: 1 }}>
            Recipients &amp; replies ({(detail.recipients || []).length})
          </Typography>

          {(detail.recipients || []).map((r) => {
            const rc = replyColors[r.reply_status] || replyColors.pending;
            return (
              <Box key={r.id} sx={{
                py: 1, px: 1, borderBottom: '1px solid', borderColor: 'divider',
                display: 'flex', alignItems: 'flex-start', gap: 1,
              }}>
                <Avatar sx={{ width: 28, height: 28, fontSize: 11, bgcolor: '#103B70' }}>
                  {(r.officer_name || '?').split(' ').map(p => p[0]).slice(0, 2).join('').toUpperCase()}
                </Avatar>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.8 }}>
                    <Typography sx={{ fontSize: 12, fontWeight: 500 }}>{r.officer_name}</Typography>
                    <Chip label={r.district_name} size="small" sx={{ fontSize: 9, height: 16, bgcolor: 'action.hover' }} />
                    <Chip label={rc.label} size="small" sx={{
                      bgcolor: rc.bg, color: rc.color, fontSize: 9, height: 16, fontWeight: 600,
                    }} />
                  </Box>
                  {r.reply_message && (
                    <Typography sx={{ fontSize: 12, color: 'text.secondary', mt: 0.3, fontStyle: 'italic' }}>
                      "{r.reply_message}"
                    </Typography>
                  )}
                  <Typography variant="caption" color="text.secondary">
                    {r.replied_at ? `Replied ${timeAgo(r.replied_at)}` :
                     r.is_read ? `Read ${timeAgo(r.read_at)}` : 'Not read yet'}
                  </Typography>
                </Box>
              </Box>
            );
          })}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={closeDetail}>Close</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default SendOrderPage;
