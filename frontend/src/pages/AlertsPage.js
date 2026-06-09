import React, { useState, useEffect } from 'react';
import { alertsAPI, reportsAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';
import {
  Box, Card, Typography, List, ListItem, ListItemText, Divider, Chip,
  Button, CircularProgress, IconButton, Tooltip, ToggleButtonGroup, ToggleButton,
  Dialog, DialogTitle, DialogContent, DialogActions, TextField, Alert,
} from '@mui/material';
import {
  NotificationsActive, Whatshot, Warning, Refresh, DoneAll, CheckCircle, Schedule,
  FiberManualRecord, Edit, DeleteOutline, DeleteSweep,
} from '@mui/icons-material';

const AlertsPage = () => {
  const { isAdmin } = useAuth();
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');
  const [unreadCount, setUnreadCount] = useState(0);

  // Inline verification dialog state (admin clicking a pending_review alert)
  const [reviewDialog, setReviewDialog] = useState({ open: false, alert: null });
  const [decision, setDecision] = useState('resolved');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchAlerts = async () => {
    setLoading(true);
    try {
      const params = { limit: 100 };
      if (filter !== 'all') params.category = filter;
      const res = await alertsAPI.list(params);
      setAlerts(res.data.alerts || []);
      setUnreadCount(res.data.unread_count || 0);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchAlerts(); }, [filter]);

  const handleMarkAllRead = async () => {
    try {
      await alertsAPI.markAllRead();
      await fetchAlerts();
    } catch (err) {
      console.error(err);
    }
  };

  const handleDelete = async (id) => {
    try {
      await alertsAPI.remove(id);
      setAlerts(prev => prev.filter(a => a.id !== id));
    } catch (err) {
      console.error(err);
    }
  };

  const handleClearAll = async () => {
    if (!window.confirm('Clear all alerts? This cannot be undone.')) return;
    try {
      await alertsAPI.clearAll();
      setAlerts([]);
      setUnreadCount(0);
    } catch (err) {
      console.error(err);
    }
  };

  const handleMarkRead = async (id) => {
    try {
      await alertsAPI.markRead(id);
      setAlerts(alerts.map(a => a.id === id ? { ...a, is_read: 1 } : a));
      setUnreadCount(c => Math.max(0, c - 1));
    } catch (err) {
      console.error(err);
    }
  };

  // When admin clicks a pending_review alert, open the verify dialog inline
  const handleAlertClick = (alert) => {
    if (isAdmin && alert.category === 'pending_review' && alert.crime_report_id) {
      setReviewDialog({ open: true, alert });
      setDecision('resolved');
      setNotes('');
      // Mark as read immediately
      if (alert.is_read === 0 || alert.is_read === false) {
        handleMarkRead(alert.id);
      }
    } else if (alert.is_read === 0 || alert.is_read === false) {
      handleMarkRead(alert.id);
    }
  };

  const closeReview = () => {
    setReviewDialog({ open: false, alert: null });
    setNotes('');
  };

  const submitReview = async () => {
    if (!reviewDialog.alert?.crime_report_id) return;
    setSubmitting(true);
    try {
      await reportsAPI.updateStatus(reviewDialog.alert.crime_report_id, decision, notes);
      closeReview();
      await fetchAlerts();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to update status.');
    } finally {
      setSubmitting(false);
    }
  };

  const timeAgo = (date) => {
    const diff = (Date.now() - new Date(date)) / 1000;
    if (diff < 60) return 'just now';
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
    return `${Math.floor(diff / 86400)}d ago`;
  };

  const getAlertStyle = (category) => {
    if (category === 'cluster') {
      return { icon: <Whatshot />, bg: '#FFF7ED', color: '#9A3412', label: 'CLUSTER' };
    }
    if (category === 'critical') {
      return { icon: <Warning />, bg: '#FEF2F2', color: '#991B1B', label: 'P1 CRITICAL' };
    }
    if (category === 'pending_review') {
      return { icon: <Schedule />, bg: '#FEF9C3', color: '#854D0E', label: 'PENDING REVIEW' };
    }
    if (category === 'overdue') {
      return { icon: <Schedule />, bg: '#FFFBEB', color: '#92400E', label: 'OVERTIME' };
    }
    return { icon: <NotificationsActive />, bg: '#EFF6FF', color: '#1E40AF', label: 'INFO' };
  };

  if (loading) {
    return <Box sx={{ display: 'flex', justifyContent: 'center', mt: 10 }}><CircularProgress /></Box>;
  }

  return (
    <Box sx={{ maxWidth: 900 }}>
      {/* Header */}
      <Box sx={{ mb: 3, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <Box>
          <Typography variant="h5" sx={{ fontWeight: 500 }}>
            <NotificationsActive sx={{ fontSize: 22, mr: 1, verticalAlign: 'middle', color: 'primary.main' }} />
            Alerts
          </Typography>
          <Typography variant="caption" color="text.secondary" sx={{ letterSpacing: 1, textTransform: 'uppercase' }}>
            {unreadCount} unread · {alerts.length} total
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 1 }}>
          <Tooltip title="Refresh"><IconButton size="small" onClick={fetchAlerts}><Refresh /></IconButton></Tooltip>
          <Button size="small" startIcon={<DoneAll />} variant="outlined" onClick={handleMarkAllRead}>
            Mark all read
          </Button>
          <Button size="small" color="error" startIcon={<DeleteSweep />} variant="outlined"
            onClick={handleClearAll} disabled={alerts.length === 0}>
            Clear all
          </Button>
        </Box>
      </Box>

      {/* Filter */}
      <Box sx={{ mb: 2 }}>
        <ToggleButtonGroup
          exclusive size="small" value={filter}
          onChange={(e, val) => val && setFilter(val)}
          sx={{ '& .MuiToggleButton-root': { px: 2, py: 0.5, fontSize: 12 } }}
        >
          <ToggleButton value="all">All</ToggleButton>
          {!isAdmin && (
            <ToggleButton value="overdue" sx={{ '&.Mui-selected': { bgcolor: '#FFFBEB', color: '#92400E' } }}>
              Overtime
            </ToggleButton>
          )}
          <ToggleButton value="critical" sx={{ '&.Mui-selected': { bgcolor: '#FEF2F2', color: '#991B1B' } }}>
            P1 Critical
          </ToggleButton>
          <ToggleButton value="cluster" sx={{ '&.Mui-selected': { bgcolor: '#FFF7ED', color: '#9A3412' } }}>
            Clusters
          </ToggleButton>
          {isAdmin && (
            <ToggleButton value="pending_review" sx={{ '&.Mui-selected': { bgcolor: '#FEF9C3', color: '#854D0E' } }}>
              Pending review
            </ToggleButton>
          )}
        </ToggleButtonGroup>
      </Box>

      {/* Alerts list */}
      <Card sx={{ p: 0 }}>
        <List dense disablePadding>
          {alerts.length === 0 && (
            <Box sx={{ p: 5, textAlign: 'center', color: 'text.secondary' }}>
              <CheckCircle sx={{ fontSize: 48, opacity: 0.3, mb: 1 }} />
              <Typography variant="body2">No alerts to show.</Typography>
            </Box>
          )}
          {alerts.map((a, i) => {
            const style = getAlertStyle(a.category);
            const isUnread = a.is_read === 0 || a.is_read === false;
            return (
              <React.Fragment key={a.id}>
                {i > 0 && <Divider />}
                <ListItem
                  sx={{
                    py: 1.8, px: 2,
                    bgcolor: isUnread ? 'action.hover' : 'transparent',
                    cursor: (isUnread || (isAdmin && a.category === 'pending_review')) ? 'pointer' : 'default',
                    '&:hover': { bgcolor: 'action.hover' },
                  }}
                  onClick={() => handleAlertClick(a)}
                >
                  <Box sx={{
                    width: 38, height: 38, borderRadius: 1, mr: 2, flexShrink: 0,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    bgcolor: style.bg, color: style.color,
                  }}>
                    {React.cloneElement(style.icon, { sx: { fontSize: 20 } })}
                  </Box>
                  <ListItemText
                    primary={
                      <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', mb: 0.3 }}>
                        <Chip label={style.label} size="small" sx={{
                          bgcolor: style.bg, color: style.color,
                          fontWeight: 600, fontSize: 9, height: 18,
                        }} />
                        {a.report_code && (
                          <Typography className="mono" sx={{ fontSize: 10, color: 'text.secondary' }}>
                            {a.report_code}
                          </Typography>
                        )}
                        {isUnread && <FiberManualRecord sx={{ fontSize: 8, color: 'error.main' }} />}
                      </Box>
                    }
                    secondary={
                      <Typography sx={{ fontSize: 13, color: 'text.primary' }}>
                        {a.message}
                      </Typography>
                    }
                  />
                  <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 0.6, ml: 1 }}>
                    <Typography variant="caption" sx={{ fontSize: 10, color: 'text.secondary', whiteSpace: 'nowrap' }}>
                      {timeAgo(a.created_at)}
                    </Typography>
                    <IconButton size="small" title="Delete"
                      onClick={(e) => { e.stopPropagation(); handleDelete(a.id); }}>
                      <DeleteOutline sx={{ fontSize: 16, color: 'text.secondary' }} />
                    </IconButton>
                    {isAdmin && a.category === 'pending_review' && (
                      <Chip
                        label="Review"
                        size="small"
                        icon={<Edit sx={{ fontSize: 11 }} />}
                        sx={{
                          bgcolor: '#FEF9C3', color: '#854D0E',
                          fontSize: 9, height: 18, fontWeight: 600,
                          '& .MuiChip-icon': { color: '#854D0E', ml: 0.5 },
                        }}
                      />
                    )}
                  </Box>
                </ListItem>
              </React.Fragment>
            );
          })}
        </List>
      </Card>

      {alerts.some(a => a.is_read === 0 || a.is_read === false) && (
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1.5, textAlign: 'center' }}>
          {isAdmin
            ? 'Tap an alert to mark as read · Tap "Review" alerts to verify them'
            : 'Tap an unread alert to mark it as read'}
        </Typography>
      )}

      {/* ===== INLINE VERIFICATION DIALOG ===== */}
      <Dialog open={reviewDialog.open} onClose={closeReview} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ pb: 1 }}>
          <Typography variant="h6" sx={{ fontWeight: 500 }}>Verify Resolution</Typography>
          {reviewDialog.alert && (
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
              {reviewDialog.alert.report_code && (
                <span className="mono">{reviewDialog.alert.report_code} · </span>
              )}
              An officer has marked this incident as resolved
            </Typography>
          )}
        </DialogTitle>
        <DialogContent sx={{ pt: 2 }}>
          <Alert severity="warning" icon={<Schedule />} sx={{ mb: 2 }}>
            <Typography sx={{ fontSize: 13, fontWeight: 500 }}>
              Awaiting your verification
            </Typography>
            <Typography variant="caption">
              {reviewDialog.alert?.message}
            </Typography>
          </Alert>

          <Typography sx={{ fontSize: 11, letterSpacing: 1, textTransform: 'uppercase', color: 'text.secondary', mb: 1 }}>
            Decision
          </Typography>
          <ToggleButtonGroup
            exclusive size="small" fullWidth value={decision}
            onChange={(e, val) => val && setDecision(val)}
            sx={{ mb: 2, '& .MuiToggleButton-root': { flex: 1, py: 1, fontSize: 12 } }}
          >
            <ToggleButton value="in_progress" sx={{
              '&.Mui-selected': { bgcolor: '#FEF2F2', color: '#991B1B' }
            }}>
              <Edit sx={{ fontSize: 14, mr: 0.5 }} />
              Reject — needs more work
            </ToggleButton>
            <ToggleButton value="resolved" sx={{
              '&.Mui-selected': { bgcolor: '#F0FDF4', color: '#166534' }
            }}>
              <CheckCircle sx={{ fontSize: 14, mr: 0.5 }} />
              Approve & Resolve
            </ToggleButton>
          </ToggleButtonGroup>

          <Typography sx={{ fontSize: 11, letterSpacing: 1, textTransform: 'uppercase', color: 'text.secondary', mb: 0.5 }}>
            Verification notes (optional)
          </Typography>
          <TextField
            fullWidth multiline rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={decision === 'in_progress'
              ? 'Why is more work needed? (e.g. Need more evidence, witness statement missing)'
              : 'Add any verification notes...'}
            inputProps={{ maxLength: 500 }}
            helperText={`${notes.length} / 500 characters`}
          />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={closeReview} disabled={submitting}>Cancel</Button>
          <Button
            variant="contained"
            color={decision === 'in_progress' ? 'error' : 'primary'}
            onClick={submitReview}
            disabled={submitting}
            startIcon={submitting ? <CircularProgress size={14} color="inherit" /> : <CheckCircle />}
          >
            {submitting ? 'Submitting...' : decision === 'resolved' ? 'Approve' : 'Reject'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default AlertsPage;
