import React, { useState, useEffect } from 'react';
import {
  Box, Card, Typography, Table, TableBody, TableCell, TableHead, TableRow,
  Chip, TextField, MenuItem, Select, FormControl, InputLabel, CircularProgress,
  ToggleButton, ToggleButtonGroup, IconButton, Tooltip,
} from '@mui/material';
import {
  History, Search, Refresh, CheckCircle, ErrorOutline,
  Login, PersonAdd, Edit, Block, Delete, Key, Update,
  Send, Campaign, PictureAsPdf, Description, Report, Undo, AssignmentTurnedIn,
} from '@mui/icons-material';
import api from '../../services/api';

const ACTION_ICONS = {
  login: <Login sx={{ fontSize: 14 }} />,
  login_failed: <ErrorOutline sx={{ fontSize: 14 }} />,
  create_user: <PersonAdd sx={{ fontSize: 14 }} />,
  update_user: <Edit sx={{ fontSize: 14 }} />,
  suspend_user: <Block sx={{ fontSize: 14 }} />,
  unsuspend_user: <CheckCircle sx={{ fontSize: 14 }} />,
  reset_password: <Key sx={{ fontSize: 14 }} />,
  delete_user: <Delete sx={{ fontSize: 14 }} />,
  civilian_report_submitted: <Report sx={{ fontSize: 14 }} />,
  civilian_report_accepted: <AssignmentTurnedIn sx={{ fontSize: 14 }} />,
  civilian_report_rejected: <Block sx={{ fontSize: 14 }} />,
  report_created: <Description sx={{ fontSize: 14 }} />,
  report_generated: <PictureAsPdf sx={{ fontSize: 14 }} />,
  report_dispatched: <Send sx={{ fontSize: 14 }} />,
  report_reassigned: <Send sx={{ fontSize: 14 }} />,
  investigation_started: <Search sx={{ fontSize: 14 }} />,
  case_resolved: <CheckCircle sx={{ fontSize: 14 }} />,
  referred_back: <Undo sx={{ fontSize: 14 }} />,
  order_sent: <Campaign sx={{ fontSize: 14 }} />,
};

const ACTION_COLORS = {
  login: { bg: '#D1FAE5', color: '#065F46' },
  login_failed: { bg: '#FEE2E2', color: '#991B1B' },
  create_user: { bg: '#DBEAFE', color: '#1E3A8A' },
  update_user: { bg: '#FEF3C7', color: '#92400E' },
  suspend_user: { bg: '#FED7AA', color: '#9A3412' },
  unsuspend_user: { bg: '#D1FAE5', color: '#065F46' },
  reset_password: { bg: '#FEF3C7', color: '#92400E' },
  delete_user: { bg: '#FEE2E2', color: '#991B1B' },
  civilian_report_submitted: { bg: '#E0E7FF', color: '#3730A3' },
  civilian_report_accepted: { bg: '#D1FAE5', color: '#065F46' },
  civilian_report_rejected: { bg: '#FEE2E2', color: '#991B1B' },
  report_created: { bg: '#DBEAFE', color: '#1E40AF' },
  report_generated: { bg: '#F3E8FF', color: '#6B21A8' },
  report_dispatched: { bg: '#CFFAFE', color: '#155E75' },
  report_reassigned: { bg: '#CFFAFE', color: '#155E75' },
  investigation_started: { bg: '#FEF3C7', color: '#92400E' },
  case_resolved: { bg: '#D1FAE5', color: '#065F46' },
  referred_back: { bg: '#FFE4E6', color: '#9F1239' },
  order_sent: { bg: '#FCE7F3', color: '#9D174D' },
  default: { bg: '#F3F4F6', color: '#374151' },
};

const formatActionType = (t) => t?.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()) || '';

