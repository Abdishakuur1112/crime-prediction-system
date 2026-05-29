import React, { useState, useEffect } from 'react';
import { alertsAPI } from '../services/api';
import {
  Box, Card, Typography, List, ListItem, ListItemText, Divider, Chip,
  Button, CircularProgress, IconButton, Tooltip, ToggleButtonGroup, ToggleButton,
} from '@mui/material';
import {
  NotificationsActive, Whatshot, Warning, Refresh, DoneAll, CheckCircle,
  FiberManualRecord,
} from '@mui/icons-material';

const AlertsPage = () => {
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');
  const [unreadCount, setUnreadCount] = useState(0);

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

  const handleMarkRead = async (id) => {
    try {
      await alertsAPI.markRead(id);
      setAlerts(alerts.map(a => a.id === id ? { ...a, is_read: 1 } : a));
      setUnreadCount(c => Math.max(0, c - 1));
    } catch (err) {
      console.error(err);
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
          <ToggleButton value="critical" sx={{ '&.Mui-selected': { bgcolor: '#FEF2F2', color: '#991B1B' } }}>
            P1 Critical
          </ToggleButton>
          <ToggleButton value="cluster" sx={{ '&.Mui-selected': { bgcolor: '#FFF7ED', color: '#9A3412' } }}>
            Clusters
          </ToggleButton>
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
                    cursor: isUnread ? 'pointer' : 'default',
                    '&:hover': { bgcolor: 'action.hover' },
                  }}
                  onClick={() => isUnread && handleMarkRead(a.id)}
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
                  <Typography variant="caption" sx={{
                    fontSize: 10, color: 'text.secondary', whiteSpace: 'nowrap', ml: 1, alignSelf: 'flex-start',
                  }}>
                    {timeAgo(a.created_at)}
                  </Typography>
                </ListItem>
              </React.Fragment>
            );
          })}
        </List>
      </Card>

      {alerts.some(a => a.is_read === 0 || a.is_read === false) && (
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1.5, textAlign: 'center' }}>
          Tap an unread alert to mark it as read
        </Typography>
      )}
    </Box>
  );
};

export default AlertsPage;
