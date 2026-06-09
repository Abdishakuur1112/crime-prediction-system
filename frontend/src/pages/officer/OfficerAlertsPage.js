import React, { useState, useEffect, useMemo } from 'react';
import {
  Box, Card, Typography, Chip, IconButton, Button, Divider,
  List, ListItem, ListItemText, ToggleButtonGroup, ToggleButton, CircularProgress,
} from '@mui/material';
import {
  NotificationsActive, Schedule, Warning, Whatshot, Refresh, DoneAll,
  FiberManualRecord, NotificationsNone, DeleteOutline, DeleteSweep,
} from '@mui/icons-material';
import { alertsAPI } from '../../services/api';

const timeAgo = (d) => {
  if (!d) return '';
  const s = Math.floor((Date.now() - new Date(d).getTime()) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
};

const STYLE = {
  overdue: { icon: <Schedule />, bg: '#FFFBEB', color: '#92400E', label: 'OVERTIME' },
  critical: { icon: <Warning />, bg: '#FEF2F2', color: '#991B1B', label: 'P1 CRITICAL' },
  cluster: { icon: <Whatshot />, bg: '#FFF7ED', color: '#9A3412', label: 'CLUSTER' },
  default: { icon: <NotificationsActive />, bg: '#EFF6FF', color: '#1E40AF', label: 'INFO' },
};
const styleFor = (c) => STYLE[c] || STYLE.default;

const OfficerAlertsPage = () => {
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');

  const fetchAlerts = async () => {
    setLoading(true);
    try {
      const res = await alertsAPI.list();
      setAlerts(res.data.alerts || []);
    } catch {
      setAlerts([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchAlerts(); }, []);

  const isUnread = (a) => a.is_read === 0 || a.is_read === false;

  const counts = useMemo(() => ({
    overdue: alerts.filter(a => a.category === 'overdue').length,
    critical: alerts.filter(a => a.category === 'critical').length,
    cluster: alerts.filter(a => a.category === 'cluster').length,
    unread: alerts.filter(isUnread).length,
  }), [alerts]);

  const visible = useMemo(
    () => (filter === 'all' ? alerts : alerts.filter(a => a.category === filter)),
    [alerts, filter]
  );

  const markRead = async (id) => {
    try {
      await alertsAPI.markRead(id);
      setAlerts(prev => prev.map(a => a.id === id ? { ...a, is_read: 1 } : a));
    } catch {}
  };

  const markAll = async () => {
    try {
      await alertsAPI.markAllRead();
      setAlerts(prev => prev.map(a => ({ ...a, is_read: 1 })));
    } catch {}
  };

  const handleDelete = async (id) => {
    try {
      await alertsAPI.remove(id);
      setAlerts(prev => prev.filter(a => a.id !== id));
    } catch {}
  };

  const handleClearAll = async () => {
    if (!window.confirm('Clear all alerts? This cannot be undone.')) return;
    try {
      await alertsAPI.clearAll();
      setAlerts([]);
    } catch {}
  };

  const summary = [
    { key: 'overdue', label: 'Overtime', value: counts.overdue, ...STYLE.overdue,
      hint: 'Commander not started in time' },
    { key: 'critical', label: 'P1 Critical', value: counts.critical, ...STYLE.critical,
      hint: 'Critical incidents' },
    { key: 'cluster', label: 'Clusters', value: counts.cluster, ...STYLE.cluster,
      hint: 'Repeated cases in an area' },
  ];

  return (
    <Box sx={{ maxWidth: 1000, mx: 'auto' }}>
      {/* Header */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 2, flexWrap: 'wrap', gap: 1 }}>
        <Box>
          <Typography variant="h5" sx={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: 1 }}>
            <NotificationsActive color="primary" /> Field Alerts
          </Typography>
          <Typography sx={{ fontSize: 12, color: 'text.secondary', textTransform: 'uppercase', letterSpacing: 0.5 }}>
            {counts.unread} unread · {alerts.length} total · overtime · critical · clusters
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 1 }}>
          <IconButton onClick={fetchAlerts} title="Refresh"><Refresh /></IconButton>
          <Button variant="outlined" size="small" startIcon={<DoneAll />}
            onClick={markAll} disabled={counts.unread === 0}>
            Mark all read
          </Button>
          <Button variant="outlined" size="small" color="error" startIcon={<DeleteSweep />}
            onClick={handleClearAll} disabled={alerts.length === 0}>
            Clear all
          </Button>
        </Box>
      </Box>

      {/* Summary cards */}
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, 1fr)' }, gap: 1.5, mb: 2 }}>
        {summary.map(s => (
          <Card key={s.key}
            onClick={() => setFilter(s.key)}
            sx={{
              p: 1.8, cursor: 'pointer', borderLeft: `4px solid ${s.color}`,
              outline: filter === s.key ? `2px solid ${s.color}` : 'none',
              transition: 'transform .1s', '&:hover': { transform: 'translateY(-2px)' },
            }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <Box sx={{ width: 34, height: 34, borderRadius: 1, bgcolor: s.bg, color: s.color,
                display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                {React.cloneElement(s.icon, { sx: { fontSize: 18 } })}
              </Box>
              <Box>
                <Typography sx={{ fontSize: 22, fontWeight: 700, color: s.color, lineHeight: 1 }}>{s.value}</Typography>
                <Typography sx={{ fontSize: 11, fontWeight: 600 }}>{s.label}</Typography>
              </Box>
            </Box>
            <Typography sx={{ fontSize: 10, color: 'text.secondary', mt: 0.6 }}>{s.hint}</Typography>
          </Card>
        ))}
      </Box>

      {/* Filter */}
      <Box sx={{ mb: 1.5 }}>
        <ToggleButtonGroup exclusive size="small" value={filter}
          onChange={(e, val) => val && setFilter(val)}
          sx={{ '& .MuiToggleButton-root': { px: 2, py: 0.5, fontSize: 12 } }}>
          <ToggleButton value="all">All</ToggleButton>
          <ToggleButton value="overdue" sx={{ '&.Mui-selected': { bgcolor: STYLE.overdue.bg, color: STYLE.overdue.color } }}>
            Overtime
          </ToggleButton>
          <ToggleButton value="critical" sx={{ '&.Mui-selected': { bgcolor: STYLE.critical.bg, color: STYLE.critical.color } }}>
            P1 Critical
          </ToggleButton>
          <ToggleButton value="cluster" sx={{ '&.Mui-selected': { bgcolor: STYLE.cluster.bg, color: STYLE.cluster.color } }}>
            Clusters
          </ToggleButton>
        </ToggleButtonGroup>
      </Box>

      {/* List */}
      <Card>
        {loading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}><CircularProgress /></Box>
        ) : visible.length === 0 ? (
          <Box sx={{ textAlign: 'center', py: 6, color: 'text.secondary' }}>
            <NotificationsNone sx={{ fontSize: 48, opacity: 0.4 }} />
            <Typography sx={{ mt: 1, fontSize: 14 }}>No alerts here.</Typography>
            <Typography sx={{ fontSize: 12 }}>
              You'll be alerted when a dispatched commander runs overtime, or for critical incidents and clusters.
            </Typography>
          </Box>
        ) : (
          <List disablePadding>
            {visible.map((a, i) => {
              const s = styleFor(a.category);
              const unread = isUnread(a);
              return (
                <React.Fragment key={a.id}>
                  {i > 0 && <Divider />}
                  <ListItem
                    sx={{
                      py: 1.8, px: 2,
                      bgcolor: unread ? 'action.hover' : 'transparent',
                      cursor: unread ? 'pointer' : 'default',
                      '&:hover': { bgcolor: 'action.hover' },
                    }}
                    onClick={() => unread && markRead(a.id)}
                  >
                    <Box sx={{
                      width: 38, height: 38, borderRadius: 1, mr: 2, flexShrink: 0,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      bgcolor: s.bg, color: s.color,
                    }}>
                      {React.cloneElement(s.icon, { sx: { fontSize: 20 } })}
                    </Box>
                    <ListItemText
                      primary={
                        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', mb: 0.3 }}>
                          <Chip label={s.label} size="small" sx={{ bgcolor: s.bg, color: s.color, fontWeight: 600, fontSize: 9, height: 18 }} />
                          {a.report_code && (
                            <Typography className="mono" sx={{ fontSize: 10, color: 'text.secondary' }}>{a.report_code}</Typography>
                          )}
                          {unread && <FiberManualRecord sx={{ fontSize: 8, color: 'error.main' }} />}
                        </Box>
                      }
                      secondary={<Typography sx={{ fontSize: 13, color: 'text.primary' }}>{a.message}</Typography>}
                    />
                    <Typography variant="caption" sx={{ fontSize: 10, color: 'text.secondary', whiteSpace: 'nowrap', ml: 1 }}>
                      {timeAgo(a.created_at)}
                    </Typography>
                    <IconButton size="small" sx={{ ml: 0.5 }} title="Delete"
                      onClick={(e) => { e.stopPropagation(); handleDelete(a.id); }}>
                      <DeleteOutline sx={{ fontSize: 17, color: 'text.secondary' }} />
                    </IconButton>
                  </ListItem>
                </React.Fragment>
              );
            })}
          </List>
        )}
      </Card>
    </Box>
  );
};

export default OfficerAlertsPage;