const ActivityLogsPage = () => {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [days, setDays] = useState(7);
  const [actionFilter, setActionFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const fetchLogs = async () => {
    setLoading(true);
    try {
      const params = { days, limit: 200 };
      if (actionFilter !== 'all') params.action_type = actionFilter;
      if (statusFilter !== 'all') params.status = statusFilter;
      if (search) params.search = search;

      const res = await api.get('/activity-logs', { params });
      setLogs(res.data.logs || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, [days, actionFilter, statusFilter]);  // eslint-disable-line

  const handleSearchKey = (e) => {
    if (e.key === 'Enter') fetchLogs();
  };

  const formatTime = (ts) => {
    const d = new Date(ts);
    const now = new Date();
    const diff = (now - d) / 1000;
    if (diff < 60) return `${Math.floor(diff)}s ago`;
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
    return d.toLocaleString('en-GB');
  };

  return (
    <Box>
      <Box sx={{ mb: 3, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <Box>
          <Typography variant="h5" sx={{ fontWeight: 500, display: 'flex', alignItems: 'center', gap: 1 }}>
            <History sx={{ color: '#1B3A6B' }} />
            Activity Logs
          </Typography>
          <Typography variant="caption" color="text.secondary" sx={{ letterSpacing: 1, textTransform: 'uppercase' }}>
            Audit trail · {logs.length} entries · last {days} days
          </Typography>
        </Box>
        <IconButton onClick={fetchLogs}><Refresh /></IconButton>
      </Box>

      <Card sx={{ p: 2, mb: 2, display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'center' }}>
        <FormControl size="small" sx={{ minWidth: 100 }}>
          <InputLabel>Days</InputLabel>
          <Select value={days} label="Days" onChange={(e) => setDays(e.target.value)}>
            <MenuItem value={1}>Today</MenuItem>
            <MenuItem value={7}>7 days</MenuItem>
            <MenuItem value={30}>30 days</MenuItem>
            <MenuItem value={90}>90 days</MenuItem>
          </Select>
        </FormControl>

        <FormControl size="small" sx={{ minWidth: 160 }}>
          <InputLabel>Action</InputLabel>
          <Select value={actionFilter} label="Action" onChange={(e) => setActionFilter(e.target.value)}>
            <MenuItem value="all">All actions</MenuItem>
            <MenuItem value="login">Login</MenuItem>
            <MenuItem value="login_failed">Failed login</MenuItem>
            <MenuItem value="create_user">User created</MenuItem>
            <MenuItem value="update_user">User updated</MenuItem>
            <MenuItem value="suspend_user">User suspended</MenuItem>
            <MenuItem value="unsuspend_user">User unsuspended</MenuItem>
            <MenuItem value="reset_password">Password reset</MenuItem>
            <MenuItem value="delete_user">User deleted</MenuItem>
            <MenuItem value="civilian_report_submitted">Civilian report submitted</MenuItem>
            <MenuItem value="civilian_report_accepted">Civilian report accepted</MenuItem>
            <MenuItem value="civilian_report_rejected">Civilian report rejected</MenuItem>
            <MenuItem value="report_created">Report filed</MenuItem>
            <MenuItem value="report_generated">Report generated (PDF)</MenuItem>
            <MenuItem value="report_dispatched">Dispatched to commander</MenuItem>
            <MenuItem value="investigation_started">Investigation started</MenuItem>
            <MenuItem value="case_resolved">Case resolved</MenuItem>
            <MenuItem value="referred_back">Referred back</MenuItem>
            <MenuItem value="order_sent">Order sent</MenuItem>
          </Select>
        </FormControl>

        <ToggleButtonGroup
          exclusive size="small" value={statusFilter}
          onChange={(e, val) => val && setStatusFilter(val)}
        >
          <ToggleButton value="all">All</ToggleButton>
          <ToggleButton value="success" sx={{ '&.Mui-selected': { bgcolor: '#D1FAE5', color: '#065F46' } }}>
            <CheckCircle sx={{ fontSize: 14, mr: 0.5 }} /> Success
          </ToggleButton>
          <ToggleButton value="failure" sx={{ '&.Mui-selected': { bgcolor: '#FEE2E2', color: '#991B1B' } }}>
            <ErrorOutline sx={{ fontSize: 14, mr: 0.5 }} /> Failure
          </ToggleButton>
        </ToggleButtonGroup>

        <TextField
          size="small" placeholder="Search description/user/target..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyPress={handleSearchKey}
          InputProps={{ startAdornment: <Search sx={{ fontSize: 18, mr: 0.5, color: 'text.secondary' }} /> }}
          sx={{ flex: 1, minWidth: 200 }}
        />
      </Card>

      <Card sx={{ overflow: 'auto' }}>
        {loading ? (
          <Box sx={{ p: 4, textAlign: 'center' }}>
            <CircularProgress />
          </Box>
        ) : logs.length === 0 ? (
          <Box sx={{ p: 4, textAlign: 'center', color: 'text.secondary' }}>
            <History sx={{ fontSize: 36, opacity: 0.4, mb: 1 }} />
            <Typography>No activity logs match the filter.</Typography>
          </Box>
        ) : (
          <Table size="small">
            <TableHead>
              <TableRow sx={{ bgcolor: 'action.hover' }}>
                <TableCell sx={{ fontSize: 10, letterSpacing: 1, textTransform: 'uppercase' }}>When</TableCell>
                <TableCell sx={{ fontSize: 10, letterSpacing: 1, textTransform: 'uppercase' }}>User</TableCell>
                <TableCell sx={{ fontSize: 10, letterSpacing: 1, textTransform: 'uppercase' }}>Action</TableCell>
                <TableCell sx={{ fontSize: 10, letterSpacing: 1, textTransform: 'uppercase' }}>Description</TableCell>
                <TableCell sx={{ fontSize: 10, letterSpacing: 1, textTransform: 'uppercase' }}>Target</TableCell>
                <TableCell sx={{ fontSize: 10, letterSpacing: 1, textTransform: 'uppercase' }}>IP</TableCell>
                <TableCell sx={{ fontSize: 10, letterSpacing: 1, textTransform: 'uppercase' }}>Status</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {logs.map(log => {
                const ac = ACTION_COLORS[log.action_type] || ACTION_COLORS.default;
                return (
                  <TableRow key={log.id} hover>
                    <TableCell sx={{ fontSize: 11, fontFamily: 'JetBrains Mono, monospace', color: 'text.secondary' }}>
                      <Tooltip title={new Date(log.created_at).toLocaleString()}>
                        <span>{formatTime(log.created_at)}</span>
                      </Tooltip>
                    </TableCell>
                    <TableCell>
                      <Typography sx={{ fontSize: 12, fontWeight: 500 }}>
                        {log.user_full_name || 'System'}
                      </Typography>
                      <Typography sx={{ fontSize: 10, color: 'text.secondary' }}>
                        {log.user_role || ''}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Chip
                        icon={ACTION_ICONS[log.action_type]}
                        label={formatActionType(log.action_type)}
                        size="small"
                        sx={{
                          bgcolor: ac.bg, color: ac.color,
                          fontSize: 10, height: 20, fontWeight: 500,
                        }}
                      />
                    </TableCell>
                    <TableCell sx={{ fontSize: 12, maxWidth: 300 }}>
                      {log.action_description}
                    </TableCell>
                    <TableCell sx={{ fontSize: 11, color: 'text.secondary' }}>
                      {log.target_label ? (
                        <Box>
                          <Typography sx={{ fontSize: 11 }}>{log.target_label}</Typography>
                          <Typography sx={{ fontSize: 9, color: 'text.disabled' }}>
                            {log.target_type} #{log.target_id}
                          </Typography>
                        </Box>
                      ) : '—'}
                    </TableCell>
                    <TableCell sx={{ fontSize: 10, fontFamily: 'JetBrains Mono, monospace', color: 'text.secondary' }}>
                      {log.ip_address || '—'}
                    </TableCell>
                    <TableCell>
                      {log.status === 'success' ? (
                        <CheckCircle sx={{ fontSize: 16, color: 'success.main' }} />
                      ) : (
                        <ErrorOutline sx={{ fontSize: 16, color: 'error.main' }} />
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </Card>
    </Box>
  );
};

export default ActivityLogsPage;
