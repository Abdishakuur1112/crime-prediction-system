import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { chatAPI } from '../services/api';
import { getSocket } from '../services/socket';
import {
  Box, Card, Typography, TextField, IconButton, Avatar, CircularProgress,
  Tooltip, Chip,
} from '@mui/material';
import {
  Send, Forum, AdminPanelSettings, Person, Refresh, Shield, Star,
} from '@mui/icons-material';

// Deterministic avatar color from a name string
const avatarColor = (name) => {
  const colors = ['#103B70', '#DC2626', '#D97706', '#16A34A', '#7C3AED', '#0891B2', '#DB2777', '#65A30D'];
  let hash = 0;
  for (let i = 0; i < (name || '').length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  return colors[Math.abs(hash) % colors.length];
};

const initials = (name) => (name || '?').split(' ').map(p => p[0]).slice(0, 2).join('').toUpperCase();

const formatTime = (date) => {
  const d = new Date(date);
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  if (sameDay) return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' }) +
         ' ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
};

const ChatPage = () => {
  const { user } = useAuth();
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const scrollRef = useRef(null);
  const inputRef = useRef(null);

  const scrollToBottom = (smooth = true) => {
    requestAnimationFrame(() => {
      if (scrollRef.current) {
        scrollRef.current.scrollTo({
          top: scrollRef.current.scrollHeight,
          behavior: smooth ? 'smooth' : 'auto',
        });
      }
    });
  };

  const fetchMessages = async () => {
    try {
      const res = await chatAPI.list({ limit: 100 });
      setMessages(res.data.messages || []);
      setTimeout(() => scrollToBottom(false), 50);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchMessages(); }, []);

  // Real-time updates
  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;
    const onNew = (msg) => {
      setMessages(prev => {
        // Avoid duplicate if we already added it locally
        if (prev.some(m => m.id === msg.id)) return prev;
        return [...prev, msg];
      });
      setTimeout(() => scrollToBottom(), 50);
    };
    socket.on('chat_message', onNew);
    return () => socket.off('chat_message', onNew);
  }, []);

  const handleSend = async () => {
    const text = input.trim();
    if (!text || sending) return;
    setSending(true);
    try {
      const res = await chatAPI.send(text);
      setInput('');
      // Append immediately (socket may also deliver — dedupe in onNew)
      setMessages(prev => {
        if (prev.some(m => m.id === res.data.message.id)) return prev;
        return [...prev, res.data.message];
      });
      setTimeout(() => scrollToBottom(), 50);
      inputRef.current?.focus();
    } catch (err) {
      console.error(err);
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  // Group consecutive messages from the same sender
  const grouped = [];
  messages.forEach((m, i) => {
    const prev = messages[i - 1];
    const sameSender = prev && prev.user_id === m.user_id &&
      (new Date(m.created_at) - new Date(prev.created_at)) < 5 * 60 * 1000;
    grouped.push({ ...m, showHeader: !sameSender });
  });

  return (
    <Box sx={{ maxWidth: 900, height: 'calc(100vh - 130px)', display: 'flex', flexDirection: 'column' }}>
      {/* Header */}
      <Box sx={{ mb: 2, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <Box>
          <Typography variant="h5" sx={{ fontWeight: 500 }}>
            <Forum sx={{ fontSize: 22, mr: 1, verticalAlign: 'middle', color: 'primary.main' }} />
            Messages
          </Typography>
          <Typography variant="caption" color="text.secondary" sx={{ letterSpacing: 1, textTransform: 'uppercase' }}>
            General channel · All officers &amp; administrators
          </Typography>
        </Box>
        <Tooltip title="Refresh"><IconButton size="small" onClick={fetchMessages}><Refresh /></IconButton></Tooltip>
      </Box>

      <Card sx={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', p: 0 }}>
        {/* Messages scroll area */}
        <Box ref={scrollRef} sx={{ flex: 1, overflowY: 'auto', p: 2 }}>
          {loading ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 5 }}><CircularProgress /></Box>
          ) : grouped.length === 0 ? (
            <Box sx={{ textAlign: 'center', py: 6, color: 'text.secondary' }}>
              <Forum sx={{ fontSize: 48, opacity: 0.3, mb: 1 }} />
              <Typography variant="body2">No messages yet. Be the first to say something!</Typography>
            </Box>
          ) : (
            grouped.map((m) => {
              const isMe = m.user_id === user?.id;
              return (
                <Box key={m.id} sx={{
                  display: 'flex', mb: m.showHeader ? 1.5 : 0.4,
                  flexDirection: isMe ? 'row-reverse' : 'row',
                  alignItems: 'flex-start', gap: 1,
                }}>
                  {/* Avatar — only on first message of group */}
                  <Box sx={{ width: 36, flexShrink: 0 }}>
                    {m.showHeader && (
                      <Avatar sx={{ bgcolor: avatarColor(m.full_name), width: 36, height: 36, fontSize: 13 }}>
                        {initials(m.full_name)}
                      </Avatar>
                    )}
                  </Box>

                  <Box sx={{ maxWidth: '70%', minWidth: 0 }}>
                    {m.showHeader && (
                      <Box sx={{
                        display: 'flex', alignItems: 'center', gap: 0.8, mb: 0.4,
                        flexDirection: isMe ? 'row-reverse' : 'row',
                      }}>
                        <Typography sx={{ fontSize: 12, fontWeight: 600 }}>
                          {isMe ? 'You' : m.full_name}
                        </Typography>
                        {(() => {
                          const role = m.role;
                          let badge;
                          if (role === 'super_admin') {
                            badge = { label: 'Super Admin', icon: <Shield sx={{ fontSize: 11 }} />, bg: '#FEF3C7', color: '#92400E' };
                          } else if (role === 'admin') {
                            badge = { label: 'Admin', icon: <AdminPanelSettings sx={{ fontSize: 11 }} />, bg: '#FEF2F2', color: '#991B1B' };
                          } else if (role === 'commander') {
                            badge = { label: 'Commander', icon: <Star sx={{ fontSize: 11 }} />, bg: '#EDE9FE', color: '#5B21B6' };
                          } else {
                            badge = { label: m.district_name || 'Officer', icon: <Person sx={{ fontSize: 11 }} />, bg: '#F1F5F9', color: '#475569' };
                          }
                          return (
                            <Chip
                              icon={badge.icon}
                              label={badge.label} size="small"
                              sx={{
                                bgcolor: badge.bg, color: badge.color, fontSize: 9,
                                height: 16, fontWeight: 600,
                                '& .MuiChip-icon': { color: badge.color, ml: 0.4 },
                              }}
                            />
                          );
                        })()}
                        <Typography sx={{ fontSize: 10, color: 'text.secondary' }}>
                          {formatTime(m.created_at)}
                        </Typography>
                      </Box>
                    )}

                    <Box sx={{
                      px: 1.5, py: 0.9, borderRadius: 2,
                      bgcolor: isMe ? 'primary.main' : 'action.hover',
                      color: isMe ? 'primary.contrastText' : 'text.primary',
                      borderTopLeftRadius: !isMe && m.showHeader ? 4 : 16,
                      borderTopRightRadius: isMe && m.showHeader ? 4 : 16,
                      wordBreak: 'break-word',
                    }}>
                      <Typography sx={{ fontSize: 13.5, lineHeight: 1.45, whiteSpace: 'pre-wrap' }}>
                        {m.message}
                      </Typography>
                    </Box>
                  </Box>
                </Box>
              );
            })
          )}
        </Box>

        {/* Input row */}
        <Box sx={{ borderTop: '1px solid', borderColor: 'divider', p: 1.5, display: 'flex', gap: 1, alignItems: 'flex-end' }}>
          <TextField
            inputRef={inputRef}
            fullWidth multiline maxRows={4} size="small"
            placeholder="Type a message... (Enter to send, Shift+Enter for new line)"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={sending}
            inputProps={{ maxLength: 1000 }}
          />
          <Tooltip title="Send message">
            <span>
              <IconButton
                onClick={handleSend}
                disabled={!input.trim() || sending}
                color="primary"
                sx={{ bgcolor: 'primary.main', color: 'white',
                  '&:hover': { bgcolor: 'primary.dark' },
                  '&.Mui-disabled': { bgcolor: 'action.disabledBackground' },
                }}
              >
                {sending ? <CircularProgress size={18} color="inherit" /> : <Send sx={{ fontSize: 18 }} />}
              </IconButton>
            </span>
          </Tooltip>
        </Box>
      </Card>
    </Box>
  );
};

export default ChatPage;
