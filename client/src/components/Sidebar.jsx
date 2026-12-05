import React, { useState, useRef, useEffect } from 'react';
import {
  Layers,
  Plus,
  FolderKanban,
  PenTool,
  Kanban,
  ListTodo,
  Calendar,
  FileText,
  Users,
  MessageSquare,
  Trash2,
  Edit3,
  LogOut,
  ChevronDown,
  PanelLeftClose,
  Mail,
  Check,
  X,
  Star,
  Copy,
  LayoutGrid,
} from 'lucide-react';
import { SpaceIcon } from './Modals';

export default function Sidebar({
  user,
  workspaces,
  activeWorkspace,
  onSelectWorkspace,
  projects,
  activeProject,
  onSelectProject,
  activeView,
  onSelectView,
  unreadChatCount = 0,
  onOpenWorkspaceModal,
  onEditWorkspace,
  onDeleteWorkspace,
  onOpenProjectModal,
  onEditProject,
  onDuplicateProject,
  onToggleStarProject,
  onDeleteProject,
  onLogout,
  onUpdateUser,
  collapsed,
  onToggleCollapse,
}) {
  const [profileOpen, setProfileOpen] = useState(false);
  const [profileHovered, setProfileHovered] = useState(false);
  const [editingProfile, setEditingProfile] = useState(false);
  const [profName, setProfName] = useState(user?.name || '');
  const [profTitle, setProfTitle] = useState(user?.title || '');
  const [spaceMenu, setSpaceMenu] = useState(null);
  const [workspaceOpen, setWorkspaceOpen] = useState(false);
  const profileRef = useRef(null);
  const workspaceRef = useRef(null);
  const profileHoverTimerRef = useRef(null);

  const openProfileHover = () => {
    clearTimeout(profileHoverTimerRef.current);
    setProfileHovered(true);
  };

  const closeProfileHoverDelayed = () => {
    clearTimeout(profileHoverTimerRef.current);
    profileHoverTimerRef.current = setTimeout(() => {
      setProfileHovered(false);
    }, 1000);
  };

  useEffect(() => {
    return () => clearTimeout(profileHoverTimerRef.current);
  }, []);

  useEffect(() => {
    setProfName(user?.name || '');
    setProfTitle(user?.title || '');
  }, [user]);

  useEffect(() => {
    const onDocClick = (e) => {
      if (profileRef.current && !profileRef.current.contains(e.target)) {
        setProfileOpen(false);
        setEditingProfile(false);
      }
      if (workspaceRef.current && !workspaceRef.current.contains(e.target)) {
        setWorkspaceOpen(false);
      }
      setSpaceMenu(null);
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setWorkspaceOpen(false);
        setSpaceMenu(null);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  if (collapsed) return null;

  const navViews = [
    { id: 'spaces', label: 'Spaces', icon: FolderKanban },
    { id: 'board', label: 'Kanban Board', icon: Kanban },
    { id: 'list', label: 'Task List', icon: ListTodo },
    { id: 'calendar', label: 'Calendar', icon: Calendar },
    { id: 'canvas', label: 'Design Canvas', icon: PenTool },
    { id: 'docs', label: 'Team Docs', icon: FileText },
    { id: 'chat', label: 'Team Chats', icon: MessageSquare },
    { id: 'team', label: 'Team & Activity', icon: Users },
  ];

  return (
    <aside className="w-64 shrink-0 bg-[var(--bg-sidebar)] border-r border-[var(--border-color)] flex flex-col h-screen select-none">
      {/* Brand + Collapse */}
      <div className="h-14 px-4 flex items-center justify-between border-b border-[var(--border-color)]">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[var(--accent)] flex items-center justify-center shadow-sm">
            <Layers className="w-4 h-4 text-[var(--accent-fg)]" />
          </div>
          <span className="font-bold text-base tracking-tight font-display text-[var(--text-primary)]">Collab</span>
        </div>
        <button
          onClick={onToggleCollapse}
          title="Collapse sidebar"
          className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition cursor-pointer"
        >
          <PanelLeftClose className="w-4 h-4" />
        </button>
      </div>

      {/* Workspace Selector */}
      <div className="p-3 border-b border-[var(--border-color)]">
        <div className="flex items-center justify-between mb-1.5 px-1">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">Workspace</span>
          <button
            onClick={onOpenWorkspaceModal}
            title="New Workspace"
            className="text-[var(--text-muted)] hover:text-[var(--accent)] p-0.5 rounded transition cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="relative" ref={workspaceRef}>
          <button
            type="button"
            onClick={() => setWorkspaceOpen((v) => !v)}
            className={`w-full flex items-center justify-between gap-2.5 p-2 rounded-xl border transition cursor-pointer text-left ${
              workspaceOpen
                ? 'bg-[var(--bg-surface)] border-[var(--accent-border)] ring-2 ring-[var(--accent-soft)] shadow-sm'
                : 'bg-[var(--bg-sidebar)] border-[var(--border-color)] hover:border-[var(--accent-border)] hover:bg-[var(--bg-surface)]'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <span
                className="w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold text-white shrink-0 shadow-sm"
                style={{ backgroundColor: activeWorkspace?.color || '#E5A93C' }}
              >
                {(activeWorkspace?.name?.[0] || 'W').toUpperCase()}
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold text-[var(--text-primary)] truncate leading-tight">
                  {activeWorkspace?.name || 'Select Workspace'}
                </div>
                <div className="text-[10px] text-[var(--text-muted)] leading-tight mt-0.5">
                  {workspaces.length} workspace{workspaces.length !== 1 ? 's' : ''}
                </div>
              </div>
            </div>
            <ChevronDown
              className={`w-4 h-4 text-[var(--text-muted)] shrink-0 transition-transform duration-150 ${
                workspaceOpen ? 'rotate-180 text-[var(--accent)]' : ''
              }`}
            />
          </button>

          {workspaceOpen && (
            <div className="absolute left-0 right-0 top-full mt-1.5 z-50 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-color)] shadow-2xl overflow-hidden">
              <div className="px-3 py-2 border-b border-[var(--border-color)] flex items-center justify-between bg-[var(--bg-elevated)]/40">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Switch Workspace
                </span>
                <span className="text-[10px] font-medium text-[var(--text-muted)]">
                  {workspaces.length}
                </span>
              </div>

              <div className="p-1.5 max-h-60 overflow-y-auto space-y-1">
                {workspaces.map((ws) => {
                  const isActive = activeWorkspace?._id === ws._id;
                  return (
                    <div
                      key={ws._id}
                      onClick={() => {
                        onSelectWorkspace(ws);
                        setWorkspaceOpen(false);
                      }}
                      className={`group flex items-center justify-between gap-2 px-2 py-2 rounded-lg transition cursor-pointer ${
                        isActive
                          ? 'bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--text-primary)]'
                          : 'border border-transparent hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <span
                          className="w-6 h-6 rounded-md flex items-center justify-center text-[11px] font-bold text-white shrink-0"
                          style={{ backgroundColor: ws.color || '#E5A93C' }}
                        >
                          {(ws.name?.[0] || 'W').toUpperCase()}
                        </span>
                        <span className={`text-xs truncate ${isActive ? 'font-semibold' : 'font-medium'}`}>
                          {ws.name}
                        </span>
                      </div>

                      <div className="flex items-center gap-0.5 shrink-0">
                        {isActive && <Check className="w-3.5 h-3.5 text-[var(--accent)] mr-0.5" />}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setWorkspaceOpen(false);
                            onEditWorkspace(ws);
                          }}
                          title="Edit Workspace"
                          className="p-1 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] opacity-70 group-hover:opacity-100 transition cursor-pointer"
                        >
                          <Edit3 className="w-3 h-3" />
                        </button>
                        {workspaces.length > 1 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setWorkspaceOpen(false);
                              onDeleteWorkspace(ws._id);
                            }}
                            title="Delete Workspace"
                            className="p-1 rounded-md text-[var(--text-muted)] hover:text-rose-400 hover:bg-[var(--bg-surface)] opacity-70 group-hover:opacity-100 transition cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="p-1.5 border-t border-[var(--border-color)] bg-[var(--bg-elevated)]/40">
                <button
                  type="button"
                  onClick={() => {
                    setWorkspaceOpen(false);
                    onOpenWorkspaceModal();
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-semibold text-[var(--accent)] hover:bg-[var(--accent-soft)] transition cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Create New Workspace
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Navigation + Spaces */}
      <div className="flex-1 overflow-y-auto p-3 space-y-5">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] px-2 mb-1.5">
            Views
          </div>
          <nav className="space-y-0.5">
            {navViews.map((item) => {
              const Icon = item.icon;
              const isActive = activeView === item.id;
              const showChatBadge = item.id === 'chat' && unreadChatCount > 0;
              return (
                <button
                  key={item.id}
                  onClick={() => onSelectView(item.id)}
                  className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-sm transition cursor-pointer ${
                    isActive
                      ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] border border-[var(--accent-border)] font-semibold'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] border border-transparent'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className={`w-4 h-4 ${isActive ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'}`} />
                    {item.label}
                  </span>
                  {showChatBadge ? (
                    <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center shadow-sm">
                      {unreadChatCount > 99 ? '99+' : unreadChatCount}
                    </span>
                  ) : (
                    item.badge && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)] font-semibold">
                        {item.badge}
                      </span>
                    )
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Spaces / Projects */}
        <div>
          <div className="flex items-center justify-between px-2 mb-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">Spaces</span>
            <div className="flex items-center gap-0.5">
              <button
                onClick={() => onSelectView('spaces')}
                title="Manage all Spaces"
                className="text-[var(--text-muted)] hover:text-[var(--text-primary)] p-0.5 rounded transition cursor-pointer"
              >
                <LayoutGrid className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={onOpenProjectModal}
                title="New Space"
                className="text-[var(--text-muted)] hover:text-[var(--accent)] p-0.5 rounded transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
          <div className="space-y-0.5">
            {projects.map((proj) => {
              const active = activeProject?._id === proj._id;
              return (
                <div
                  key={proj._id}
                  onClick={() => {
                    onSelectProject(proj);
                    if (activeView === 'spaces') onSelectView('board');
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setSpaceMenu({ x: e.clientX, y: e.clientY, proj });
                  }}
                  className={`group flex items-center justify-between px-2.5 py-2 rounded-lg text-sm transition cursor-pointer ${
                    active
                      ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-semibold border border-[var(--border-color)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] border border-transparent'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-5 h-5 rounded-md flex items-center justify-center text-white shrink-0"
                      style={{ backgroundColor: proj.color || '#E5A93C' }}
                    >
                      <SpaceIcon name={proj.icon} className="w-3 h-3" />
                    </span>
                    <span className="truncate">{proj.name}</span>
                    {proj.starred && <Star className="w-3 h-3 text-[var(--accent)] fill-current shrink-0" />}
                  </span>
                  <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onEditProject(proj);
                      }}
                      title="Edit Space"
                      className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] rounded"
                    >
                      <Edit3 className="w-3 h-3" />
                    </button>
                    {projects.length > 1 && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteProject(proj._id);
                        }}
                        title="Delete Space"
                        className="p-1 text-[var(--text-muted)] hover:text-rose-400 rounded"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
            {projects.length === 0 && (
              <button
                onClick={onOpenProjectModal}
                className="w-full flex items-center gap-2 px-2.5 py-2 text-xs text-[var(--text-muted)] hover:text-[var(--accent)] cursor-pointer"
              >
                <FolderKanban className="w-3.5 h-3.5" /> Create your first space
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Space Right-Click Menu */}
      {spaceMenu && (
        <div
          onMouseDown={(e) => e.stopPropagation()}
          style={{ left: spaceMenu.x, top: spaceMenu.y }}
          className="fixed z-50 w-44 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-color)] shadow-2xl py-1.5 text-xs"
        >
          <button
            onClick={() => {
              const target = spaceMenu.proj;
              setSpaceMenu(null);
              onEditProject(target);
            }}
            className="w-full px-3 py-2 flex items-center gap-2 text-left text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <Edit3 className="w-3.5 h-3.5 text-[var(--accent)]" />
            Edit Space
          </button>
          <button
            onClick={() => {
              const target = spaceMenu.proj;
              setSpaceMenu(null);
              onToggleStarProject?.(target);
            }}
            className="w-full px-3 py-2 flex items-center gap-2 text-left text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <Star className="w-3.5 h-3.5 text-[var(--accent)]" />
            {spaceMenu.proj.starred ? 'Unstar' : 'Star Space'}
          </button>
          <button
            onClick={() => {
              const target = spaceMenu.proj;
              setSpaceMenu(null);
              onDuplicateProject?.(target._id);
            }}
            className="w-full px-3 py-2 flex items-center gap-2 text-left text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5 text-[var(--accent)]" />
            Duplicate
          </button>
          {projects.length > 1 && (
            <button
              onClick={() => {
                const target = spaceMenu.proj;
                setSpaceMenu(null);
                onDeleteProject(target._id);
              }}
              className="w-full px-3 py-2 flex items-center gap-2 text-left text-rose-400 hover:bg-rose-500/10 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete
            </button>
          )}
        </div>
      )}

      {/* User Footer (hover or click to show user profile) */}
      <div
        ref={profileRef}
        onMouseEnter={openProfileHover}
        onMouseLeave={closeProfileHoverDelayed}
        className="relative p-3 border-t border-[var(--border-color)] flex items-center justify-between gap-2 bg-[var(--bg-surface)]"
      >
        {(profileOpen || profileHovered) && (
          <div
            onMouseEnter={openProfileHover}
            onMouseLeave={closeProfileHoverDelayed}
            className="absolute left-3 right-3 bottom-full pb-2 z-50"
          >
            <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-color)] shadow-2xl p-3.5 space-y-2.5">
            {editingProfile ? (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!profName.trim()) return;
                  await onUpdateUser?.({ name: profName.trim(), title: profTitle.trim() });
                  setEditingProfile(false);
                }}
                className="space-y-2"
              >
                <input
                  type="text"
                  required
                  value={profName}
                  onChange={(e) => setProfName(e.target.value)}
                  placeholder="Full name"
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--bg-input)] border border-[var(--border-color)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                />
                <input
                  type="text"
                  value={profTitle}
                  onChange={(e) => setProfTitle(e.target.value)}
                  placeholder="Role / Title"
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--bg-input)] border border-[var(--border-color)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                />
                <div className="flex justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => setEditingProfile(false)}
                    className="p-1.5 rounded-lg bg-[var(--bg-elevated)] text-[var(--text-secondary)] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="submit"
                    className="p-1.5 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                  </button>
                </div>
              </form>
            ) : (
              <>
                <div className="flex items-center gap-2.5">
                  <div
                    className="w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold text-white shrink-0"
                    style={{ backgroundColor: user?.avatarColor || '#D99B26' }}
                  >
                    {user?.name?.charAt(0)?.toUpperCase() || 'U'}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold text-[var(--text-primary)] truncate">{user?.name}</div>
                    <div className="text-[11px] text-[var(--text-secondary)] truncate">
                      {user?.title || 'Collaborator'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(true);
                      setEditingProfile(true);
                    }}
                    title="Edit profile"
                    className="p-1 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="text-[11px] text-[var(--text-muted)] flex items-center gap-1.5 truncate pt-1 border-t border-[var(--border-color)]">
                  <Mail className="w-3 h-3 shrink-0" />
                  <span className="truncate">{user?.email}</span>
                </div>
              </>
            )}
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={() => setProfileOpen((v) => !v)}
          className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer rounded-lg hover:bg-[var(--bg-hover)] p-1 -m-1 transition"
        >
          <div
            className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold text-white shrink-0"
            style={{ backgroundColor: user?.avatarColor || '#D99B26' }}
          >
            {user?.name?.charAt(0)?.toUpperCase() || 'U'}
          </div>
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[var(--text-primary)] truncate">{user?.name}</div>
            <div className="text-[11px] text-[var(--text-muted)] truncate">{user?.title || user?.email}</div>
          </div>
        </button>
        <button
          onClick={onLogout}
          title="Sign out"
          className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-rose-400 hover:bg-[var(--bg-hover)] transition cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
        </button>
      </div>
    </aside>
  );
}
