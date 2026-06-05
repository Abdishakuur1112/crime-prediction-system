import React, { useState, useEffect } from 'react';
import { ordersAPI } from '../../services/api';
import { getSocket } from '../../services/socket';
import {
  Box, Card, Typography, Chip, CircularProgress,
  Dialog, DialogTitle, DialogContent, DialogActions, Button, TextField,
  ToggleButton, ToggleButtonGroup, IconButton, Tooltip, Alert,
} from '@mui/material';
import {
  Inbox, Warning, Campaign, CheckCircle, HelpOutline, ThumbUp, Refresh,
  AccessTime, Person,
} from '@mui/icons-material';

const priorityColors = {
  normal: { bg: '#EFF6FF', color: '#1E40AF', label: 'Normal' },
  urgent: { bg: '#FEF2F2', color: '#991B1B', label: 'Urgent' },
};

const replyColors = {
  pending: { bg: '#F1F5F9', color: '#475569', label: 'Not replied' },
  yes_sir: { bg: '#F0FDF4', color: '#166534', label: 'Yes Sir' },
  acknowledged: { bg: '#EFF6FF', color: '#1E40AF', label: 'Acknowledged' },
  need_info: { bg: '#FFF7ED', color: '#9A3412', label: 'Need info' },
};

const timeAgo = (date) => {
  if (!date) return '';
  const diff = (Date.now() - new Date(date)) / 1000;
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
};

