import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Hash,
  Plus,
  Send,
  Trash2,
  Edit3,
  Smile,
  Search,
  MessageSquare,
  Kanban,
  PenTool,
  X,
  Check,
  CheckCheck,
  Paperclip,
} from 'lucide-react';
import { api } from '../../lib/api';
import { getSocket } from '../../lib/socket';

const QUICK_EMOJIS = ['👍', '❤️', '🚀', '🎉', '👀', '🔥'];

export default function ChatView({
  user,
  workspace,
  tasks = [],
  canvases = [],
  unreadByChannel = {},
  targetChannelId = null,
  onActiveChannelChange,
  onOpenTask,
  onJumpToCanvas,
}) {
  const [channels, setChannels] = useState([]);
  const [activeChannelId, setActiveChannelId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [typingUsers, setTypingUsers] = useState({});

  // Create / Rename channel modal
  const [channelModal, setChannelModal] = useState({ open: false, editing: null, name: '', description: '' });

  // Edit message state
  const [editingMsgId, setEditingMsgId] = useState(null);
  const [editingText, setEditingText] = useState('');

  // Attach Task / Canvas chip inside composer
  const [showAttachMenu, setShowAttachMenu] = useState(false);
  const [attachedTaskId, setAttachedTaskId] = useState(null);
  const [attachedCanvasId, setAttachedCanvasId] = useState(null);

  const messagesEndRef = useRef(null);
  const typingTimerRef = useRef(null);

  const currentUserId = user?.id || user?._id;
  const members = (workspace?.members || []).map((m) => m.user).filter(Boolean);

  // Load channels when workspace changes
  const loadChannels = useCallback(async () => {
    if (!workspace?._id) return;
    const res = await api.getChatChannels(workspace._id);
    setChannels(res.channels);
    setActiveChannelId((prev) =>
      res.channels.some((c) => c._id === prev) ? prev : res.channels[0]?._id || null
    );
  }, [workspace?._id]);

  useEffect(() => {
    loadChannels();
  }, [loadChannels]);

  useEffect(() => {
    if (targetChannelId && channels.some((c) => c._id === targetChannelId)) {
      setActiveChannelId(targetChannelId);
    }
  }, [targetChannelId, channels]);

  useEffect(() => {
    onActiveChannelChange?.(activeChannelId);
  }, [activeChannelId, onActiveChannelChange]);

  const activeChannel = channels.find((c) => c._id === activeChannelId) || null;

  // Load messages for activeChannel
  useEffect(() => {
    if (!activeChannelId) {
      setMessages([]);
      return;
    }
    api.getChatMessages(activeChannelId).then((res) => {
      setMessages(res.messages);
    });
  }, [activeChannelId]);

  // Auto scroll to bottom when messages arrive
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, activeChannelId]);

  // Socket.IO live channel sync + typing indicators
  useEffect(() => {
    if (!activeChannelId) return;
    const socket = getSocket();
    socket.emit('chat:join', activeChannelId);

    const onMessage = (msg) => {
      if (msg.channel !== activeChannelId) return;
      setMessages((prev) => (prev.some((m) => m._id === msg._id) ? prev : [...prev, msg]));
      if (String(msg.sender?._id || msg.sender) !== String(currentUserId)) {
        api.markChatChannelRead(activeChannelId).catch(() => {});
      }
    };

    const onUpdated = (msg) => {
      if (msg.channel !== activeChannelId) return;
      setMessages((prev) => prev.map((m) => (m._id === msg._id ? msg : m)));
    };

    const onDeleted = ({ messageId }) => {
      setMessages((prev) => prev.filter((m) => m._id !== messageId));
    };

    const onMessagesRead = ({ channelId, user: reader }) => {
      if (channelId !== activeChannelId || !reader?._id) return;
      setMessages((prev) =>
        prev.map((m) => {
          const senderId = String(m.sender?._id || m.sender);
          if (senderId === String(reader._id)) return m;
          const existing = m.readBy || [];
          if (existing.some((u) => String(u._id || u) === String(reader._id))) return m;
          return { ...m, readBy: [...existing, reader] };
        })
      );
    };

    const onTyping = ({ socketId, user: remoteUser, isTyping }) => {
      setTypingUsers((prev) => {
        const next = { ...prev };
        if (isTyping) next[socketId] = remoteUser.name;
        else delete next[socketId];
        return next;
      });
    };

    socket.on('chat:message', onMessage);
    socket.on('chat:message_updated', onUpdated);
    socket.on('chat:message_deleted', onDeleted);
    socket.on('chat:messages_read', onMessagesRead);
    socket.on('chat:typing', onTyping);

    return () => {
      socket.emit('chat:leave', activeChannelId);
      socket.off('chat:message', onMessage);
      socket.off('chat:message_updated', onUpdated);
      socket.off('chat:message_deleted', onDeleted);
      socket.off('chat:messages_read', onMessagesRead);
      socket.off('chat:typing', onTyping);
      setTypingUsers({});
    };
  }, [activeChannelId, currentUserId]);

  const emitTyping = (isTyping) => {
    if (!activeChannelId || !user) return;
    getSocket().emit('chat:typing', {
      channelId: activeChannelId,
      user: { name: user.name },
      isTyping,
    });
  };

  const handleTextChange = (val) => {
    setText(val);
    emitTyping(true);
    clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => emitTyping(false), 1200);
  };

  const handleSend = async (e) => {
    e?.preventDefault();
    if (!text.trim() || !activeChannelId) return;
    const payload = {
      text: text.trim(),
      linkedTaskId: attachedTaskId || null,
      linkedCanvasId: attachedCanvasId || null,
    };
    setText('');
    setAttachedTaskId(null);
    setAttachedCanvasId(null);
    emitTyping(false);

    const res = await api.sendChatMessage(activeChannelId, payload);
    setMessages((prev) => (prev.some((m) => m._id === res.message._id) ? prev : [...prev, res.message]));
  };

  const handleSaveChannel = async (e) => {
    e.preventDefault();
    if (!channelModal.name.trim() || !workspace?._id) return;
    if (channelModal.editing) {
      const res = await api.updateChatChannel(channelModal.editing._id, {
        name: channelModal.name.trim(),
        description: channelModal.description.trim(),
      });
      setChannels((prev) => prev.map((c) => (c._id === res.channel._id ? res.channel : c)));
    } else {
      const res = await api.createChatChannel({
        workspace: workspace._id,
        name: channelModal.name.trim(),
        description: channelModal.description.trim(),
        type: 'channel',
      });
      setChannels((prev) => [...prev, res.channel]);
      setActiveChannelId(res.channel._id);
    }
    setChannelModal({ open: false, editing: null, name: '', description: '' });
  };

  const handleDeleteChannel = async (id) => {
    if (!window.confirm('Delete this channel and all its messages?')) return;
    await api.deleteChatChannel(id);
    setChannels((prev) => {
      const next = prev.filter((c) => c._id !== id);
      if (activeChannelId === id) setActiveChannelId(next[0]?._id || null);
      return next;
    });
  };

  const handleOpenDm = async (teammate) => {
    if (!workspace?._id || !teammate?._id) return;
    const res = await api.createChatChannel({
      workspace: workspace._id,
      type: 'dm',
      participantId: teammate._id,
      name: teammate.name,
    });
    setChannels((prev) =>
      prev.some((c) => c._id === res.channel._id) ? prev : [...prev, res.channel]
    );
    setActiveChannelId(res.channel._id);
  };

  const handleEditMessage = async (id) => {
    if (!editingText.trim()) return;
    const res = await api.editChatMessage(id, editingText.trim());
    setMessages((prev) => prev.map((m) => (m._id === id ? res.message : m)));
    setEditingMsgId(null);
    setEditingText('');
  };

  const handleDeleteMessage = async (id) => {
    await api.deleteChatMessage(id);
    setMessages((prev) => prev.filter((m) => m._id !== id));
  };

  const handleReact = async (id, emoji) => {
    const res = await api.reactChatMessage(id, emoji);
    setMessages((prev) => prev.map((m) => (m._id === id ? res.message : m)));
  };

  const getChannelDisplayName = (ch) => {
    if (!ch) return '';
    if (ch.type === 'dm') {
      const other = (ch.participants || []).find((p) => (p._id || p) !== currentUserId);
      return other?.name || ch.name || 'Direct Message';
    }
    return ch.name;
  };

  const publicChannels = channels.filter((c) => c.type === 'channel');
  const dmChannels = channels.filter((c) => c.type === 'dm');
  const otherMembers = members.filter((m) => m._id !== currentUserId);

  const visibleMessages = searchQuery.trim()
    ? messages.filter(
        (m) =>
          m.text.toLowerCase().includes(searchQuery.toLowerCase()) ||
          m.sender?.name?.toLowerCase().includes(searchQuery.toLowerCase())
      )
    : messages;

  const attachedTask = tasks.find((t) => t._id === attachedTaskId);
  const attachedCanvas = canvases.find((c) => c._id === attachedCanvasId);
  const typingNames = Object.values(typingUsers);

  return (
    <div className="h-full flex overflow-hidden bg-[var(--bg-app)]">
      {/* Left Channels & DMs Sidebar */}
      <div className="w-64 border-r border-[var(--border-color)] bg-[var(--bg-sidebar)] flex flex-col shrink-0">
        <div className="p-3 border-b border-[var(--border-color)] flex items-center justify-between">
          <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
            Team Chats
          </span>
          <button
            onClick={() => setChannelModal({ open: true, editing: null, name: '', description: '' })}
            title="New Channel"
            className="p-1.5 rounded-lg bg-[var(--accent-soft)] text-[var(--accent)] hover:opacity-85 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-2.5 space-y-5">
          {/* Channels */}
          <div>
            <div className="px-2 mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Channels
            </div>
            <div className="space-y-0.5">
              {publicChannels.map((ch) => {
                const active = ch._id === activeChannelId;
                const unread = unreadByChannel[ch._id] || 0;
                return (
                  <div
                    key={ch._id}
                    onClick={() => setActiveChannelId(ch._id)}
                    className={`group flex items-center justify-between px-2.5 py-2 rounded-lg text-xs cursor-pointer transition ${
                      active
                        ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] border border-[var(--accent-border)] font-semibold'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] border border-transparent'
                    }`}
                  >
                    <span className="flex items-center gap-2 truncate">
                      <Hash className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'}`} />
                      <span className="truncate">{ch.name}</span>
                    </span>
                    <div className="flex items-center gap-1">
                      {unread > 0 && !active && (
                        <span className="min-w-[18px] h-4 px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center">
                          {unread}
                        </span>
                      )}
                      <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setChannelModal({
                            open: true,
                            editing: ch,
                            name: ch.name,
                            description: ch.description || '',
                          });
                        }}
                        title="Edit channel"
                        className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      >
                        <Edit3 className="w-3 h-3" />
                      </button>
                      {publicChannels.length > 1 && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteChannel(ch._id);
                          }}
                          title="Delete channel"
                          className="p-1 text-[var(--text-muted)] hover:text-rose-400"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Direct Messages */}
          <div>
            <div className="px-2 mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Direct Messages
            </div>
            <div className="space-y-0.5">
              {otherMembers.map((m) => {
                const existingDm = dmChannels.find((d) =>
                  (d.participants || []).some((p) => (p._id || p) === m._id)
                );
                const active = existingDm && existingDm._id === activeChannelId;
                const unread = existingDm ? unreadByChannel[existingDm._id] || 0 : 0;
                return (
                  <button
                    key={m._id}
                    onClick={() => handleOpenDm(m)}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs cursor-pointer transition ${
                      active
                        ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-semibold border border-[var(--border-color)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] border border-transparent'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-5 h-5 rounded-full text-[10px] font-bold text-white flex items-center justify-center shrink-0"
                        style={{ backgroundColor: m.avatarColor || '#D99B26' }}
                      >
                        {m.name?.charAt(0)}
                      </span>
                      <span className="truncate">{m.name}</span>
                    </span>
                    {unread > 0 && !active && (
                      <span className="min-w-[18px] h-4 px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                        {unread}
                      </span>
                    )}
                  </button>
                );
              })}
              {otherMembers.length === 0 && (
                <div className="px-2 py-2 text-[11px] text-[var(--text-muted)]">
                  Invite teammates in the Team tab to start 1-on-1 DMs.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Main Conversation Pane */}
      {activeChannel ? (
        <div className="flex-1 flex flex-col overflow-hidden">
          {/* Channel Header */}
          <div className="h-12 px-5 border-b border-[var(--border-color)] bg-[var(--bg-surface)] flex items-center justify-between gap-4 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              {activeChannel.type === 'channel' ? (
                <Hash className="w-4 h-4 text-[var(--accent)] shrink-0" />
              ) : (
                <MessageSquare className="w-4 h-4 text-[var(--accent)] shrink-0" />
              )}
              <h2 className="font-bold text-sm font-display text-[var(--text-primary)] truncate">
                {getChannelDisplayName(activeChannel)}
              </h2>
              {activeChannel.description && (
                <span className="hidden sm:inline text-xs text-[var(--text-muted)] truncate">
                  — {activeChannel.description}
                </span>
              )}
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search chat..."
                className="w-40 sm:w-52 pl-8 pr-3 py-1 rounded-lg bg-[var(--bg-input)] border border-[var(--border-color)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
              />
            </div>
          </div>

          {/* Messages Feed */}
          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {visibleMessages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center text-[var(--text-muted)] gap-2">
                <MessageSquare className="w-9 h-9 opacity-35" />
                <p className="text-sm font-medium text-[var(--text-secondary)]">
                  No messages in {activeChannel.type === 'channel' ? `#${activeChannel.name}` : getChannelDisplayName(activeChannel)} yet
                </p>
                <p className="text-xs">Send a message, attach a ClickUp task, or link a Figma board below.</p>
              </div>
            ) : (
              visibleMessages.map((msg) => {
                const isOwn = String(msg.sender?._id || msg.sender) === String(currentUserId);
                const isEditing = editingMsgId === msg._id;
                const readers = (msg.readBy || []).filter(
                  (u) => String(u._id || u) !== String(currentUserId)
                );
                const isViewed = readers.length > 0;

                return (
                  <div
                    key={msg._id}
                    className={`flex ${isOwn ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`group flex items-end gap-2.5 max-w-[82%] sm:max-w-[72%] ${
                        isOwn ? 'flex-row-reverse' : 'flex-row'
                      }`}
                    >
                      <div
                        className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold text-white shrink-0"
                        style={{ backgroundColor: msg.sender?.avatarColor || '#D99B26' }}
                      >
                        {msg.sender?.name?.charAt(0)?.toUpperCase() || 'U'}
                      </div>

                      <div className={`flex flex-col min-w-0 ${isOwn ? 'items-end' : 'items-start'}`}>
                        <div
                          className={`flex items-baseline gap-2 mb-1 px-1 ${
                            isOwn ? 'flex-row-reverse' : 'flex-row'
                          }`}
                        >
                          <span className="text-xs font-bold text-[var(--text-primary)]">
                            {isOwn ? 'You' : msg.sender?.name || 'Teammate'}
                          </span>
                          {!isOwn && msg.sender?.title && (
                            <span className="text-[10px] text-[var(--text-muted)]">{msg.sender.title}</span>
                          )}
                          <span className="text-[10px] text-[var(--text-muted)]">
                            {new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                          {isOwn && (
                            <span
                              title={
                                isViewed
                                  ? `Viewed by ${readers.map((r) => r.name || 'Teammate').join(', ')}`
                                  : 'Sent'
                              }
                              className="inline-flex items-center"
                            >
                              {isViewed ? (
                                <CheckCheck className="w-3.5 h-3.5 text-sky-400" />
                              ) : (
                                <Check className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                              )}
                            </span>
                          )}
                          {msg.edited && (
                            <span className="text-[10px] text-[var(--text-muted)] italic">(edited)</span>
                          )}
                        </div>

                        <div
                          className={`flex items-center gap-1.5 ${
                            isOwn ? 'flex-row-reverse' : 'flex-row'
                          }`}
                        >
                          <div
                            className={`px-3.5 py-2.5 rounded-2xl border shadow-xs ${
                              isOwn
                                ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] rounded-br-sm'
                                : 'bg-[var(--bg-surface)] border-[var(--border-color)] rounded-bl-sm'
                            }`}
                          >
                            {isEditing ? (
                              <div className="flex items-center gap-2 min-w-[200px]">
                                <input
                                  autoFocus
                                  value={editingText}
                                  onChange={(e) => setEditingText(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') handleEditMessage(msg._id);
                                    if (e.key === 'Escape') setEditingMsgId(null);
                                  }}
                                  className="flex-1 px-2.5 py-1 rounded-lg bg-[var(--bg-input)] border border-[var(--accent)] text-xs text-[var(--text-primary)] focus:outline-none"
                                />
                                <button
                                  onClick={() => handleEditMessage(msg._id)}
                                  className="p-1 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  onClick={() => setEditingMsgId(null)}
                                  className="p-1 rounded-lg bg-[var(--bg-elevated)] text-[var(--text-secondary)] cursor-pointer"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ) : (
                              <p className="text-sm text-[var(--text-primary)] whitespace-pre-wrap break-words leading-relaxed">
                                {msg.text}
                              </p>
                            )}

                            {/* Linked Task or Canvas Chips */}
                            {(msg.linkedTaskId || msg.linkedCanvasId) && (
                              <div className={`flex flex-wrap gap-2 mt-2 ${isOwn ? 'justify-end' : 'justify-start'}`}>
                                {msg.linkedTaskId && (
                                  <button
                                    onClick={() => {
                                      const found = tasks.find((t) => t._id === (msg.linkedTaskId._id || msg.linkedTaskId));
                                      if (found) onOpenTask(found);
                                    }}
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--accent-border)] text-[var(--accent)] text-xs font-medium cursor-pointer"
                                  >
                                    <Kanban className="w-3.5 h-3.5" />
                                    Task: {msg.linkedTaskId.title || 'View Task'}
                                  </button>
                                )}
                                {msg.linkedCanvasId && (
                                  <button
                                    onClick={() => onJumpToCanvas(msg.linkedCanvasId._id || msg.linkedCanvasId)}
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-color)] text-[var(--link-blue)] text-xs font-medium cursor-pointer"
                                  >
                                    <PenTool className="w-3.5 h-3.5" />
                                    Board: {msg.linkedCanvasId.title || 'Open Board'}
                                  </button>
                                )}
                              </div>
                            )}
                          </div>

                          {/* Hover Actions */}
                          {!isEditing && (
                            <div className="opacity-0 group-hover:opacity-100 flex items-center gap-0.5 bg-[var(--bg-elevated)] border border-[var(--border-color)] rounded-lg p-0.5 shadow-md transition shrink-0">
                              {QUICK_EMOJIS.slice(0, 3).map((em) => (
                                <button
                                  key={em}
                                  onClick={() => handleReact(msg._id, em)}
                                  className="px-1.5 py-1 rounded hover:bg-[var(--bg-hover)] text-xs cursor-pointer"
                                >
                                  {em}
                                </button>
                              ))}
                              {isOwn && (
                                <>
                                  <button
                                    onClick={() => {
                                      setEditingMsgId(msg._id);
                                      setEditingText(msg.text);
                                    }}
                                    title="Edit"
                                    className="p-1.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                                  >
                                    <Edit3 className="w-3 h-3" />
                                  </button>
                                  <button
                                    onClick={() => handleDeleteMessage(msg._id)}
                                    title="Delete"
                                    className="p-1.5 rounded text-[var(--text-muted)] hover:text-rose-400 hover:bg-[var(--bg-hover)] cursor-pointer"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                </>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Reactions */}
                        {msg.reactions?.length > 0 && (
                          <div className={`flex flex-wrap gap-1.5 mt-1.5 ${isOwn ? 'justify-end' : 'justify-start'}`}>
                            {msg.reactions.map((r) => {
                              const reacted = r.users?.some((u) => String(u._id || u) === String(currentUserId));
                              return (
                                <button
                                  key={r.emoji}
                                  onClick={() => handleReact(msg._id, r.emoji)}
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs border transition cursor-pointer ${
                                    reacted
                                      ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--text-primary)] font-semibold'
                                      : 'bg-[var(--bg-elevated)] border-[var(--border-color)] text-[var(--text-secondary)]'
                                  }`}
                                >
                                  <span>{r.emoji}</span>
                                  <span>{r.users?.length || 0}</span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Typing Indicator */}
          {typingNames.length > 0 && (
            <div className="px-6 py-1 text-[11px] text-[var(--accent)] italic">
              {typingNames.join(', ')} {typingNames.length === 1 ? 'is' : 'are'} typing...
            </div>
          )}

          {/* Composer */}
          <div className="p-4 border-t border-[var(--border-color)] bg-[var(--bg-surface)]">
            {(attachedTask || attachedCanvas) && (
              <div className="flex flex-wrap gap-2 mb-2.5">
                {attachedTask && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--accent-soft)] border border-[var(--accent-border)] text-xs text-[var(--accent)] font-medium">
                    <Kanban className="w-3 h-3" /> {attachedTask.title}
                    <button onClick={() => setAttachedTaskId(null)} className="cursor-pointer">
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}
                {attachedCanvas && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-color)] text-xs text-[var(--link-blue)] font-medium">
                    <PenTool className="w-3 h-3" /> {attachedCanvas.title}
                    <button onClick={() => setAttachedCanvasId(null)} className="cursor-pointer">
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}
              </div>
            )}

            <form onSubmit={handleSend} className="relative flex items-end gap-2">
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowAttachMenu((v) => !v)}
                  title="Attach Task or Design Board"
                  className="p-2.5 rounded-xl bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border-color)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <Paperclip className="w-4 h-4" />
                </button>

                {showAttachMenu && (
                  <div className="absolute bottom-12 left-0 w-72 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-color)] shadow-2xl p-3 z-40 space-y-3">
                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)] mb-1">
                        Link ClickUp Task
                      </div>
                      <select
                        value={attachedTaskId || ''}
                        onChange={(e) => {
                          setAttachedTaskId(e.target.value || null);
                          setShowAttachMenu(false);
                        }}
                        className="w-full px-2 py-1.5 rounded-lg bg-[var(--bg-input)] border border-[var(--border-color)] text-xs text-[var(--text-primary)]"
                      >
                        <option value="">None</option>
                        {tasks.map((t) => (
                          <option key={t._id} value={t._id}>
                            {t.title}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)] mb-1">
                        Link Design Board
                      </div>
                      <select
                        value={attachedCanvasId || ''}
                        onChange={(e) => {
                          setAttachedCanvasId(e.target.value || null);
                          setShowAttachMenu(false);
                        }}
                        className="w-full px-2 py-1.5 rounded-lg bg-[var(--bg-input)] border border-[var(--border-color)] text-xs text-[var(--text-primary)]"
                      >
                        <option value="">None</option>
                        {canvases.map((c) => (
                          <option key={c._id} value={c._id}>
                            {c.title}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}
              </div>

              <textarea
                rows={1}
                value={text}
                onChange={(e) => handleTextChange(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSend();
                  }
                }}
                placeholder={`Message ${activeChannel.type === 'channel' ? `#${activeChannel.name}` : getChannelDisplayName(activeChannel)}...`}
                className="flex-1 px-3.5 py-2.5 rounded-xl bg-[var(--bg-input)] border border-[var(--border-color)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)] resize-none"
              />

              <button
                type="button"
                onClick={() => setText((t) => t + ' 🚀')}
                title="Insert emoji"
                className="p-2.5 rounded-xl bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border-color)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer hidden sm:flex"
              >
                <Smile className="w-4 h-4" />
              </button>

              <button
                type="submit"
                disabled={!text.trim()}
                className="px-4 py-2.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
              >
                <Send className="w-3.5 h-3.5" />
                Send
              </button>
            </form>
          </div>
        </div>
      ) : (
        <div className="flex-1 flex items-center justify-center text-sm text-[var(--text-muted)]">
          Select or create a channel to start chatting.
        </div>
      )}

      {/* Create / Edit Channel Modal */}
      {channelModal.open && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-color)] shadow-2xl p-5 text-[var(--text-primary)]">
            <h3 className="font-bold text-base font-display mb-3">
              {channelModal.editing ? 'Edit Channel' : 'Create Chat Channel'}
            </h3>
            <form onSubmit={handleSaveChannel} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Channel Name</label>
                <input
                  type="text"
                  autoFocus
                  required
                  value={channelModal.name}
                  onChange={(e) => setChannelModal((p) => ({ ...p, name: e.target.value }))}
                  placeholder="e.g. design-reviews"
                  className="w-full px-3.5 py-2 rounded-lg bg-[var(--bg-input)] border border-[var(--border-color)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Topic / Description</label>
                <input
                  type="text"
                  value={channelModal.description}
                  onChange={(e) => setChannelModal((p) => ({ ...p, description: e.target.value }))}
                  placeholder="Optional channel topic"
                  className="w-full px-3.5 py-2 rounded-lg bg-[var(--bg-input)] border border-[var(--border-color)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setChannelModal({ open: false, editing: null, name: '', description: '' })}
                  className="px-3.5 py-2 rounded-lg bg-[var(--bg-elevated)] text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-semibold cursor-pointer"
                >
                  {channelModal.editing ? 'Save' : 'Create Channel'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
