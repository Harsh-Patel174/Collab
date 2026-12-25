import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { api } from './lib/api';
import { getSocket } from './lib/socket';
import AuthScreen from './components/AuthScreen';
import Sidebar from './components/Sidebar';
import TopBar from './components/TopBar';
import { EntityModal, SpaceModal, CreateTaskModal } from './components/Modals';
import SpacesView from './components/views/SpacesView';
import KanbanBoard from './components/views/KanbanBoard';
import TaskListView from './components/views/TaskListView';
import CalendarView from './components/views/CalendarView';
import FigmaCanvasView from './components/views/FigmaCanvasView';
import DocsView from './components/views/DocsView';
import ChatView from './components/views/ChatView';
import ActivityTeamView from './components/views/ActivityTeamView';
import TaskDetailDrawer from './components/views/TaskDetailDrawer';

function CollabeApp() {
  const { user, loading, logout, updateUser } = useAuth();

  const [workspaces, setWorkspaces] = useState([]);
  const [activeWorkspace, setActiveWorkspace] = useState(null);
  const [projects, setProjects] = useState([]);
  const [activeProject, setActiveProject] = useState(null);

  const [tasks, setTasks] = useState([]);
  const [canvases, setCanvases] = useState([]);
  const [docs, setDocs] = useState([]);
  const [docsBoards, setDocsBoards] = useState([]);

  const [activeView, setActiveView] = useState('board');
  const [activeCanvasId, setActiveCanvasId] = useState(null);
  const [activeDocsBoardId, setActiveDocsBoardId] = useState(null);
  const [unreadByChannel, setUnreadByChannel] = useState({});
  const [activeChatChannelId, setActiveChatChannelId] = useState(null);
  const [targetChatChannelId, setTargetChatChannelId] = useState(null);
  const [targetDocSelection, setTargetDocSelection] = useState(null);
  const [chatToast, setChatToast] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [notifToast, setNotifToast] = useState(null);
  const [highlightElementId, setHighlightElementId] = useState(null);
  const [selectedTaskId, setSelectedTaskId] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [livePresence, setLivePresence] = useState([]);

  // Modals state
  const [wsModal, setWsModal] = useState({ open: false, editing: null });
  const [projModal, setProjModal] = useState({ open: false, editing: null });
  const [taskModal, setTaskModal] = useState({ open: false, status: 'todo', dueDate: '' });

  // Load Workspaces after auth
  const loadWorkspaces = useCallback(async () => {
    const res = await api.getWorkspaces();
    setWorkspaces(res.workspaces);
    if (res.workspaces.length > 0) {
      setActiveWorkspace((prev) => res.workspaces.find((w) => w._id === prev?._id) || res.workspaces[0]);
    } else {
      setActiveWorkspace(null);
    }
  }, []);

  useEffect(() => {
    if (user) {
      loadWorkspaces();
      api
        .getNotifications()
        .then((res) => setNotifications(res.notifications || []))
        .catch(() => {});
    } else {
      setNotifications([]);
    }
  }, [user, loadWorkspaces]);

  // Load Projects when activeWorkspace changes
  const loadProjects = useCallback(async (wsId) => {
    if (!wsId) {
      setProjects([]);
      setActiveProject(null);
      return;
    }
    const projRes = await api.getProjects(wsId, true);
    setProjects(projRes.projects);
    setActiveProject((prev) => projRes.projects.find((p) => p._id === prev?._id) || projRes.projects[0] || null);
  }, []);

  useEffect(() => {
    if (activeWorkspace?._id) {
      loadProjects(activeWorkspace._id);
    }
  }, [activeWorkspace?._id, loadProjects]);

  // Load Tasks, Canvases, Docs, DocsBoards when activeProject changes
  const loadProjectData = useCallback(async (projId) => {
    if (!projId) {
      setTasks([]);
      setCanvases([]);
      setDocs([]);
      setDocsBoards([]);
      return;
    }
    const [tRes, cRes, dRes, dbRes] = await Promise.all([
      api.getTasks(projId),
      api.getCanvases(projId),
      api.getDocs(projId),
      api.getDocsBoards(projId),
    ]);
    setTasks(tRes.tasks);
    setCanvases(cRes.boards);
    setDocs(dRes.docs);
    setDocsBoards(dbRes.boards);
    setActiveCanvasId((prev) => (cRes.boards.some((b) => b._id === prev) ? prev : cRes.boards[0]?._id || null));
    setActiveDocsBoardId((prev) => (dbRes.boards.some((b) => b._id === prev) ? prev : dbRes.boards[0]?._id || null));
  }, []);

  useEffect(() => {
    loadProjectData(activeProject?._id || null);
  }, [activeProject?._id, loadProjectData]);

  // Real-time Socket.IO task updates for activeProject
  useEffect(() => {
    if (!activeProject?._id) return;
    const socket = getSocket();
    socket.emit('project:join', activeProject._id);

    const onCreated = (task) => {
      setTasks((prev) => (prev.some((t) => t._id === task._id) ? prev : [task, ...prev]));
    };
    const onUpdated = (task) => {
      setTasks((prev) => prev.map((t) => (t._id === task._id ? task : t)));
    };
    const onDeleted = ({ taskId }) => {
      setTasks((prev) => prev.filter((t) => t._id !== taskId));
    };

    socket.on('task:created', onCreated);
    socket.on('task:updated', onUpdated);
    socket.on('task:deleted', onDeleted);

    return () => {
      socket.emit('project:leave', activeProject._id);
      socket.off('task:created', onCreated);
      socket.off('task:updated', onUpdated);
      socket.off('task:deleted', onDeleted);
    };
  }, [activeProject?._id]);

  // Real-time workspace chat notifications across all tabs
  useEffect(() => {
    if (!activeWorkspace?._id || !user) return;
    const socket = getSocket();
    socket.emit('workspace:join', activeWorkspace._id);

    const currentUserId = user.id || user._id;
    let toastTimer = null;

    const onChatNotification = ({ channelId, channelType, channelName, participants, message }) => {
      if (!message) return;
      const senderId = message.sender?._id || message.sender;
      if (senderId === currentUserId) return;

      if (
        channelType === 'dm' &&
        Array.isArray(participants) &&
        !participants.some((p) => (p._id || p) === currentUserId)
      ) {
        return;
      }

      const viewingSameChannel = activeView === 'chat' && activeChatChannelId === channelId;
      if (viewingSameChannel) return;

      setUnreadByChannel((prev) => ({
        ...prev,
        [channelId]: (prev[channelId] || 0) + 1,
      }));

      setChatToast({
        channelId,
        senderName: message.sender?.name || 'Teammate',
        senderColor: message.sender?.avatarColor || '#E5A93C',
        channelLabel: channelType === 'dm' ? 'Direct Message' : `#${channelName}`,
        text: message.text,
      });

      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => setChatToast(null), 4500);
    };

    socket.on('chat:notification', onChatNotification);

    return () => {
      clearTimeout(toastTimer);
      socket.emit('workspace:leave', activeWorkspace._id);
      socket.off('chat:notification', onChatNotification);
    };
  }, [activeWorkspace?._id, user, activeView, activeChatChannelId]);

  // Real-time user-level notifications (tasks, comments, workspace invites, chats)
  useEffect(() => {
    const uid = user?.id || user?._id;
    if (!uid) return;
    const socket = getSocket();
    socket.emit('user:join', uid);

    let timer = null;
    const onNewNotification = (notif) => {
      if (!notif?._id) return;
      setNotifications((prev) =>
        prev.some((n) => n._id === notif._id) ? prev : [notif, ...prev].slice(0, 40)
      );
      if (notif.type !== 'chat_message') {
        setNotifToast(notif);
        clearTimeout(timer);
        timer = setTimeout(() => setNotifToast(null), 4500);
      }
    };

    socket.on('notification:new', onNewNotification);
    return () => {
      clearTimeout(timer);
      socket.emit('user:leave', uid);
      socket.off('notification:new', onNewNotification);
    };
  }, [user]);

  const unreadNotifCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const handleMarkNotificationRead = async (id) => {
    setNotifications((prev) => prev.map((n) => (n._id === id ? { ...n, read: true } : n)));
    try {
      await api.markNotificationRead(id);
    } catch {
      // ignore optimistic sync failure
    }
  };

  const handleMarkAllNotificationsRead = async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    try {
      await api.markAllNotificationsRead();
    } catch {
      // ignore
    }
  };

  const handleDeleteNotification = async (id) => {
    setNotifications((prev) => prev.filter((n) => n._id !== id));
    try {
      await api.deleteNotification(id);
    } catch {
      // ignore
    }
  };

  const handleClearNotifications = async () => {
    setNotifications([]);
    try {
      await api.clearNotifications();
    } catch {
      // ignore
    }
  };

  const handleOpenNotification = async (notif) => {
    if (!notif) return;
    if (!notif.read) {
      handleMarkNotificationRead(notif._id);
    }

    if (notif.workspace?._id && notif.workspace._id !== activeWorkspace?._id) {
      const targetWs = workspaces.find((w) => w._id === notif.workspace._id);
      if (targetWs) setActiveWorkspace(targetWs);
    }
    if (notif.project?._id && notif.project._id !== activeProject?._id) {
      const targetProj = projects.find((p) => p._id === notif.project._id);
      if (targetProj) setActiveProject(targetProj);
    }

    if (notif.entityType === 'task' && notif.entityId) {
      setSelectedTaskId(notif.entityId);
      if (activeView === 'spaces' || activeView === 'team' || activeView === 'chat') {
        setActiveView('board');
      }
    } else if (notif.entityType === 'chat' && notif.entityId) {
      setTargetChatChannelId(notif.entityId);
      clearChannelUnread(notif.entityId);
      setActiveView('chat');
    } else if (notif.entityType === 'workspace') {
      setActiveView('team');
    }
  };

  const clearChannelUnread = useCallback((channelId) => {
    if (!channelId) return;
    setUnreadByChannel((prev) => {
      if (!prev[channelId]) return prev;
      const next = { ...prev };
      delete next[channelId];
      return next;
    });
  }, []);

  const totalUnreadChats = useMemo(
    () => Object.values(unreadByChannel).reduce((sum, n) => sum + n, 0),
    [unreadByChannel]
  );

  // Filtered tasks
  const filteredTasks = useMemo(() => {
    if (!searchQuery.trim()) return tasks;
    const q = searchQuery.toLowerCase();
    return tasks.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.description?.toLowerCase().includes(q) ||
        t.tags?.some((tag) => tag.label.toLowerCase().includes(q))
    );
  }, [tasks, searchQuery]);

  const selectedTask = useMemo(
    () => tasks.find((t) => t._id === selectedTaskId) || null,
    [tasks, selectedTaskId]
  );

  // Workspace CRUD handlers
  const handleSaveWorkspace = async (data) => {
    if (wsModal.editing) {
      const res = await api.updateWorkspace(wsModal.editing._id, data);
      setWorkspaces((prev) => prev.map((w) => (w._id === res.workspace._id ? res.workspace : w)));
      if (activeWorkspace?._id === res.workspace._id) setActiveWorkspace(res.workspace);
    } else {
      const res = await api.createWorkspace(data);
      setWorkspaces((prev) => [...prev, res.workspace]);
      setActiveWorkspace(res.workspace);
    }
    setWsModal({ open: false, editing: null });
  };

  const handleDeleteWorkspace = async (id) => {
    if (!window.confirm('Delete this workspace and all its spaces, tasks, and boards?')) return;
    await api.deleteWorkspace(id);
    await loadWorkspaces();
  };

  // Project / Space CRUD handlers
  const handleSaveProject = async (data) => {
    if (projModal.editing) {
      const res = await api.updateProject(projModal.editing._id, data);
      setProjects((prev) =>
        prev.map((p) => (p._id === res.project._id ? { ...p, ...res.project } : p))
      );
      if (activeProject?._id === res.project._id) setActiveProject(res.project);
    } else {
      const res = await api.createProject({ ...data, workspace: activeWorkspace._id });
      await loadProjects(activeWorkspace._id);
      setActiveProject(res.project);
    }
    setProjModal({ open: false, editing: null });
  };

  const handleToggleStarSpace = async (proj) => {
    const res = await api.updateProject(proj._id, { starred: !proj.starred });
    setProjects((prev) =>
      prev.map((p) => (p._id === proj._id ? { ...p, ...res.project } : p))
    );
    if (activeProject?._id === proj._id) setActiveProject(res.project);
  };

  const handleDuplicateSpace = async (id) => {
    const res = await api.duplicateProject(id);
    await loadProjects(activeWorkspace._id);
    setActiveProject(res.project);
  };

  const handleDeleteProject = async (id) => {
    if (!window.confirm('Delete this space and all its tasks and design boards?')) return;
    await api.deleteProject(id);
    const remaining = projects.filter((p) => p._id !== id);
    await loadProjects(activeWorkspace._id);
    if (remaining.length === 0 && activeView !== 'team') {
      setActiveView('spaces');
    }
  };

  // Task CRUD handlers
  const handleCreateTask = async (payload) => {
    if (!activeProject) return null;
    const res = await api.createTask({ ...payload, project: activeProject._id });
    setTasks((prev) => (prev.some((t) => t._id === res.task._id) ? prev : [res.task, ...prev]));
    setTaskModal({ open: false, status: 'todo', dueDate: '' });
    return res.task;
  };

  const handleQuickAddStatus = async (status, title) => {
    await handleCreateTask({ title, status, priority: 'normal' });
  };

  const handleUpdateTask = async (id, patch) => {
    const res = await api.updateTask(id, patch);
    setTasks((prev) => prev.map((t) => (t._id === id ? res.task : t)));
  };

  const handleDeleteTask = async (id) => {
    await api.deleteTask(id);
    setTasks((prev) => prev.filter((t) => t._id !== id));
    if (selectedTaskId === id) setSelectedTaskId(null);
  };

  const handleAddComment = async (taskId, text) => {
    const res = await api.addComment(taskId, text);
    setTasks((prev) => prev.map((t) => (t._id === taskId ? res.task : t)));
  };

  const handleDeleteComment = async (taskId, commentId) => {
    const res = await api.deleteComment(taskId, commentId);
    setTasks((prev) => prev.map((t) => (t._id === taskId ? res.task : t)));
  };

  // Canvas CRUD handlers
  const handleCreateCanvas = async (title) => {
    if (!activeProject) return;
    const res = await api.createCanvas({ project: activeProject._id, title });
    setCanvases((prev) => [res.board, ...prev]);
    setActiveCanvasId(res.board._id);
  };

  const handleSaveCanvas = useCallback(async (id, patch) => {
    const res = await api.updateCanvas(id, patch);
    setCanvases((prev) => prev.map((b) => (b._id === id ? res.board : b)));
  }, []);

  const handleDeleteCanvas = async (id) => {
    if (!window.confirm('Delete this design board?')) return;
    await api.deleteCanvas(id);
    setCanvases((prev) => {
      const next = prev.filter((b) => b._id !== id);
      if (activeCanvasId === id) setActiveCanvasId(next[0]?._id || null);
      return next;
    });
  };

  const handleJumpToCanvas = (canvasId, elementId = null) => {
    setActiveCanvasId(canvasId);
    setHighlightElementId(elementId);
    setActiveView('canvas');
  };

  // Doc CRUD handlers
  const handleCreateDoc = async (payload) => {
    if (!activeProject) throw new Error('Please create or select a Space first.');
    const res = await api.createDoc({ ...payload, project: activeProject._id });
    setDocs((prev) => [res.doc, ...prev]);
    return res.doc;
  };

  const handleUpdateDoc = async (id, patch) => {
    const res = await api.updateDoc(id, patch);
    setDocs((prev) => prev.map((d) => (d._id === id ? res.doc : d)));
  };

  const handleDeleteDoc = async (id) => {
    const res = await api.deleteDoc(id);
    const removed = new Set((res?.deletedIds && res.deletedIds.length ? res.deletedIds : [id]).map(String));
    setDocs((prev) => prev.filter((d) => !removed.has(String(d._id))));
  };

  const handleRestoreDocVersion = async (docId, versionId) => {
    const res = await api.restoreDocVersion(docId, versionId);
    if (res?.doc) {
      setDocs((prev) => prev.map((d) => (d._id === docId ? res.doc : d)));
    }
    return res?.doc;
  };

  // Docs Board CRUD handlers
  const handleCreateDocsBoard = async (title) => {
    if (!activeProject) throw new Error('Please create or select a Space first.');
    const res = await api.createDocsBoard({ project: activeProject._id, title });
    setDocsBoards((prev) => [...prev, res.board]);
    setActiveDocsBoardId(res.board._id);
    // Refresh docs in case legacy unassigned docs were attached to the first board
    const dRes = await api.getDocs(activeProject._id);
    setDocs(dRes.docs);
    return res.board;
  };

  const handleUpdateDocsBoard = async (id, patch) => {
    const res = await api.updateDocsBoard(id, patch);
    setDocsBoards((prev) => prev.map((b) => (b._id === id ? res.board : b)));
  };

  const handleDeleteDocsBoard = async (id) => {
    if (!window.confirm('Delete this Docs Board and all cards inside it?')) return;
    await api.deleteDocsBoard(id);
    setDocsBoards((prev) => {
      const next = prev.filter((b) => b._id !== id);
      if (activeDocsBoardId === id) setActiveDocsBoardId(next[0]?._id || null);
      return next;
    });
    setDocs((prev) => prev.filter((d) => d.docsBoard !== id));
  };

  // Team Member handlers
  const handleInviteMember = async (email, role) => {
    const res = await api.addWorkspaceMember(activeWorkspace._id, { email, role });
    setWorkspaces((prev) => prev.map((w) => (w._id === res.workspace._id ? res.workspace : w)));
    setActiveWorkspace(res.workspace);
  };

  const handleRemoveMember = async (userId) => {
    const res = await api.removeWorkspaceMember(activeWorkspace._id, userId);
    setWorkspaces((prev) => prev.map((w) => (w._id === res.workspace._id ? res.workspace : w)));
    setActiveWorkspace(res.workspace);
  };

  const handleUpdateMemberRole = async (userId, role) => {
    const res = await api.updateWorkspaceMemberRole(activeWorkspace._id, userId, role);
    setWorkspaces((prev) => prev.map((w) => (w._id === res.workspace._id ? res.workspace : w)));
    setActiveWorkspace(res.workspace);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[var(--bg-app)] flex items-center justify-center text-[var(--text-secondary)] text-sm">
        Loading Collab...
      </div>
    );
  }

  if (!user) {
    return <AuthScreen />;
  }

  const statuses = activeProject?.statuses || [];
  const members = activeWorkspace?.members || [];

  return (
    <div className="h-screen w-screen overflow-hidden flex bg-[var(--bg-app)] text-[var(--text-primary)]">
      <Sidebar
        user={user}
        workspaces={workspaces}
        activeWorkspace={activeWorkspace}
        onSelectWorkspace={setActiveWorkspace}
        projects={projects}
        activeProject={activeProject}
        onSelectProject={setActiveProject}
        activeView={activeView}
        onSelectView={(view) => {
          setActiveView(view);
          if (view === 'chat' && activeChatChannelId) {
            clearChannelUnread(activeChatChannelId);
          }
        }}
        unreadChatCount={totalUnreadChats}
        onOpenWorkspaceModal={() => setWsModal({ open: true, editing: null })}
        onEditWorkspace={(ws) => setWsModal({ open: true, editing: ws })}
        onDeleteWorkspace={handleDeleteWorkspace}
        onOpenProjectModal={() => setProjModal({ open: true, editing: null })}
        onEditProject={(proj) => setProjModal({ open: true, editing: proj })}
        onDuplicateProject={handleDuplicateSpace}
        onToggleStarProject={handleToggleStarSpace}
        onDeleteProject={handleDeleteProject}
        onLogout={logout}
        onUpdateUser={updateUser}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed(true)}
      />

      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <TopBar
          sidebarCollapsed={sidebarCollapsed}
          onExpandSidebar={() => setSidebarCollapsed(false)}
          activeProject={activeProject}
          activeView={activeView}
          onSelectView={(view) => {
            setActiveView(view);
            if (view === 'chat' && activeChatChannelId) {
              clearChannelUnread(activeChatChannelId);
            }
          }}
          unreadChatCount={totalUnreadChats}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onQuickCreateTask={() => setTaskModal({ open: true, status: 'todo', dueDate: '' })}
          activeWorkspace={activeWorkspace}
          members={members}
          livePresence={livePresence}
          tasks={tasks}
          docs={docs}
          docsBoards={docsBoards}
          canvases={canvases}
          projects={projects}
          onSelectTask={(t) => setSelectedTaskId(t._id)}
          onOpenDoc={(d) => {
            setTargetDocSelection({ docId: d._id, mode: 'editor', nonce: Date.now() });
            setActiveView('docs');
          }}
          onOpenDocsBoard={(boardId) => {
            setActiveDocsBoardId(boardId);
            setTargetDocSelection({ docId: null, mode: 'board', nonce: Date.now() });
            setActiveView('docs');
          }}
          onJumpToCanvas={handleJumpToCanvas}
          onOpenChatChannel={(cid) => {
            setTargetChatChannelId(cid);
            clearChannelUnread(cid);
            setActiveView('chat');
          }}
          onSelectProject={setActiveProject}
          onEditProject={(proj) => setProjModal({ open: true, editing: proj })}
          notifications={notifications}
          unreadNotifCount={unreadNotifCount}
          onOpenNotification={handleOpenNotification}
          onMarkNotificationRead={handleMarkNotificationRead}
          onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
          onDeleteNotification={handleDeleteNotification}
          onClearNotifications={handleClearNotifications}
        />

        <main className="flex-1 overflow-hidden">
          {activeView === 'spaces' && (
            <SpacesView
              workspace={activeWorkspace}
              projects={projects}
              activeProject={activeProject}
              onOpenSpace={(proj) => {
                setActiveProject(proj);
                setActiveView('board');
              }}
              onCreateSpace={() => setProjModal({ open: true, editing: null })}
              onEditSpace={(proj) => setProjModal({ open: true, editing: proj })}
              onToggleStarSpace={handleToggleStarSpace}
              onDuplicateSpace={handleDuplicateSpace}
              onDeleteSpace={handleDeleteProject}
            />
          )}
          {activeView === 'board' && (
            <KanbanBoard
              statuses={statuses}
              tasks={filteredTasks}
              members={members}
              currentUser={user}
              onSelectTask={(t) => setSelectedTaskId(t._id)}
              onUpdateTask={handleUpdateTask}
              onQuickAddStatus={handleQuickAddStatus}
              onJumpToCanvas={handleJumpToCanvas}
            />
          )}

          {activeView === 'list' && (
            <TaskListView
              statuses={statuses}
              tasks={filteredTasks}
              members={members}
              currentUser={user}
              onSelectTask={(t) => setSelectedTaskId(t._id)}
              onUpdateTask={handleUpdateTask}
              onDeleteTask={handleDeleteTask}
              onQuickAddStatus={handleQuickAddStatus}
              onJumpToCanvas={handleJumpToCanvas}
            />
          )}

          {activeView === 'calendar' && (
            <CalendarView
              tasks={filteredTasks}
              statuses={statuses}
              onSelectTask={(t) => setSelectedTaskId(t._id)}
              onCreateTaskOnDate={(isoDate) =>
                setTaskModal({ open: true, status: 'todo', dueDate: isoDate })
              }
            />
          )}

          {activeView === 'canvas' && (
            <FigmaCanvasView
              user={user}
              canvases={canvases}
              activeCanvasId={activeCanvasId}
              highlightElementId={highlightElementId}
              tasks={tasks}
              statuses={statuses}
              onSelectCanvas={(id) => {
                setActiveCanvasId(id);
                setHighlightElementId(null);
              }}
              onCreateCanvas={handleCreateCanvas}
              onSaveCanvas={handleSaveCanvas}
              onDeleteCanvas={handleDeleteCanvas}
              onConvertElementToTask={(payload) => handleCreateTask({ ...payload, status: 'todo', priority: 'normal' })}
              onOpenTask={(t) => setSelectedTaskId(t._id)}
              onPresenceChange={setLivePresence}
            />
          )}

          {activeView === 'docs' && (
            <DocsView
              docs={docs}
              docsBoards={docsBoards}
              activeDocsBoardId={activeDocsBoardId}
              targetDocSelection={targetDocSelection}
              canvases={canvases}
              onSelectDocsBoard={setActiveDocsBoardId}
              onCreateDocsBoard={handleCreateDocsBoard}
              onUpdateDocsBoard={handleUpdateDocsBoard}
              onDeleteDocsBoard={handleDeleteDocsBoard}
              onCreateDoc={handleCreateDoc}
              onUpdateDoc={handleUpdateDoc}
              onDeleteDoc={handleDeleteDoc}
              onRestoreDocVersion={handleRestoreDocVersion}
              onJumpToCanvas={(cid) => handleJumpToCanvas(cid)}
            />
          )}

          {activeView === 'chat' && (
            <ChatView
              user={user}
              workspace={activeWorkspace}
              activeProject={activeProject}
              tasks={tasks}
              canvases={canvases}
              unreadByChannel={unreadByChannel}
              targetChannelId={targetChatChannelId}
              onActiveChannelChange={(cid) => {
                setActiveChatChannelId(cid);
                clearChannelUnread(cid);
              }}
              onOpenTask={(t) => setSelectedTaskId(t._id)}
              onJumpToCanvas={(cid) => handleJumpToCanvas(cid)}
            />
          )}

          {activeView === 'team' && (
            <ActivityTeamView
              currentUser={user}
              workspace={activeWorkspace}
              onInviteMember={handleInviteMember}
              onUpdateMemberRole={handleUpdateMemberRole}
              onRemoveMember={handleRemoveMember}
            />
          )}
        </main>
      </div>

      {/* Task Detail Drawer */}
      <TaskDetailDrawer
        task={selectedTask}
        statuses={statuses}
        members={members}
        currentUser={user}
        onClose={() => setSelectedTaskId(null)}
        onUpdateTask={handleUpdateTask}
        onDeleteTask={handleDeleteTask}
        onAddComment={handleAddComment}
        onDeleteComment={handleDeleteComment}
        onJumpToCanvas={handleJumpToCanvas}
      />

      {/* Workspace Create/Edit Modal */}
      <EntityModal
        open={wsModal.open}
        title={wsModal.editing ? 'Edit Workspace' : 'Create New Workspace'}
        initialData={wsModal.editing}
        onClose={() => setWsModal({ open: false, editing: null })}
        onSubmit={handleSaveWorkspace}
        submitLabel={wsModal.editing ? 'Update Workspace' : 'Create Workspace'}
      />

      {/* Space/Project Create/Edit Modal (with Icons, Templates & Custom Statuses) */}
      <SpaceModal
        open={projModal.open}
        initialData={projModal.editing}
        onClose={() => setProjModal({ open: false, editing: null })}
        onSubmit={handleSaveProject}
      />

      {/* Create Task Modal */}
      <CreateTaskModal
        open={taskModal.open}
        statuses={statuses}
        members={members}
        currentUser={user}
        defaultStatus={taskModal.status}
        defaultDueDate={taskModal.dueDate}
        onClose={() => setTaskModal({ open: false, status: 'todo', dueDate: '' })}
        onCreate={handleCreateTask}
      />

      {/* Live Task / Workspace Notification Toast */}
      {notifToast && (
        <div
          onClick={() => {
            const target = notifToast;
            setNotifToast(null);
            handleOpenNotification(target);
          }}
          className={`fixed right-5 z-50 w-80 rounded-2xl bg-[var(--bg-surface)] border border-[var(--accent-border)] shadow-2xl p-3.5 flex items-start gap-3 cursor-pointer hover:bg-[var(--bg-elevated)] transition ${
            chatToast ? 'bottom-28' : 'bottom-5'
          }`}
        >
          <div
            className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold text-white shrink-0 mt-0.5"
            style={{ backgroundColor: notifToast.actor?.avatarColor || '#E5A93C' }}
          >
            {notifToast.actor?.name?.charAt(0)?.toUpperCase() || '!'}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-bold text-[var(--text-primary)] truncate">
              {notifToast.actor?.name || 'Collab'}{' '}
              <span className="font-normal text-[var(--text-secondary)]">{notifToast.title}</span>
            </div>
            {notifToast.message && (
              <p className="text-xs text-[var(--accent)] truncate mt-0.5 font-medium">
                {notifToast.message}
              </p>
            )}
          </div>
        </div>
      )}

      {/* Live Chat Message Toast Notification */}
      {chatToast && (
        <div
          onClick={() => {
            setTargetChatChannelId(chatToast.channelId);
            clearChannelUnread(chatToast.channelId);
            setActiveView('chat');
            setChatToast(null);
          }}
          className="fixed bottom-5 right-5 z-50 w-80 rounded-2xl bg-[var(--bg-surface)] border border-[var(--accent-border)] shadow-2xl p-3.5 flex items-start gap-3 cursor-pointer hover:bg-[var(--bg-elevated)] transition"
        >
          <div
            className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold text-white shrink-0 mt-0.5"
            style={{ backgroundColor: chatToast.senderColor }}
          >
            {chatToast.senderName?.charAt(0)?.toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-[var(--text-primary)] truncate">
                {chatToast.senderName}
              </span>
              <span className="text-[10px] font-semibold text-[var(--accent)] shrink-0">
                {chatToast.channelLabel}
              </span>
            </div>
            <p className="text-xs text-[var(--text-secondary)] line-clamp-2 mt-0.5">
              {chatToast.text}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <CollabeApp />
      </AuthProvider>
    </ThemeProvider>
  );
}