const OrdersInboxPage = () => {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [unread, setUnread] = useState(0);

  // Reply dialog
  const [dialog, setDialog] = useState({ open: false, order: null });
  const [replyStatus, setReplyStatus] = useState('yes_sir');
  const [replyMessage, setReplyMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchOrders = async () => {
    setLoading(true);
    try {
      const res = await ordersAPI.list();
      setOrders(res.data.orders || []);
      setUnread(res.data.unread_count || 0);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchOrders(); }, []);

  // Listen for real-time new orders
  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;
    const onNew = () => fetchOrders();
    socket.on('new_order', onNew);
    return () => socket.off('new_order', onNew);
  }, []);

  const openDialog = async (order) => {
    setDialog({ open: true, order });
    setReplyStatus(order.reply_status !== 'pending' ? order.reply_status : 'yes_sir');
    setReplyMessage(order.reply_message || '');

    // Mark as read if not already
    if (!order.is_read) {
      try {
        await ordersAPI.markRead(order.id);
        setOrders(prev => prev.map(o => o.id === order.id ? { ...o, is_read: 1 } : o));
        setUnread(u => Math.max(0, u - 1));
      } catch (err) { /* ignore */ }
    }
  };

  const closeDialog = () => {
    setDialog({ open: false, order: null });
    setReplyMessage('');
  };

  const submitReply = async () => {
    if (!dialog.order) return;
    setSubmitting(true);
    try {
      await ordersAPI.reply(dialog.order.id, replyStatus, replyMessage);
      closeDialog();
      await fetchOrders();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to send reply.');
    } finally {
      setSubmitting(false);
    }
  };

  const replyOptions = [
    { value: 'yes_sir', icon: <ThumbUp sx={{ fontSize: 14 }} />, label: 'Yes Sir', bg: '#F0FDF4', color: '#166534' },
    { value: 'acknowledged', icon: <CheckCircle sx={{ fontSize: 14 }} />, label: 'Acknowledged', bg: '#EFF6FF', color: '#1E40AF' },
    { value: 'need_info', icon: <HelpOutline sx={{ fontSize: 14 }} />, label: 'Need info', bg: '#FFF7ED', color: '#9A3412' },
  ];

  return (
    <Box sx={{ maxWidth: 900 }}>
      {/* Header */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', mb: 3 }}>
        <Box>
          <Typography variant="h5" sx={{ fontWeight: 500 }}>
            <Inbox sx={{ fontSize: 22, mr: 1, verticalAlign: 'middle', color: 'primary.main' }} />
            Orders
          </Typography>
          <Typography variant="caption" color="text.secondary" sx={{ letterSpacing: 1, textTransform: 'uppercase' }}>
            {unread > 0 ? `${unread} unread · ` : ''}{orders.length} total
          </Typography>
        </Box>
        <Tooltip title="Refresh"><IconButton size="small" onClick={fetchOrders}><Refresh /></IconButton></Tooltip>
      </Box>

      <Card sx={{ p: 0 }}>
        {loading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 5 }}><CircularProgress /></Box>
        ) : orders.length === 0 ? (
          <Box sx={{ textAlign: 'center', py: 6, color: 'text.secondary' }}>
            <Inbox sx={{ fontSize: 48, opacity: 0.3, mb: 1 }} />
            <Typography variant="body2">No orders received yet.</Typography>
          </Box>
        ) : (
          orders.map((o, i) => {
            const pc = priorityColors[o.priority] || priorityColors.normal;
            const rc = replyColors[o.reply_status] || replyColors.pending;
            const isUnread = !o.is_read;
            return (
              <Box key={o.id}
                onClick={() => openDialog(o)}
                sx={{
                  py: 1.8, px: 2, cursor: 'pointer',
                  bgcolor: isUnread ? 'action.hover' : 'transparent',
                  borderBottom: i < orders.length - 1 ? '1px solid' : 'none',
                  borderColor: 'divider',
                  '&:hover': { bgcolor: 'action.hover' },
                  display: 'flex', alignItems: 'flex-start', gap: 1.5,
                }}
              >
                <Box sx={{
                  width: 38, height: 38, borderRadius: 1, flexShrink: 0,
                  bgcolor: pc.bg, color: pc.color,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}>
                  {o.priority === 'urgent' ? <Warning sx={{ fontSize: 20 }} /> : <Campaign sx={{ fontSize: 20 }} />}
                </Box>

                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Box sx={{ display: 'flex', gap: 0.8, alignItems: 'center', mb: 0.3 }}>
                    <Typography sx={{ fontSize: 14, fontWeight: isUnread ? 600 : 500 }} noWrap>
                      {o.subject}
                    </Typography>
                    {o.priority === 'urgent' && (
                      <Chip label="URGENT" size="small" sx={{
                        bgcolor: pc.bg, color: pc.color, fontSize: 9, height: 16, fontWeight: 700,
                      }} />
                    )}
                    {isUnread && <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: 'error.main' }} />}
                  </Box>
                  <Typography variant="body2" color="text.secondary" sx={{
                    fontSize: 12, mb: 0.5,
                    overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                  }}>
                    {o.message}
                  </Typography>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, color: 'text.secondary' }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.3 }}>
                      <Person sx={{ fontSize: 11 }} />
                      <Typography variant="caption">{o.sender_name}</Typography>
                    </Box>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.3 }}>
                      <AccessTime sx={{ fontSize: 11 }} />
                      <Typography variant="caption">{timeAgo(o.created_at)}</Typography>
                    </Box>
                  </Box>
                </Box>

                <Chip label={rc.label} size="small" sx={{
                  bgcolor: rc.bg, color: rc.color, fontSize: 10, height: 22, fontWeight: 600, alignSelf: 'center',
                }} />
              </Box>
            );
          })
        )}
      </Card>

      {/* ===== REPLY DIALOG ===== */}
      <Dialog open={dialog.open} onClose={closeDialog} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ pb: 1 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            {dialog.order?.priority === 'urgent' && <Warning sx={{ color: '#DC2626', fontSize: 20 }} />}
            <Typography variant="h6" sx={{ fontWeight: 500 }}>{dialog.order?.subject}</Typography>
          </Box>
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
            From {dialog.order?.sender_name} · {dialog.order && timeAgo(dialog.order.created_at)}
          </Typography>
        </DialogTitle>
        <DialogContent dividers>
          {dialog.order?.priority === 'urgent' && (
            <Alert severity="error" icon={<Warning />} sx={{ mb: 2 }}>
              <Typography sx={{ fontSize: 13, fontWeight: 500 }}>URGENT ORDER</Typography>
              <Typography variant="caption">Requires immediate attention.</Typography>
            </Alert>
          )}

          <Typography sx={{ fontSize: 10, letterSpacing: 1, textTransform: 'uppercase', color: 'text.secondary', mb: 0.5 }}>
            Order message
          </Typography>
          <Typography sx={{
            fontSize: 13, whiteSpace: 'pre-wrap', mb: 2, p: 1.5,
            bgcolor: 'action.hover', borderRadius: 1,
          }}>
            {dialog.order?.message}
          </Typography>

          {dialog.order?.reply_status && dialog.order.reply_status !== 'pending' && (
            <Alert severity="success" sx={{ mb: 2 }}>
              <Typography sx={{ fontSize: 12, fontWeight: 500 }}>
                You replied: {(replyColors[dialog.order.reply_status] || replyColors.pending).label}
              </Typography>
              {dialog.order.reply_message && (
                <Typography variant="caption" sx={{ fontStyle: 'italic' }}>
                  "{dialog.order.reply_message}"
                </Typography>
              )}
              <Typography variant="caption" sx={{ display: 'block', mt: 0.5 }}>
                Replied {timeAgo(dialog.order.replied_at)}. You can update your reply below.
              </Typography>
            </Alert>
          )}

          <Typography sx={{ fontSize: 10, letterSpacing: 1, textTransform: 'uppercase', color: 'text.secondary', mb: 1 }}>
            Your reply
          </Typography>
          <ToggleButtonGroup
            exclusive size="small" fullWidth value={replyStatus}
            onChange={(e, val) => val && setReplyStatus(val)}
            sx={{ mb: 2, '& .MuiToggleButton-root': { flex: 1, py: 1, fontSize: 12 } }}
          >
            {replyOptions.map(opt => (
              <ToggleButton key={opt.value} value={opt.value} sx={{
                '&.Mui-selected': { bgcolor: opt.bg, color: opt.color }
              }}>
                {opt.icon}
                <Box component="span" sx={{ ml: 0.5 }}>{opt.label}</Box>
              </ToggleButton>
            ))}
          </ToggleButtonGroup>

          <Typography sx={{ fontSize: 10, letterSpacing: 1, textTransform: 'uppercase', color: 'text.secondary', mb: 0.5 }}>
            Notes (optional)
          </Typography>
          <TextField
            fullWidth multiline rows={3}
            value={replyMessage}
            onChange={(e) => setReplyMessage(e.target.value)}
            placeholder={
              replyStatus === 'need_info'
                ? 'What information do you need?'
                : replyStatus === 'yes_sir'
                ? 'Optional confirmation note...'
                : 'Add any notes for the commander...'
            }
            inputProps={{ maxLength: 500 }}
            helperText={`${replyMessage.length} / 500`}
          />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={closeDialog} disabled={submitting}>Close</Button>
          <Button
            variant="contained" onClick={submitReply} disabled={submitting}
            startIcon={submitting ? <CircularProgress size={14} color="inherit" /> : <CheckCircle />}
          >
            {submitting ? 'Sending...' : 'Send reply'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default OrdersInboxPage;
