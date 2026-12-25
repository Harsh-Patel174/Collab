import React, { useState, useRef, useEffect } from 'react';
import {
  Search,
  Plus,
  PanelLeftOpen,
  Kanban,
  ListTodo,
  Calendar,
  PenTool,
  FileText,
  Users,
  MessageSquare,
  Sun,
  Moon,
  Shield,
  Mail,
  X,
  LayoutGrid,
  FolderKanban,
  Hash,
  Settings2,
  Bell,
  CheckCheck,
  UserCheck,
  UserPlus,
  Trash2,
  AtSign,
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { api } from '../lib/api';
import { SpaceIcon } from './Modals';

const VIEW_TABS = [
  { id: 'board', label: 'Board', icon: Kanban },
  { id: 'list', label: 'List', icon: ListTodo },
  { id: 'calendar', label: 'Calendar', icon: Calendar },
  { id: 'canvas', label: 'Canvas', icon: PenTool },
  { id: 'docs', label: 'Docs', icon: FileText },
  { id: 'chat', label: 'Chats', icon: MessageSquare },
  { id: 'team', label: 'Team', icon: Users },
];

export default function TopBar({
  sidebarCollapsed,
  onExpandSidebar,
  activeProject,
  activeView,
  onSelectView,
  unreadChatCount = 0,
  searchQuery,
  onSearchChange,
  onQuickCreateTask,
  activeWorkspace,
  members = [],
  livePresence = [],
  tasks = [],
  docs = [],
  docsBoards = [],
  canvases = [],
  projects = [],
  onSelectTask,
  onOpenDoc,
  onOpenDocsBoard,
  onJumpToCanvas,
  onOpenChatChannel,
  onSelectProject,
  onEditProject,
  notifications = [],
  unreadNotifCount = 0,
  onOpenNotification,
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
  onDeleteNotification,
  onClearNotifications,
}) {
  const { theme, toggleTheme } = useTheme();
  const [usersPopoverOpen, setUsersPopoverOpen] = useState(false);
  const [hoveredUserId, setHoveredUserId] = useState(null);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifFilter, setNotifFilter] = useState('all'); // 'all' | 'unread'
  const [searchFocused, setSearchFocused] = useState(false);
  const [chatResults, setChatResults] = useState({ channels: [], messages: [] });
  const profileWrapRef = useRef(null);
  const notifWrapRef = useRef(null);
  const searchWrapRef = useRef(null);
  const searchInputRef = useRef(null);
  const hoverTimerRef = useRef(null);

  const formatRelTime = (dateStr) => {
    if (!dateStr) return '';
    const diff = Math.max(0, Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000));
    if (diff < 60) return 'Just now';
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
    return `${Math.floor(diff / 86400)}d ago`;
  };

  const getNotifIcon = (type) => {
    if (type === 'mention') return <AtSign className="w-3 h-3 text-amber-400" />;
    if (type === 'task_assigned') return <UserCheck className="w-3 h-3 text-[var(--accent)]" />;
    if (type === 'task_comment' || type === 'chat_message')
      return <MessageSquare className="w-3 h-3 text-sky-400" />;
    if (type === 'workspace_invite' || type === 'role_updated')
      return <UserPlus className="w-3 h-3 text-emerald-400" />;
    return <Bell className="w-3 h-3 text-[var(--accent)]" />;
  };

  const visibleNotifs =
    notifFilter === 'unread' ? notifications.filter((n) => !n.read) : notifications;

  const cancelHoverClose = () => {
    clearTimeout(hoverTimerRef.current);
  };

  const scheduleHoverClose = () => {
    clearTimeout(hoverTimerRef.current);
    hoverTimerRef.current = setTimeout(() => {
      setHoveredUserId(null);
    }, 1000);
  };

  useEffect(() => {
    return () => clearTimeout(hoverTimerRef.current);
  }, []);

  useEffect(() => {
    const onDocClick = (e) => {
      if (profileWrapRef.current && !profileWrapRef.current.contains(e.target)) {
        setUsersPopoverOpen(false);
      }
      if (notifWrapRef.current && !notifWrapRef.current.contains(e.target)) {
        setNotifOpen(false);
      }
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target)) {
        setSearchFocused(false);
      }
    };
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        setSearchFocused(true);
      }
      if (e.key === 'Escape') {
        setUsersPopoverOpen(false);
        setHoveredUserId(null);
        setNotifOpen(false);
        setSearchFocused(false);
        searchInputRef.current?.blur();
      }
    };
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  // Debounced search for Team Chats & Messages
  useEffect(() => {
    const q = searchQuery.trim();
    if (!q || !activeWorkspace?._id) {
      setChatResults({ channels: [], messages: [] });
      return;
    }
    const timer = setTimeout(() => {
      api
        .searchChats(activeWorkspace._id, q)
        .then((res) => setChatResults({ channels: res.channels || [], messages: res.messages || [] }))
        .catch(() => setChatResults({ channels: [], messages: [] }));
    }, 180);
    return () => clearTimeout(timer);
  }, [searchQuery, activeWorkspace?._id]);

  const ownerId = activeWorkspace?.owner?._id || activeWorkspace?.owner;
  const liveIdSet = new Set(livePresence.map((p) => p.id || p._id));

  // Build unified list of workspace members + any live users
  const memberEntries = members
    .filter((m) => m.user)
    .map((m) => {
      const u = m.user;
      const uid = u._id || u.id;
      return {
        id: uid,
        name: u.name,
        email: u.email,
        title: u.title,
        avatarColor: u.avatarColor || '#D99B26',
        role: ownerId === uid ? 'Owner' : m.role || 'member',
        isLive: liveIdSet.has(uid),
      };
    });

  const avatarItems =
    livePresence.length > 0
      ? livePresence.map((p) => {
          const matched = memberEntries.find((m) => m.id === (p.id || p._id));
          return (
            matched || {
              id: p.id || p._id || p.name,
              name: p.name,
              email: '',
              title: 'Live Collaborator',
              avatarColor: p.avatarColor || '#D99B26',
              role: 'live',
              isLive: true,
            }
          );
        })
      : memberEntries;

  const visibleAvatars = avatarItems.slice(0, 4);
  const overflowCount = Math.max(0, avatarItems.length - 4);
  const showCard = usersPopoverOpen || hoveredUserId !== null;
  const hoveredUser = hoveredUserId ? avatarItems.find((u) => u.id === hoveredUserId) : null;

  // Global search matching across Tasks, Docs, Docs Boards, Canvases, Spaces & Team
  const q = searchQuery.trim().toLowerCase();
  const matchedTasks = q
    ? tasks
        .filter(
          (t) =>
            t.title?.toLowerCase().includes(q) ||
            t.description?.toLowerCase().includes(q) ||
            t.tags?.some((tag) => tag.label?.toLowerCase().includes(q))
        )
        .slice(0, 5)
    : [];

  const matchedDocs = q
    ? docs
        .filter(
          (d) =>
            d.title?.toLowerCase().includes(q) ||
            d.fileName?.toLowerCase().includes(q) ||
            d.content?.toLowerCase().includes(q)
        )
        .slice(0, 5)
    : [];

  const matchedDocsBoards = q
    ? docsBoards.filter((b) => b.title?.toLowerCase().includes(q)).slice(0, 4)
    : [];

  const matchedCanvases = q
    ? canvases
        .map((c) => {
          const titleHit = c.title?.toLowerCase().includes(q);
          const matchingEl = (c.elements || []).find(
            (el) => el.text?.toLowerCase().includes(q) || el.fileName?.toLowerCase().includes(q)
          );
          if (!titleHit && !matchingEl) return null;
          return { canvas: c, matchingEl };
        })
        .filter(Boolean)
        .slice(0, 5)
    : [];

  const matchedProjects = q
    ? projects.filter((p) => p.name?.toLowerCase().includes(q) || p.description?.toLowerCase().includes(q)).slice(0, 4)
    : [];

  const matchedMembers = q
    ? memberEntries
        .filter(
          (m) =>
            m.name?.toLowerCase().includes(q) ||
            m.email?.toLowerCase().includes(q) ||
            m.title?.toLowerCase().includes(q)
        )
        .slice(0, 4)
    : [];

  const totalSearchHits =
    matchedTasks.length +
    matchedDocs.length +
    matchedDocsBoards.length +
    matchedCanvases.length +
    chatResults.channels.length +
    chatResults.messages.length +
    matchedProjects.length +
    matchedMembers.length;

  const showSearchDropdown = searchFocused && q.length > 0;

  return (
    <header className="h-14 px-4 border-b border-[var(--border-color)] bg-[var(--bg-sidebar)] flex items-center justify-between gap-4 shrink-0 relative z-30">
      <div className="flex items-center gap-3 min-w-0">
        {sidebarCollapsed && (
          <button
            onClick={onExpandSidebar}
            title="Expand sidebar"
            className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition cursor-pointer"
          >
            <PanelLeftOpen className="w-4 h-4" />
          </button>
        )}

        <div className="flex items-center gap-2 min-w-0">
          <span
            className="w-6 h-6 rounded-md flex items-center justify-center text-white shrink-0"
            style={{ backgroundColor: activeProject?.color || '#E5A93C' }}
          >
            <SpaceIcon name={activeProject?.icon} className="w-3.5 h-3.5" />
          </span>
          <h1 className="font-bold text-sm sm:text-base text-[var(--text-primary)] truncate font-display">
            {activeProject?.name || 'Select a Space'}
          </h1>
          {activeProject && (
            <button
              onClick={() => onEditProject?.(activeProject)}
              title="Space settings & statuses"
              className="p-1 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <Settings2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* View Switcher Tabs */}
        <div className="hidden md:flex items-center gap-1 ml-3 bg-[var(--bg-app)] p-1 rounded-lg border border-[var(--border-color)]">
          {VIEW_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeView === tab.id;
            const showChatBadge = tab.id === 'chat' && unreadChatCount > 0;
            return (
              <button
                key={tab.id}
                onClick={() => onSelectView(tab.id)}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition cursor-pointer relative ${
                  active
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-semibold shadow-sm border-b-2 border-[var(--accent)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${active ? 'text-[var(--accent)]' : ''}`} />
                {tab.label}
                {showChatBadge && (
                  <span className="min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center">
                    {unreadChatCount > 99 ? '99+' : unreadChatCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex items-center gap-2.5">
        {/* Global Unified Search */}
        <div ref={searchWrapRef} className="relative hidden sm:block">
          <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onFocus={() => setSearchFocused(true)}
            onChange={(e) => {
              onSearchChange(e.target.value);
              setSearchFocused(true);
            }}
            placeholder="Search everything... (Ctrl+K)"
            className="w-44 lg:w-64 pl-8 pr-7 py-1.5 rounded-lg bg-[var(--bg-input)] border border-[var(--border-color)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              title="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}

          {showSearchDropdown && (
            <div className="absolute right-0 top-full mt-2 w-80 sm:w-96 max-h-[70vh] overflow-y-auto rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-color)] shadow-2xl z-50 divide-y divide-[var(--border-color)]">
              {totalSearchHits === 0 ? (
                <div className="p-6 text-center text-xs text-[var(--text-muted)]">
                  No results found for &ldquo;{searchQuery.trim()}&rdquo;
                </div>
              ) : (
                <>
                  {matchedTasks.length > 0 && (
                    <div className="p-2">
                      <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                        Tasks ({matchedTasks.length})
                      </div>
                      {matchedTasks.map((t) => (
                        <button
                          key={t._id}
                          onClick={() => {
                            setSearchFocused(false);
                            onSelectTask?.(t);
                          }}
                          className="w-full text-left px-2.5 py-2 rounded-xl hover:bg-[var(--bg-hover)] flex items-center gap-2.5 cursor-pointer"
                        >
                          <Kanban className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-semibold text-[var(--text-primary)] truncate">{t.title}</div>
                            {t.description && (
                              <div className="text-[11px] text-[var(--text-muted)] truncate">{t.description}</div>
                            )}
                          </div>
                        </button>
                      ))}
                    </div>
                  )}

                  {matchedDocs.length > 0 && (
                    <div className="p-2">
                      <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                        Team Docs ({matchedDocs.length})
                      </div>
                      {matchedDocs.map((d) => (
                        <button
                          key={d._id}
                          onClick={() => {
                            setSearchFocused(false);
                            onOpenDoc?.(d);
                          }}
                          className="w-full text-left px-2.5 py-2 rounded-xl hover:bg-[var(--bg-hover)] flex items-center gap-2.5 cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-semibold text-[var(--text-primary)] truncate">{d.title}</div>
                            <div className="text-[11px] text-[var(--text-muted)] truncate">
                              {d.fileName || d.content?.replace(/^#+\s*/gm, '').trim().slice(0, 60) || 'Document'}
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}

                  {matchedDocsBoards.length > 0 && (
                    <div className="p-2">
                      <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                        Docs Boards ({matchedDocsBoards.length})
                      </div>
                      {matchedDocsBoards.map((b) => (
                        <button
                          key={b._id}
                          onClick={() => {
                            setSearchFocused(false);
                            onOpenDocsBoard?.(b._id);
                          }}
                          className="w-full text-left px-2.5 py-2 rounded-xl hover:bg-[var(--bg-hover)] flex items-center gap-2.5 cursor-pointer"
                        >
                          <LayoutGrid className="w-3.5 h-3.5 text-[#00A6F4] shrink-0" />
                          <span className="text-xs font-semibold text-[var(--text-primary)] truncate">{b.title}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  {matchedCanvases.length > 0 && (
                    <div className="p-2">
                      <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                        Design Canvas ({matchedCanvases.length})
                      </div>
                      {matchedCanvases.map(({ canvas, matchingEl }) => (
                        <button
                          key={canvas._id}
                          onClick={() => {
                            setSearchFocused(false);
                            onJumpToCanvas?.(canvas._id, matchingEl?.id || null);
                          }}
                          className="w-full text-left px-2.5 py-2 rounded-xl hover:bg-[var(--bg-hover)] flex items-center gap-2.5 cursor-pointer"
                        >
                          <PenTool className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-semibold text-[var(--text-primary)] truncate">{canvas.title}</div>
                            {matchingEl && (
                              <div className="text-[11px] text-[var(--text-muted)] truncate">
                                Element ({matchingEl.type}): {matchingEl.text || matchingEl.fileName}
                              </div>
                            )}
                          </div>
                        </button>
                      ))}
                    </div>
                  )}

                  {(chatResults.channels.length > 0 || chatResults.messages.length > 0) && (
                    <div className="p-2">
                      <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                        Team Chats
                      </div>
                      {chatResults.channels.map((ch) => (
                        <button
                          key={ch._id}
                          onClick={() => {
                            setSearchFocused(false);
                            onOpenChatChannel?.(ch._id);
                          }}
                          className="w-full text-left px-2.5 py-2 rounded-xl hover:bg-[var(--bg-hover)] flex items-center gap-2.5 cursor-pointer"
                        >
                          <Hash className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                          <span className="text-xs font-semibold text-[var(--text-primary)] truncate">{ch.name}</span>
                        </button>
                      ))}
                      {chatResults.messages.map((m) => (
                        <button
                          key={m._id}
                          onClick={() => {
                            setSearchFocused(false);
                            onOpenChatChannel?.(m.channel?._id || m.channel);
                          }}
                          className="w-full text-left px-2.5 py-2 rounded-xl hover:bg-[var(--bg-hover)] flex items-center gap-2.5 cursor-pointer"
                        >
                          <MessageSquare className="w-3.5 h-3.5 text-[var(--link-blue)] shrink-0" />
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                              {m.sender?.name} in #{m.channel?.name || 'chat'}
                            </div>
                            <div className="text-[11px] text-[var(--text-muted)] truncate">{m.text}</div>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}

                  {(matchedProjects.length > 0 || matchedMembers.length > 0) && (
                    <div className="p-2">
                      <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                        Spaces & Team
                      </div>
                      {matchedProjects.map((p) => (
                        <button
                          key={p._id}
                          onClick={() => {
                            setSearchFocused(false);
                            onSelectProject?.(p);
                          }}
                          className="w-full text-left px-2.5 py-2 rounded-xl hover:bg-[var(--bg-hover)] flex items-center gap-2.5 cursor-pointer"
                        >
                          <FolderKanban className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                          <span className="text-xs font-semibold text-[var(--text-primary)] truncate">{p.name}</span>
                        </button>
                      ))}
                      {matchedMembers.map((m) => (
                        <button
                          key={m.id}
                          onClick={() => {
                            setSearchFocused(false);
                            onSelectView('team');
                          }}
                          className="w-full text-left px-2.5 py-2 rounded-xl hover:bg-[var(--bg-hover)] flex items-center gap-2.5 cursor-pointer"
                        >
                          <Users className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-semibold text-[var(--text-primary)] truncate">{m.name}</div>
                            <div className="text-[11px] text-[var(--text-muted)] truncate">{m.email}</div>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        {/* Live & Team Profile Avatars (Hover or Click to show users) */}
        {avatarItems.length > 0 && (
          <div
            ref={profileWrapRef}
            onMouseEnter={cancelHoverClose}
            onMouseLeave={scheduleHoverClose}
            className="relative flex items-center"
          >
            <button
              type="button"
              onClick={() => setUsersPopoverOpen((v) => !v)}
              aria-label="Show workspace users"
              className="flex items-center -space-x-2 p-1 rounded-full hover:bg-[var(--bg-hover)] transition cursor-pointer"
            >
              {visibleAvatars.map((u, idx) => (
                <div
                  key={u.id || idx}
                  onMouseEnter={() => {
                    cancelHoverClose();
                    setHoveredUserId(u.id);
                  }}
                  className="w-7 h-7 rounded-full border-2 border-[var(--bg-sidebar)] flex items-center justify-center text-[11px] font-bold text-white relative transition-transform hover:scale-110 hover:z-10"
                  style={{ backgroundColor: u.avatarColor }}
                >
                  {u.name?.charAt(0)?.toUpperCase()}
                  {u.isLive && (
                    <span className="w-2 h-2 rounded-full bg-emerald-400 border border-[var(--bg-sidebar)] absolute -bottom-0.5 -right-0.5" />
                  )}
                </div>
              ))}
              {overflowCount > 0 && (
                <div className="w-7 h-7 rounded-full border-2 border-[var(--bg-sidebar)] bg-[var(--bg-elevated)] text-[10px] font-bold text-[var(--text-primary)] flex items-center justify-center">
                  +{overflowCount}
                </div>
              )}
            </button>

            {/* Hover / Click Users Popover (with seamless hover bridge + 1s delay) */}
            {showCard && (
              <div
                onMouseEnter={cancelHoverClose}
                onMouseLeave={scheduleHoverClose}
                className="absolute right-0 top-full pt-2 z-50"
              >
                <div className="w-72 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-color)] shadow-2xl overflow-hidden">
                <div className="px-4 py-2.5 border-b border-[var(--border-color)] bg-[var(--bg-sidebar)] flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    {usersPopoverOpen
                      ? `Workspace Users (${memberEntries.length})`
                      : hoveredUser
                      ? 'Collaborator'
                      : `Users (${avatarItems.length})`}
                  </span>
                  {livePresence.length > 0 && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-400">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                      {livePresence.length} live
                    </span>
                  )}
                </div>

                <div className="max-h-72 overflow-y-auto p-2 space-y-1">
                  {(usersPopoverOpen || !hoveredUser ? memberEntries : [hoveredUser]).map((u) => (
                    <div
                      key={u.id}
                      className="p-2 rounded-xl hover:bg-[var(--bg-elevated)] flex items-center justify-between gap-2.5 transition"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold text-white shrink-0 relative"
                          style={{ backgroundColor: u.avatarColor }}
                        >
                          {u.name?.charAt(0)?.toUpperCase()}
                          {u.isLive && (
                            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 border-[var(--bg-surface)] absolute -bottom-0.5 -right-0.5" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                            {u.name}
                          </div>
                          <div className="text-[11px] text-[var(--text-secondary)] truncate">
                            {u.title || 'Collaborator'}
                          </div>
                          {u.email && (
                            <div className="text-[10px] text-[var(--text-muted)] flex items-center gap-1 truncate">
                              <Mail className="w-2.5 h-2.5 shrink-0" />
                              <span className="truncate">{u.email}</span>
                            </div>
                          )}
                        </div>
                      </div>

                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--bg-elevated)] border border-[var(--border-color)] text-[10px] font-semibold text-[var(--text-secondary)] capitalize shrink-0">
                        <Shield className="w-2.5 h-2.5 text-[var(--accent)]" />
                        {u.role}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="px-3 py-2 border-t border-[var(--border-color)] bg-[var(--bg-sidebar)] flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setUsersPopoverOpen(false);
                      setHoveredUserId(null);
                      onSelectView('team');
                    }}
                    className="text-[11px] font-semibold text-[var(--accent)] hover:underline cursor-pointer"
                  >
                    Manage Team & Roles →
                  </button>
                </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Notifications Center */}
        <div ref={notifWrapRef} className="relative flex items-center">
          <button
            type="button"
            onClick={() => {
              setNotifOpen((v) => !v);
              setUsersPopoverOpen(false);
              setHoveredUserId(null);
            }}
            title="Notifications"
            aria-label="Notifications"
            className={`relative p-2 rounded-lg border transition cursor-pointer ${
              notifOpen
                ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent)]'
                : 'bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] border-[var(--border-color)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Bell className="w-4 h-4" />
            {unreadNotifCount > 0 && (
              <span className="min-w-[17px] h-[17px] px-1 rounded-full bg-rose-500 text-white text-[9px] font-bold flex items-center justify-center absolute -top-1.5 -right-1.5 shadow-sm border-2 border-[var(--bg-sidebar)]">
                {unreadNotifCount > 99 ? '99+' : unreadNotifCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 top-full mt-2 w-80 sm:w-96 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-color)] shadow-2xl overflow-hidden z-50">
              <div className="px-4 py-2.5 border-b border-[var(--border-color)] bg-[var(--bg-sidebar)] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-[var(--text-primary)] font-display">
                    Notifications
                  </span>
                  {unreadNotifCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-rose-500/15 text-rose-400 text-[10px] font-bold">
                      {unreadNotifCount} new
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {unreadNotifCount > 0 && (
                    <button
                      type="button"
                      onClick={() => onMarkAllNotificationsRead?.()}
                      title="Mark all as read"
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--accent)] hover:underline cursor-pointer"
                    >
                      <CheckCheck className="w-3.5 h-3.5" />
                      Mark read
                    </button>
                  )}
                  {notifications.length > 0 && (
                    <button
                      type="button"
                      onClick={() => onClearNotifications?.()}
                      title="Clear all notifications"
                      className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)] hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      Clear
                    </button>
                  )}
                </div>
              </div>

              {/* Filter Tabs */}
              <div className="px-3 py-1.5 border-b border-[var(--border-color)] flex items-center gap-1 bg-[var(--bg-elevated)]/40 text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => setNotifFilter('all')}
                  className={`px-2.5 py-1 rounded-md transition cursor-pointer ${
                    notifFilter === 'all'
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  All ({notifications.length})
                </button>
                <button
                  type="button"
                  onClick={() => setNotifFilter('unread')}
                  className={`px-2.5 py-1 rounded-md transition cursor-pointer ${
                    notifFilter === 'unread'
                      ? 'bg-[var(--bg-surface)] text-[var(--accent)] shadow-xs'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  Unread ({unreadNotifCount})
                </button>
              </div>

              {/* Notification List */}
              <div className="max-h-96 overflow-y-auto divide-y divide-[var(--border-color)]">
                {visibleNotifs.map((n) => (
                  <div
                    key={n._id}
                    onClick={() => {
                      setNotifOpen(false);
                      onOpenNotification?.(n);
                    }}
                    className={`group px-3.5 py-3 flex items-start gap-3 cursor-pointer transition ${
                      n.read
                        ? 'hover:bg-[var(--bg-hover)]/60 opacity-80'
                        : 'bg-[var(--accent-soft)]/35 hover:bg-[var(--accent-soft)]/55'
                    }`}
                  >
                    <div className="relative shrink-0 mt-0.5">
                      <div
                        className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold text-white"
                        style={{ backgroundColor: n.actor?.avatarColor || '#E5A93C' }}
                      >
                        {n.actor?.name?.charAt(0)?.toUpperCase() || '!'}
                      </div>
                      <span className="w-4 h-4 rounded-full bg-[var(--bg-surface)] border border-[var(--border-color)] flex items-center justify-center absolute -bottom-1 -right-1 shadow-xs">
                        {getNotifIcon(n.type)}
                      </span>
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs text-[var(--text-primary)] leading-snug">
                          <span className="font-semibold">{n.actor?.name || 'Collab'}</span>{' '}
                          <span className="text-[var(--text-secondary)]">{n.title}</span>
                        </p>
                        {!n.read && (
                          <span className="w-2 h-2 rounded-full bg-[var(--accent)] shrink-0 mt-1" />
                        )}
                      </div>
                      {n.message && (
                        <p className="text-[11px] text-[var(--accent)] font-medium truncate mt-0.5">
                          {n.message}
                        </p>
                      )}
                      <div className="flex items-center gap-2 mt-1 text-[10px] text-[var(--text-muted)]">
                        <span>{formatRelTime(n.createdAt)}</span>
                        {n.project?.name && (
                          <>
                            <span>•</span>
                            <span className="truncate">{n.project.name}</span>
                          </>
                        )}
                      </div>
                    </div>

                    <div
                      className="flex flex-col items-end gap-1 opacity-0 group-hover:opacity-100 transition shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {!n.read && (
                        <button
                          type="button"
                          onClick={() => onMarkNotificationRead?.(n._id)}
                          title="Mark as read"
                          className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--accent)] cursor-pointer"
                        >
                          <CheckCheck className="w-3 h-3" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onDeleteNotification?.(n._id)}
                        title="Dismiss"
                        className="p-1 rounded text-[var(--text-muted)] hover:text-rose-400 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}

                {visibleNotifs.length === 0 && (
                  <div className="py-12 px-4 text-center space-y-2">
                    <Bell className="w-7 h-7 text-[var(--text-muted)] mx-auto opacity-45" />
                    <p className="text-xs font-medium text-[var(--text-secondary)]">
                      {notifFilter === 'unread' ? 'You are all caught up!' : 'No notifications yet.'}
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      Task assignments, comments, invites, and messages appear here.
                    </p>
                  </div>
                )}
              </div>
              <div className="px-3.5 py-2 border-t border-[var(--border-color)] bg-[var(--bg-sidebar)] text-[10px] text-[var(--text-muted)] text-center">
                Notifications are automatically deleted after 10 days
              </div>
            </div>
          )}
        </div>

        {/* Dark / Light Theme Toggle */}
        <button
          onClick={toggleTheme}
          title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] border border-[var(--border-color)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition cursor-pointer"
        >
          {theme === 'dark' ? (
            <>
              <Sun className="w-3.5 h-3.5 text-[var(--accent)]" />
              <span className="hidden xl:inline">Light</span>
            </>
          ) : (
            <>
              <Moon className="w-3.5 h-3.5 text-[var(--accent)]" />
              <span className="hidden xl:inline">Dark</span>
            </>
          )}
        </button>

        {/* Quick New Task */}
        <button
          onClick={onQuickCreateTask}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-semibold shadow-sm transition cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          New Task
        </button>
      </div>
    </header>
  );
}
