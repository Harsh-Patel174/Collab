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
  Pin,
  CornerUpLeft,
  Mic,
  Square,
  Image as ImageIcon,
  FileText,
  Download,
  Code2,
  Copy,
  Headphones,
  AtSign,
  Upload,
} from 'lucide-react';
import { api } from '../../lib/api';
import { getSocket } from '../../lib/socket';
import MentionTextarea, { renderTextWithMentions } from '../MentionTextarea';
import HuddlePanel from './HuddlePanel';

const QUICK_EMOJIS = ['👍', '❤️', '🚀', '🎉', '👀', '🔥'];
const MAX_CHAT_FILE_BYTES = 10 * 1024 * 1024;
const CODE_LANGUAGES = ['javascript', 'typescript', 'python', 'html', 'css', 'json', 'sql', 'bash', 'markdown'];

function formatBytes(bytes = 0) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDuration(sec = 0) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

export default function ChatView({
  user,
  workspace,
  activeProject = null,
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
  const [pinnedMessages, setPinnedMessages] = useState([]);
  const [showPinnedPanel, setShowPinnedPanel] = useState(false);

  const [text, setText] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [typingUsers, setTypingUsers] = useState({});
  const [composerError, setComposerError] = useState('');

  // Create / Rename channel modal
  const [channelModal, setChannelModal] = useState({ open: false, editing: null, name: '', description: '' });

  // Edit message state
  const [editingMsgId, setEditingMsgId] = useState(null);
  const [editingText, setEditingText] = useState('');

  // Composer attachments (Task / Canvas / Files / Images / Voice / Code)
  const [showAttachMenu, setShowAttachMenu] = useState(false);
  const [attachedTaskId, setAttachedTaskId] = useState(null);
  const [attachedCanvasId, setAttachedCanvasId] = useState(null);
  const [pendingAttachments, setPendingAttachments] = useState([]);
  const [dragOverFeed, setDragOverFeed] = useState(false);

  // Code snippet modal
  const [codeModal, setCodeModal] = useState({
    open: false,
    name: '',
    language: 'javascript',
    code: '',
    target: 'main', // 'main' | 'thread'
  });

  // Voice note recorder
  const [recordingTarget, setRecordingTarget] = useState(null); // null | 'main' | 'thread'
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const mediaRecorderRef = useRef(null);
  const voiceChunksRef = useRef([]);
  const voiceTimerRef = useRef(null);
  const recordingStartRef = useRef(0);

  // Thread drawer state
  const [threadParent, setThreadParent] = useState(null);
  const [threadReplies, setThreadReplies] = useState([]);
  const [threadLoading, setThreadLoading] = useState(false);
  const [threadText, setThreadText] = useState('');
  const [threadAttachments, setThreadAttachments] = useState([]);

  // Lightbox + copy feedback
  const [imageLightbox, setImageLightbox] = useState(null);
  const [copiedId, setCopiedId] = useState(null);

  // WebRTC Huddles state
  const [activeHuddle, setActiveHuddle] = useState(null); // { roomId, label, initialVideo }
  const [huddleRosterByRoom, setHuddleRosterByRoom] = useState({}); // roomId -> participant[]

  const messagesEndRef = useRef(null);
  const messageRefs = useRef({});
  const threadEndRef = useRef(null);
  const typingTimerRef = useRef(null);
  const fileInputRef = useRef(null);
  const fileUploadTargetRef = useRef('main');
  const mainComposerRef = useRef(null);
  const threadComposerRef = useRef(null);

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
    setThreadParent(null);
    setThreadReplies([]);
    setShowPinnedPanel(false);
  }, [activeChannelId, onActiveChannelChange]);

  const activeChannel = channels.find((c) => c._id === activeChannelId) || null;

  // Load messages + pinned announcements for activeChannel
  useEffect(() => {
    if (!activeChannelId) {
      setMessages([]);
      setPinnedMessages([]);
      return;
    }
    api.getChatMessages(activeChannelId).then((res) => {
      setMessages(res.messages || []);
      setPinnedMessages(res.pinnedMessages || []);
    });
  }, [activeChannelId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, activeChannelId]);

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [threadReplies.length, threadParent?._id]);

  // Workspace-wide Huddle state listener
  useEffect(() => {
    const socket = getSocket();
    const roomIds = [
      ...channels.map((c) => `channel:${c._id}`),
      ...(activeProject?._id ? [`space:${activeProject._id}`] : []),
    ];
    if (roomIds.length > 0) {
      socket.emit('huddle:get-state', { roomIds });
    }

    const onSnapshot = (snapshot) => {
      if (snapshot && typeof snapshot === 'object') {
        setHuddleRosterByRoom((prev) => ({ ...prev, ...snapshot }));
      }
    };
    const onRoomUpdated = ({ roomId, participants }) => {
      setHuddleRosterByRoom((prev) => ({ ...prev, [roomId]: participants || [] }));
    };

    socket.on('huddle:state-snapshot', onSnapshot);
    socket.on('huddle:room-updated', onRoomUpdated);
    return () => {
      socket.off('huddle:state-snapshot', onSnapshot);
      socket.off('huddle:room-updated', onRoomUpdated);
    };
  }, [channels, activeProject?._id]);

  // Socket.IO live channel sync + thread replies + pins + typing indicators
  useEffect(() => {
    if (!activeChannelId) return;
    const socket = getSocket();
    socket.emit('chat:join', activeChannelId);

    const onMessage = (msg) => {
      if (msg.channel !== activeChannelId || msg.parentMessage) return;
      setMessages((prev) => (prev.some((m) => m._id === msg._id) ? prev : [...prev, msg]));
      if (String(msg.sender?._id || msg.sender) !== String(currentUserId)) {
        api.markChatChannelRead(activeChannelId).catch(() => {});
      }
    };

    const onUpdated = (msg) => {
      if (msg.channel !== activeChannelId) return;
      if (msg.parentMessage) {
        setThreadReplies((prev) => prev.map((r) => (r._id === msg._id ? msg : r)));
        return;
      }
      setMessages((prev) => prev.map((m) => (m._id === msg._id ? msg : m)));
      setPinnedMessages((prev) => {
        const exists = prev.some((p) => p._id === msg._id);
        if (msg.pinned) {
          return exists ? prev.map((p) => (p._id === msg._id ? msg : p)) : [msg, ...prev];
        }
        return prev.filter((p) => p._id !== msg._id);
      });
      setThreadParent((prev) => (prev && prev._id === msg._id ? msg : prev));
    };

    const onThreadReply = ({ parentId, reply, parent }) => {
      if (parent && parent.channel === activeChannelId) {
        setMessages((prev) => prev.map((m) => (m._id === parent._id ? parent : m)));
      }
      setThreadParent((prev) => {
        if (!prev || String(prev._id) !== String(parentId)) return prev;
        setThreadReplies((rPrev) =>
          rPrev.some((r) => r._id === reply._id) ? rPrev : [...rPrev, reply]
        );
        return parent || prev;
      });
    };

    const onDeleted = ({ messageId, parentMessage }) => {
      if (parentMessage) {
        setThreadReplies((prev) => prev.filter((r) => r._id !== messageId));
        return;
      }
      setMessages((prev) => prev.filter((m) => m._id !== messageId));
      setPinnedMessages((prev) => prev.filter((p) => p._id !== messageId));
      setThreadParent((prev) => (prev && prev._id === messageId ? null : prev));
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
    socket.on('chat:thread_reply', onThreadReply);
    socket.on('chat:message_deleted', onDeleted);
    socket.on('chat:messages_read', onMessagesRead);
    socket.on('chat:typing', onTyping);

    return () => {
      socket.emit('chat:leave', activeChannelId);
      socket.off('chat:message', onMessage);
      socket.off('chat:message_updated', onUpdated);
      socket.off('chat:thread_reply', onThreadReply);
      socket.off('chat:message_deleted', onDeleted);
      socket.off('chat:messages_read', onMessagesRead);
      socket.off('chat:typing', onTyping);
      setTypingUsers({});
    };
  }, [activeChannelId, currentUserId]);

  // Cleanup recorder on unmount
  useEffect(() => {
    return () => {
      clearInterval(voiceTimerRef.current);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    };
  }, []);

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

  const stageFiles = async (fileList, target = 'main') => {
    setComposerError('');
    const files = Array.from(fileList || []);
    if (files.length === 0) return;

    const prepared = [];
    for (const file of files.slice(0, 5)) {
      if (file.size > MAX_CHAT_FILE_BYTES) {
        setComposerError(`"${file.name}" exceeds the 10 MB upload limit.`);
        continue;
      }
      const dataUrl = await readFileAsDataUrl(file);
      const isImage = file.type.startsWith('image/');
      prepared.push({
        kind: isImage ? 'image' : 'file',
        name: file.name || (isImage ? 'screenshot.png' : 'attachment'),
        mimeType: file.type || 'application/octet-stream',
        size: file.size || 0,
        data: dataUrl,
      });
    }

    if (prepared.length === 0) return;
    if (target === 'thread') {
      setThreadAttachments((prev) => [...prev, ...prepared].slice(0, 6));
    } else {
      setPendingAttachments((prev) => [...prev, ...prepared].slice(0, 6));
    }
  };

  const handlePaste = async (e, target = 'main') => {
    const items = Array.from(e.clipboardData?.items || []);
    const imageItems = items.filter((item) => item.kind === 'file' && item.type.startsWith('image/'));
    if (imageItems.length === 0) return;
    e.preventDefault();
    const files = imageItems.map((it) => it.getAsFile()).filter(Boolean);
    await stageFiles(files, target);
  };

  const startVoiceRecording = async (target = 'main') => {
    setComposerError('');
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setComposerError('Voice recording is not supported in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : '';
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      voiceChunksRef.current = [];
      recordingStartRef.current = Date.now();
      setRecordingSeconds(0);
      setRecordingTarget(target);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) voiceChunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        clearInterval(voiceTimerRef.current);
        stream.getTracks().forEach((t) => t.stop());
        const duration = Math.max(1, Math.round((Date.now() - recordingStartRef.current) / 1000));
        const chunks = voiceChunksRef.current;
        const cancelled = recorder._cancelled;
        setRecordingTarget(null);
        setRecordingSeconds(0);
        if (cancelled || chunks.length === 0) return;

        const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
        const dataUrl = await readFileAsDataUrl(blob);
        const voiceAttachment = {
          kind: 'voice',
          name: `Voice Note (${formatDuration(duration)})`,
          mimeType: blob.type || 'audio/webm',
          size: blob.size,
          duration,
          data: dataUrl,
        };
        if (target === 'thread') {
          setThreadAttachments((prev) => [...prev, voiceAttachment].slice(0, 6));
        } else {
          setPendingAttachments((prev) => [...prev, voiceAttachment].slice(0, 6));
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      voiceTimerRef.current = setInterval(() => {
        setRecordingSeconds((s) => s + 1);
      }, 1000);
    } catch {
      setComposerError('Microphone permission denied or no microphone available.');
      setRecordingTarget(null);
    }
  };

  const stopVoiceRecording = (cancel = false) => {
    const rec = mediaRecorderRef.current;
    if (!rec) return;
    rec._cancelled = cancel;
    if (rec.state !== 'inactive') rec.stop();
  };

  const handleSend = async (e) => {
    e?.preventDefault();
    if ((!text.trim() && pendingAttachments.length === 0) || !activeChannelId) return;
    setComposerError('');
    const payload = {
      text: text.trim(),
      attachments: pendingAttachments,
      linkedTaskId: attachedTaskId || null,
      linkedCanvasId: attachedCanvasId || null,
    };
    setText('');
    setPendingAttachments([]);
    setAttachedTaskId(null);
    setAttachedCanvasId(null);
    emitTyping(false);

    try {
      const res = await api.sendChatMessage(activeChannelId, payload);
      setMessages((prev) => (prev.some((m) => m._id === res.message._id) ? prev : [...prev, res.message]));
    } catch (err) {
      setComposerError(err.message || 'Failed to send message');
    }
  };

  const openThread = async (msg) => {
    setThreadParent(msg);
    setThreadLoading(true);
    setThreadText('');
    setThreadAttachments([]);
    try {
      const res = await api.getChatThreadReplies(msg._id);
      if (res?.parent) setThreadParent(res.parent);
      setThreadReplies(res?.replies || []);
    } catch {
      setThreadReplies([]);
    } finally {
      setThreadLoading(false);
    }
  };

  const handleSendThreadReply = async (e) => {
    e?.preventDefault();
    if (!threadParent || !activeChannelId) return;
    if (!threadText.trim() && threadAttachments.length === 0) return;

    const payload = {
      text: threadText.trim(),
      attachments: threadAttachments,
      parentMessage: threadParent._id,
    };
    setThreadText('');
    setThreadAttachments([]);

    try {
      const res = await api.sendChatMessage(activeChannelId, payload);
      setThreadReplies((prev) => (prev.some((r) => r._id === res.message._id) ? prev : [...prev, res.message]));
      setMessages((prev) =>
        prev.map((m) =>
          m._id === threadParent._id ? { ...m, replyCount: (m.replyCount || 0) + 1 } : m
        )
      );
      setThreadParent((p) => (p ? { ...p, replyCount: (p.replyCount || 0) + 1 } : p));
    } catch (err) {
      setComposerError(err.message || 'Failed to send thread reply');
    }
  };

  const handleTogglePin = async (msgId) => {
    try {
      const res = await api.togglePinChatMessage(msgId);
      const updated = res.message;
      setMessages((prev) => prev.map((m) => (m._id === msgId ? updated : m)));
      setPinnedMessages((prev) => {
        const exists = prev.some((p) => p._id === msgId);
        if (updated.pinned) {
          return exists ? prev.map((p) => (p._id === msgId ? updated : p)) : [updated, ...prev];
        }
        return prev.filter((p) => p._id !== msgId);
      });
    } catch (err) {
      setComposerError(err.message || 'Failed to toggle pin');
    }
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
    setThreadReplies((prev) => prev.map((r) => (r._id === id ? res.message : r)));
    setEditingMsgId(null);
    setEditingText('');
  };

  const handleDeleteMessage = async (id) => {
    await api.deleteChatMessage(id);
    setMessages((prev) => prev.filter((m) => m._id !== id));
    setPinnedMessages((prev) => prev.filter((p) => p._id !== id));
    setThreadReplies((prev) => prev.filter((r) => r._id !== id));
    if (threadParent?._id === id) setThreadParent(null);
  };

  const handleReact = async (id, emoji) => {
    const res = await api.reactChatMessage(id, emoji);
    setMessages((prev) => prev.map((m) => (m._id === id ? res.message : m)));
    setThreadReplies((prev) => prev.map((r) => (r._id === id ? res.message : r)));
  };

  const downloadAttachment = (att) => {
    const a = document.createElement('a');
    a.href = att.data;
    a.download = att.name || 'attachment';
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const copyCodeAttachment = (attId, codeText) => {
    navigator.clipboard?.writeText(codeText || '').catch(() => {});
    setCopiedId(attId);
    setTimeout(() => setCopiedId(null), 1500);
  };

  const renderAttachments = (attachments = [], isOwn = false) => {
    if (!attachments || attachments.length === 0) return null;
    return (
      <div className={`mt-2 space-y-2 ${isOwn ? 'items-end' : 'items-start'}`}>
        {attachments.map((att, idx) => {
          const key = att._id || `${att.kind}-${idx}`;
          if (att.kind === 'image') {
            return (
              <div key={key} className="group/img relative inline-block max-w-xs sm:max-w-sm">
                <img
                  src={att.data}
                  alt={att.name || 'Shared image'}
                  onClick={() => setImageLightbox({ src: att.data, name: att.name })}
                  className="max-h-64 rounded-xl border border-[var(--border-color)] object-cover cursor-pointer hover:opacity-95 shadow-sm"
                />
                <button
                  type="button"
                  onClick={() => downloadAttachment(att)}
                  title="Download image"
                  className="opacity-0 group-hover/img:opacity-100 absolute top-2 right-2 p-1.5 rounded-lg bg-black/65 text-white hover:bg-black/85 transition cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          }

          if (att.kind === 'voice') {
            return (
              <div
                key={key}
                className="flex flex-col gap-1 p-2.5 rounded-xl bg-[var(--bg-app)]/70 border border-[var(--border-color)] min-w-[230px]"
              >
                <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)] font-medium">
                  <span className="flex items-center gap-1.5">
                    <Mic className="w-3.5 h-3.5 text-[var(--accent)]" />
                    Voice Note
                  </span>
                  <span className="font-mono text-[var(--text-muted)]">
                    {formatDuration(att.duration || 0)}
                  </span>
                </div>
                <audio controls src={att.data} className="w-full h-8" />
              </div>
            );
          }

          if (att.kind === 'code') {
            return (
              <div
                key={key}
                className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-app)] overflow-hidden text-left max-w-md sm:max-w-lg"
              >
                <div className="px-3 py-1.5 border-b border-[var(--border-color)] bg-[var(--bg-elevated)] flex items-center justify-between gap-2 text-[11px]">
                  <span className="flex items-center gap-1.5 font-mono text-[var(--text-secondary)] truncate">
                    <Code2 className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                    {att.name || att.language || 'snippet'}
                  </span>
                  <button
                    type="button"
                    onClick={() => copyCodeAttachment(key, att.data)}
                    className="flex items-center gap-1 text-[10px] font-semibold text-[var(--text-muted)] hover:text-[var(--accent)] cursor-pointer shrink-0"
                  >
                    {copiedId === key ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-400" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" /> Copy
                      </>
                    )}
                  </button>
                </div>
                <pre className="p-3 text-xs font-mono text-[var(--text-primary)] overflow-x-auto max-h-60 leading-relaxed">
                  <code>{att.data}</code>
                </pre>
              </div>
            );
          }

          return (
            <div
              key={key}
              className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl bg-[var(--bg-app)]/70 border border-[var(--border-color)] max-w-xs"
            >
              <div className="flex items-center gap-2 min-w-0">
                <FileText className="w-4 h-4 text-[var(--accent)] shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                    {att.name || 'Document'}
                  </div>
                  <div className="text-[10px] text-[var(--text-muted)]">
                    {formatBytes(att.size || 0)}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => downloadAttachment(att)}
                title="Download file"
                className="p-1.5 rounded-lg bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-[var(--accent)] cursor-pointer shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    );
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
          m.text?.toLowerCase().includes(searchQuery.toLowerCase()) ||
          m.sender?.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
          (m.attachments || []).some((a) => a.name?.toLowerCase().includes(searchQuery.toLowerCase()))
      )
    : messages;

  const attachedTask = tasks.find((t) => t._id === attachedTaskId);
  const attachedCanvas = canvases.find((c) => c._id === attachedCanvasId);
  const typingNames = Object.values(typingUsers);

  const channelHuddleRoomId = activeChannel ? `channel:${activeChannel._id}` : null;
  const channelHuddlePeers = channelHuddleRoomId ? huddleRosterByRoom[channelHuddleRoomId] || [] : [];
  const spaceHuddleRoomId = activeProject?._id ? `space:${activeProject._id}` : null;
  const spaceHuddlePeers = spaceHuddleRoomId ? huddleRosterByRoom[spaceHuddleRoomId] || [] : [];

  return (
    <div className="h-full flex overflow-hidden bg-[var(--bg-app)]">
      {/* Hidden file picker for screenshots / docs */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        className="hidden"
        accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.md,.csv,.json,.zip"
        onChange={async (e) => {
          await stageFiles(e.target.files, fileUploadTargetRef.current);
          e.target.value = '';
        }}
      />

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
                const chHuddleCount = (huddleRosterByRoom[`channel:${ch._id}`] || []).length;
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
                      {chHuddleCount > 0 && (
                        <span
                          title={`${chHuddleCount} in huddle`}
                          className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 text-[10px] font-bold"
                        >
                          <Headphones className="w-2.5 h-2.5" />
                          {chHuddleCount}
                        </span>
                      )}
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

          {/* Space Huddle Shortcut */}
          {activeProject?._id && (
            <div className="pt-2 border-t border-[var(--border-color)]">
              <button
                type="button"
                onClick={() =>
                  setActiveHuddle((prev) =>
                    prev?.roomId === spaceHuddleRoomId
                      ? null
                      : {
                          roomId: spaceHuddleRoomId,
                          label: `Space: ${activeProject.name}`,
                          initialVideo: false,
                        }
                  )
                }
                className={`w-full px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-between cursor-pointer transition ${
                  activeHuddle?.roomId === spaceHuddleRoomId || spaceHuddlePeers.length > 0
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400'
                    : 'bg-[var(--bg-surface)] border-[var(--border-color)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                <span className="flex items-center gap-2 truncate">
                  <Headphones className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{activeProject.name} Huddle</span>
                </span>
                {spaceHuddlePeers.length > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-emerald-500 text-white text-[10px]">
                    {spaceHuddlePeers.length}
                  </span>
                )}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Main Conversation Pane */}
      {activeChannel ? (
        <div
          className="flex-1 flex flex-col overflow-hidden relative"
          onDragOver={(e) => {
            e.preventDefault();
            setDragOverFeed(true);
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget)) setDragOverFeed(false);
          }}
          onDrop={async (e) => {
            e.preventDefault();
            setDragOverFeed(false);
            if (e.dataTransfer?.files?.length) {
              await stageFiles(e.dataTransfer.files, 'main');
            }
          }}
        >
          {dragOverFeed && (
            <div className="absolute inset-3 z-40 rounded-2xl border-2 border-dashed border-[var(--accent)] bg-[var(--bg-surface)]/90 backdrop-blur-xs flex flex-col items-center justify-center gap-2 pointer-events-none">
              <Upload className="w-9 h-9 text-[var(--accent)]" />
              <div className="text-sm font-bold font-display text-[var(--text-primary)]">
                Drop images or documents to share in #{getChannelDisplayName(activeChannel)}
              </div>
            </div>
          )}

          {/* Channel Header */}
          <div className="h-12 px-5 border-b border-[var(--border-color)] bg-[var(--bg-surface)] flex items-center justify-between gap-3 shrink-0">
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
                <span className="hidden md:inline text-xs text-[var(--text-muted)] truncate">
                  — {activeChannel.description}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              {pinnedMessages.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowPinnedPanel((v) => !v)}
                  className={`px-2.5 py-1 rounded-lg border text-xs font-medium flex items-center gap-1.5 cursor-pointer transition ${
                    showPinnedPanel
                      ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent)]'
                      : 'bg-[var(--bg-elevated)] border-[var(--border-color)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Pin className="w-3 h-3" />
                  <span>{pinnedMessages.length} Pinned</span>
                </button>
              )}

              <button
                type="button"
                onClick={() =>
                  setActiveHuddle((prev) =>
                    prev?.roomId === channelHuddleRoomId
                      ? null
                      : {
                          roomId: channelHuddleRoomId,
                          label:
                            activeChannel.type === 'channel'
                              ? `#${activeChannel.name}`
                              : getChannelDisplayName(activeChannel),
                          initialVideo: false,
                        }
                  )
                }
                title="Start or join WebRTC Audio/Video/Screen Huddle"
                className={`px-2.5 py-1 rounded-lg border text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition ${
                  activeHuddle?.roomId === channelHuddleRoomId || channelHuddlePeers.length > 0
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400'
                    : 'bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border-[var(--border-color)] text-[var(--text-primary)]'
                }`}
              >
                <Headphones className="w-3.5 h-3.5" />
                <span>
                  {activeHuddle?.roomId === channelHuddleRoomId
                    ? 'In Huddle'
                    : channelHuddlePeers.length > 0
                    ? `Join Huddle (${channelHuddlePeers.length})`
                    : 'Huddle'}
                </span>
              </button>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search chat..."
                  className="w-32 sm:w-48 pl-8 pr-3 py-1 rounded-lg bg-[var(--bg-input)] border border-[var(--border-color)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                />
              </div>
            </div>
          </div>

          {/* Live WebRTC Huddle Bar */}
          {activeHuddle && (
            <HuddlePanel
              roomId={activeHuddle.roomId}
              roomLabel={activeHuddle.label}
              workspaceId={workspace?._id}
              user={user}
              initialVideo={activeHuddle.initialVideo}
              onClose={() => setActiveHuddle(null)}
            />
          )}

          {/* Expandable Pinned Messages Banner */}
          {showPinnedPanel && pinnedMessages.length > 0 && (
            <div className="border-b border-[var(--border-color)] bg-[var(--accent-soft)]/25 px-5 py-3 space-y-2 max-h-56 overflow-y-auto shrink-0">
              <div className="flex items-center justify-between text-xs font-bold text-[var(--accent)]">
                <span className="flex items-center gap-1.5">
                  <Pin className="w-3.5 h-3.5" />
                  Pinned Announcements ({pinnedMessages.length})
                </span>
                <button
                  type="button"
                  onClick={() => setShowPinnedPanel(false)}
                  className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="space-y-1.5">
                {pinnedMessages.map((pm) => (
                  <div
                    key={pm._id}
                    onClick={() =>
                      messageRefs.current[pm._id]?.scrollIntoView({
                        behavior: 'smooth',
                        block: 'center',
                      })
                    }
                    className="p-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-color)] hover:border-[var(--accent)] flex items-start justify-between gap-3 cursor-pointer transition text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-[var(--text-primary)]">
                        {pm.sender?.name || 'Teammate'}{' '}
                        <span className="text-[10px] font-normal text-[var(--text-muted)]">
                          • {new Date(pm.createdAt).toLocaleDateString()}
                        </span>
                      </div>
                      <p className="text-[var(--text-secondary)] truncate mt-0.5">
                        {pm.text || `${pm.attachments?.length || 1} attachment(s)`}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleTogglePin(pm._id);
                      }}
                      title="Unpin"
                      className="text-[var(--text-muted)] hover:text-rose-400 p-1 cursor-pointer shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Messages Feed */}
          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {visibleMessages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center text-[var(--text-muted)] gap-2">
                <MessageSquare className="w-9 h-9 opacity-35" />
                <p className="text-sm font-medium text-[var(--text-secondary)]">
                  No messages in{' '}
                  {activeChannel.type === 'channel'
                    ? `#${activeChannel.name}`
                    : getChannelDisplayName(activeChannel)}{' '}
                  yet
                </p>
                <p className="text-xs">
                  Send a message, paste screenshots, share code/voice notes, @mention teammates, or start a Huddle.
                </p>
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
                    ref={(el) => {
                      if (el) messageRefs.current[msg._id] = el;
                    }}
                    className={`flex ${isOwn ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`group flex items-end gap-2.5 max-w-[85%] sm:max-w-[74%] ${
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
                            {new Date(msg.createdAt).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                          {msg.pinned && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] text-amber-400 font-semibold">
                              <Pin className="w-2.5 h-2.5" /> Pinned
                            </span>
                          )}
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
                              msg.pinned
                                ? 'border-amber-400/50 bg-amber-500/10'
                                : isOwn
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
                              msg.text && (
                                <p className="text-sm text-[var(--text-primary)] whitespace-pre-wrap break-words leading-relaxed">
                                  {renderTextWithMentions(msg.text, members)}
                                </p>
                              )
                            )}

                            {/* File / Image / Voice / Code Attachments */}
                            {renderAttachments(msg.attachments, isOwn)}

                            {/* Linked Task or Canvas Chips */}
                            {(msg.linkedTaskId || msg.linkedCanvasId) && (
                              <div
                                className={`flex flex-wrap gap-2 mt-2 ${
                                  isOwn ? 'justify-end' : 'justify-start'
                                }`}
                              >
                                {msg.linkedTaskId && (
                                  <button
                                    onClick={() => {
                                      const found = tasks.find(
                                        (t) => t._id === (msg.linkedTaskId._id || msg.linkedTaskId)
                                      );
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
                                    onClick={() =>
                                      onJumpToCanvas(msg.linkedCanvasId._id || msg.linkedCanvasId)
                                    }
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
                              <button
                                onClick={() => openThread(msg)}
                                title="Reply in thread"
                                className="p-1.5 rounded text-[var(--text-muted)] hover:text-[var(--accent)] hover:bg-[var(--bg-hover)] cursor-pointer"
                              >
                                <CornerUpLeft className="w-3 h-3" />
                              </button>
                              <button
                                onClick={() => handleTogglePin(msg._id)}
                                title={msg.pinned ? 'Unpin message' : 'Pin message'}
                                className={`p-1.5 rounded hover:bg-[var(--bg-hover)] cursor-pointer ${
                                  msg.pinned
                                    ? 'text-amber-400'
                                    : 'text-[var(--text-muted)] hover:text-amber-400'
                                }`}
                              >
                                <Pin className="w-3 h-3" />
                              </button>
                              {isOwn && (
                                <>
                                  {msg.text && (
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
                                  )}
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

                        {/* Thread Reply Count Badge & Reactions */}
                        <div
                          className={`flex flex-wrap items-center gap-1.5 mt-1.5 ${
                            isOwn ? 'justify-end' : 'justify-start'
                          }`}
                        >
                          {msg.replyCount > 0 && (
                            <button
                              type="button"
                              onClick={() => openThread(msg)}
                              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--bg-elevated)] hover:border-[var(--accent)] border border-[var(--border-color)] text-[var(--accent)] cursor-pointer transition"
                            >
                              <CornerUpLeft className="w-3 h-3" />
                              {msg.replyCount} {msg.replyCount === 1 ? 'reply' : 'replies'}
                            </button>
                          )}

                          {msg.reactions?.map((r) => {
                            const reacted = r.users?.some(
                              (u) => String(u._id || u) === String(currentUserId)
                            );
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
            {composerError && (
              <div className="mb-2.5 px-3 py-2 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs flex items-center justify-between">
                <span>{composerError}</span>
                <button onClick={() => setComposerError('')} className="cursor-pointer">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Staged Chips / Pending Attachments */}
            {(attachedTask || attachedCanvas || pendingAttachments.length > 0) && (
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
                {pendingAttachments.map((att, idx) => (
                  <span
                    key={idx}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-color)] text-xs text-[var(--text-primary)]"
                  >
                    {att.kind === 'image' ? (
                      <ImageIcon className="w-3.5 h-3.5 text-sky-400" />
                    ) : att.kind === 'voice' ? (
                      <Mic className="w-3.5 h-3.5 text-rose-400" />
                    ) : att.kind === 'code' ? (
                      <Code2 className="w-3.5 h-3.5 text-[var(--accent)]" />
                    ) : (
                      <FileText className="w-3.5 h-3.5 text-[var(--accent)]" />
                    )}
                    <span className="max-w-[140px] truncate">{att.name}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setPendingAttachments((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="text-[var(--text-muted)] hover:text-rose-400 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            {/* Active Voice Recording Bar */}
            {recordingTarget === 'main' && (
              <div className="mb-2.5 px-3.5 py-2 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-between gap-3 text-xs">
                <span className="flex items-center gap-2 text-rose-400 font-semibold">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-pulse" />
                  Recording voice note... {formatDuration(recordingSeconds)}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => stopVoiceRecording(true)}
                    className="px-2.5 py-1 rounded-lg bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => stopVoiceRecording(false)}
                    className="px-3 py-1 rounded-lg bg-rose-500 text-white font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Square className="w-3 h-3" /> Attach Voice
                  </button>
                </div>
              </div>
            )}

            <form onSubmit={handleSend} className="relative flex items-end gap-2">
              <div className="relative flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setShowAttachMenu((v) => !v)}
                  title="Attach Files, Screenshots, Code, Tasks, or Boards"
                  className="p-2.5 rounded-xl bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border-color)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <Paperclip className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() =>
                    recordingTarget === 'main'
                      ? stopVoiceRecording(false)
                      : startVoiceRecording('main')
                  }
                  title="Record Voice Note"
                  className={`p-2.5 rounded-xl border cursor-pointer transition ${
                    recordingTarget === 'main'
                      ? 'bg-rose-500/20 border-rose-500/40 text-rose-400'
                      : 'bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border-[var(--border-color)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Mic className="w-4 h-4" />
                </button>

                {showAttachMenu && (
                  <div className="absolute bottom-12 left-0 w-72 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-color)] shadow-2xl p-3 z-40 space-y-3">
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setShowAttachMenu(false);
                          fileUploadTargetRef.current = 'main';
                          fileInputRef.current?.click();
                        }}
                        className="px-2.5 py-2 rounded-lg bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border-color)] text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                      >
                        <ImageIcon className="w-3.5 h-3.5 text-sky-400" /> Image / File
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowAttachMenu(false);
                          setCodeModal({
                            open: true,
                            name: 'snippet.js',
                            language: 'javascript',
                            code: '',
                            target: 'main',
                          });
                        }}
                        className="px-2.5 py-2 rounded-lg bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border-color)] text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                      >
                        <Code2 className="w-3.5 h-3.5 text-[var(--accent)]" /> Code Snippet
                      </button>
                    </div>

                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)] mb-1">
                        Link Task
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

              <MentionTextarea
                inputRef={mainComposerRef}
                rows={1}
                value={text}
                onChange={handleTextChange}
                onPaste={(e) => handlePaste(e, 'main')}
                onSubmit={handleSend}
                members={members}
                placeholder={`Message ${
                  activeChannel.type === 'channel'
                    ? `#${activeChannel.name}`
                    : getChannelDisplayName(activeChannel)
                }... (@ to mention, Ctrl+V to paste image)`}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-input)] border border-[var(--border-color)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)] resize-none"
              />

              <button
                type="button"
                onClick={() => {
                  const el = mainComposerRef.current;
                  setText((t) => (t && !t.endsWith(' ') ? `${t} @` : `${t}@`));
                  requestAnimationFrame(() => el?.focus());
                }}
                title="Mention teammate (@)"
                className="p-2.5 rounded-xl bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border-color)] text-[var(--text-secondary)] hover:text-[var(--accent)] cursor-pointer hidden sm:flex"
              >
                <AtSign className="w-4 h-4" />
              </button>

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
                disabled={!text.trim() && pendingAttachments.length === 0}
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

      {/* Right-Side Thread Drawer */}
      {threadParent && activeChannel && (
        <div className="w-80 sm:w-96 border-l border-[var(--border-color)] bg-[var(--bg-sidebar)] flex flex-col shrink-0">
          <div className="h-12 px-4 border-b border-[var(--border-color)] bg-[var(--bg-surface)] flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-bold text-[var(--text-primary)]">
              <CornerUpLeft className="w-4 h-4 text-[var(--accent)]" />
              Thread in {activeChannel.type === 'channel' ? `#${activeChannel.name}` : getChannelDisplayName(activeChannel)}
            </div>
            <button
              type="button"
              onClick={() => setThreadParent(null)}
              className="p-1 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {/* Parent Message */}
            <div className="p-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-color)] space-y-1.5">
              <div className="flex items-center gap-2">
                <div
                  className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold text-white shrink-0"
                  style={{ backgroundColor: threadParent.sender?.avatarColor || '#D99B26' }}
                >
                  {threadParent.sender?.name?.charAt(0)?.toUpperCase() || 'U'}
                </div>
                <span className="text-xs font-bold text-[var(--text-primary)]">
                  {threadParent.sender?.name || 'Teammate'}
                </span>
                <span className="text-[10px] text-[var(--text-muted)]">
                  {new Date(threadParent.createdAt).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>
              {threadParent.text && (
                <p className="text-xs text-[var(--text-primary)] whitespace-pre-wrap break-words leading-relaxed">
                  {renderTextWithMentions(threadParent.text, members)}
                </p>
              )}
              {renderAttachments(threadParent.attachments, false)}
            </div>

            <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)] border-b border-[var(--border-color)] pb-1">
              {threadReplies.length} {threadReplies.length === 1 ? 'Reply' : 'Replies'}
            </div>

            {threadLoading ? (
              <div className="text-xs text-[var(--text-muted)] py-4 text-center">Loading thread...</div>
            ) : (
              <div className="space-y-3">
                {threadReplies.map((r) => {
                  const ownReply = String(r.sender?._id || r.sender) === String(currentUserId);
                  return (
                    <div key={r._id} className="group/reply flex items-start gap-2">
                      <div
                        className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold text-white shrink-0 mt-0.5"
                        style={{ backgroundColor: r.sender?.avatarColor || '#D99B26' }}
                      >
                        {r.sender?.name?.charAt(0)?.toUpperCase() || 'U'}
                      </div>
                      <div className="flex-1 min-w-0 bg-[var(--bg-surface)] border border-[var(--border-color)] rounded-xl px-3 py-2">
                        <div className="flex items-center justify-between gap-2 mb-0.5">
                          <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
                            {ownReply ? 'You' : r.sender?.name || 'Teammate'}
                          </span>
                          <div className="flex items-center gap-1">
                            <span className="text-[10px] text-[var(--text-muted)]">
                              {new Date(r.createdAt).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                            {ownReply && (
                              <button
                                type="button"
                                onClick={() => handleDeleteMessage(r._id)}
                                className="opacity-0 group-hover/reply:opacity-100 text-[var(--text-muted)] hover:text-rose-400 cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </div>
                        {r.text && (
                          <p className="text-xs text-[var(--text-secondary)] whitespace-pre-wrap break-words leading-relaxed">
                            {renderTextWithMentions(r.text, members)}
                          </p>
                        )}
                        {renderAttachments(r.attachments, false)}
                      </div>
                    </div>
                  );
                })}
                <div ref={threadEndRef} />
              </div>
            )}
          </div>

          {/* Thread Reply Composer */}
          <div className="p-3 border-t border-[var(--border-color)] bg-[var(--bg-surface)] space-y-2">
            {threadAttachments.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {threadAttachments.map((att, idx) => (
                  <span
                    key={idx}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[var(--bg-elevated)] border border-[var(--border-color)] text-[11px]"
                  >
                    <span className="max-w-[110px] truncate">{att.name}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setThreadAttachments((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="text-[var(--text-muted)] hover:text-rose-400 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
            <form onSubmit={handleSendThreadReply} className="flex items-end gap-1.5">
              <button
                type="button"
                onClick={() => {
                  fileUploadTargetRef.current = 'thread';
                  fileInputRef.current?.click();
                }}
                title="Attach file or image to thread"
                className="p-2 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-color)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
              >
                <Paperclip className="w-3.5 h-3.5" />
              </button>
              <MentionTextarea
                inputRef={threadComposerRef}
                rows={1}
                value={threadText}
                onChange={setThreadText}
                onPaste={(e) => handlePaste(e, 'thread')}
                onSubmit={handleSendThreadReply}
                members={members}
                placeholder="Reply in thread..."
                className="w-full px-3 py-2 rounded-lg bg-[var(--bg-input)] border border-[var(--border-color)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] resize-none"
              />
              <button
                type="submit"
                disabled={!threadText.trim() && threadAttachments.length === 0}
                className="p-2 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] cursor-pointer disabled:opacity-45 shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Share Code Snippet Modal */}
      {codeModal.open && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-color)] shadow-2xl p-5 text-[var(--text-primary)]">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-bold text-base font-display flex items-center gap-2">
                <Code2 className="w-4 h-4 text-[var(--accent)]" />
                Share Code Snippet
              </h3>
              <button
                onClick={() => setCodeModal((p) => ({ ...p, open: false }))}
                className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!codeModal.code.trim()) return;
                const snippet = {
                  kind: 'code',
                  name: codeModal.name.trim() || `snippet.${codeModal.language}`,
                  language: codeModal.language,
                  data: codeModal.code,
                };
                if (codeModal.target === 'thread') {
                  setThreadAttachments((prev) => [...prev, snippet].slice(0, 6));
                } else {
                  setPendingAttachments((prev) => [...prev, snippet].slice(0, 6));
                }
                setCodeModal({ open: false, name: '', language: 'javascript', code: '', target: 'main' });
              }}
              className="space-y-3"
            >
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                    Filename
                  </label>
                  <input
                    type="text"
                    value={codeModal.name}
                    onChange={(e) => setCodeModal((p) => ({ ...p, name: e.target.value }))}
                    placeholder="auth.js"
                    className="w-full px-3 py-1.5 rounded-lg bg-[var(--bg-input)] border border-[var(--border-color)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                    Language
                  </label>
                  <select
                    value={codeModal.language}
                    onChange={(e) => setCodeModal((p) => ({ ...p, language: e.target.value }))}
                    className="w-full px-3 py-1.5 rounded-lg bg-[var(--bg-input)] border border-[var(--border-color)] text-xs text-[var(--text-primary)] focus:outline-none"
                  >
                    {CODE_LANGUAGES.map((lang) => (
                      <option key={lang} value={lang}>
                        {lang}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  Code
                </label>
                <textarea
                  autoFocus
                  required
                  rows={8}
                  value={codeModal.code}
                  onChange={(e) => setCodeModal((p) => ({ ...p, code: e.target.value }))}
                  placeholder="// Paste code snippet here..."
                  className="w-full p-3 rounded-xl bg-[var(--bg-input)] border border-[var(--border-color)] text-xs font-mono text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCodeModal((p) => ({ ...p, open: false }))}
                  className="px-3.5 py-2 rounded-lg bg-[var(--bg-elevated)] text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-semibold cursor-pointer"
                >
                  Attach Snippet
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Image Lightbox */}
      {imageLightbox && (
        <div
          onClick={() => setImageLightbox(null)}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-6"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-4xl max-h-[85vh] flex flex-col items-center gap-3"
          >
            <img
              src={imageLightbox.src}
              alt={imageLightbox.name || 'Preview'}
              className="max-h-[78vh] rounded-2xl object-contain shadow-2xl border border-white/10"
            />
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() =>
                  downloadAttachment({
                    data: imageLightbox.src,
                    name: imageLightbox.name || 'image.png',
                  })
                }
                className="px-3.5 py-1.5 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> Download
              </button>
              <button
                type="button"
                onClick={() => setImageLightbox(null)}
                className="px-3.5 py-1.5 rounded-lg bg-white/15 text-white text-xs font-semibold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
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
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  Channel Name
                </label>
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
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  Topic / Description
                </label>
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
