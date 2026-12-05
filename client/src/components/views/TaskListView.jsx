import React, { useState } from 'react';
import { ChevronDown, ChevronRight, Plus, Trash2, Flag, PenTool, CheckSquare, Users, UserCheck } from 'lucide-react';
import AssigneePicker from '../AssigneePicker';

const PRIORITY_COLORS = {
  urgent: 'text-rose-400',
  high: 'text-amber-500',
  normal: 'text-sky-500',
  low: 'text-[var(--text-muted)]',
};

export default function TaskListView({
  statuses = [],
  tasks = [],
  members = [],
  currentUser = null,
  onSelectTask,
  onUpdateTask,
  onDeleteTask,
  onQuickAddStatus,
  onJumpToCanvas,
}) {
  const [collapsedGroups, setCollapsedGroups] = useState({});
  const [newTitles, setNewTitles] = useState({});
  const [assigneeFilter, setAssigneeFilter] = useState('all');

  const currentUserId = currentUser ? String(currentUser._id || currentUser.id) : '';
  const memberUsers = members.map((m) => m.user).filter(Boolean);

  const visibleTasks = tasks.filter((task) => {
    const ids = (task.assignees || []).map((a) => String(a._id || a));
    if (assigneeFilter === 'all') return true;
    if (assigneeFilter === 'unassigned') return ids.length === 0;
    if (assigneeFilter === 'mine') return Boolean(currentUserId && ids.includes(currentUserId));
    return ids.includes(String(assigneeFilter));
  });

  const toggleGroup = (id) => {
    setCollapsedGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleQuickAdd = (statusId) => {
    const val = (newTitles[statusId] || '').trim();
    if (!val) return;
    onQuickAddStatus(statusId, val);
    setNewTitles((prev) => ({ ...prev, [statusId]: '' }));
  };

  return (
    <div className="h-full overflow-y-auto p-5 space-y-5">
      {/* Assignee Filter Strip */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mr-1 shrink-0">
          <Users className="w-3.5 h-3.5" /> Assignees:
        </span>
        <button
          type="button"
          onClick={() => setAssigneeFilter('all')}
          className={`px-2.5 py-1 rounded-full text-xs font-medium border transition cursor-pointer shrink-0 ${
            assigneeFilter === 'all'
              ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent)] font-semibold'
              : 'bg-[var(--bg-surface)] border-[var(--border-color)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
          }`}
        >
          All ({tasks.length})
        </button>
        {currentUserId && (
          <button
            type="button"
            onClick={() => setAssigneeFilter((prev) => (prev === 'mine' ? 'all' : 'mine'))}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium border transition cursor-pointer shrink-0 ${
              assigneeFilter === 'mine'
                ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent)] font-semibold'
                : 'bg-[var(--bg-surface)] border-[var(--border-color)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <UserCheck className="w-3 h-3" /> Assigned to me
          </button>
        )}
        <button
          type="button"
          onClick={() => setAssigneeFilter((prev) => (prev === 'unassigned' ? 'all' : 'unassigned'))}
          className={`px-2.5 py-1 rounded-full text-xs font-medium border transition cursor-pointer shrink-0 ${
            assigneeFilter === 'unassigned'
              ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent)] font-semibold'
              : 'bg-[var(--bg-surface)] border-[var(--border-color)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
          }`}
        >
          Unassigned
        </button>
        {memberUsers.map((u) => {
          const active = assigneeFilter === String(u._id);
          return (
            <button
              key={u._id}
              type="button"
              onClick={() => setAssigneeFilter((prev) => (prev === String(u._id) ? 'all' : String(u._id)))}
              className={`inline-flex items-center gap-1.5 pl-1 pr-2.5 py-0.5 rounded-full text-xs border transition cursor-pointer shrink-0 ${
                active
                  ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--text-primary)] font-semibold'
                  : 'bg-[var(--bg-surface)] border-[var(--border-color)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <span
                className="w-5 h-5 rounded-full text-[10px] font-bold flex items-center justify-center text-white"
                style={{ backgroundColor: u.avatarColor || '#D99B26' }}
              >
                {u.name?.charAt(0)?.toUpperCase()}
              </span>
              {u.name}
            </button>
          );
        })}
      </div>

      {statuses.map((group) => {
        const groupTasks = visibleTasks.filter((t) => t.status === group.id);
        const isCollapsed = collapsedGroups[group.id];

        return (
          <div key={group.id} className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-color)] overflow-hidden">
            {/* Group Header */}
            <div
              onClick={() => toggleGroup(group.id)}
              className="px-4 py-3 flex items-center justify-between bg-[var(--bg-sidebar)] border-b border-[var(--border-color)] cursor-pointer select-none"
            >
              <div className="flex items-center gap-2.5">
                {isCollapsed ? (
                  <ChevronRight className="w-4 h-4 text-[var(--text-muted)]" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-[var(--text-muted)]" />
                )}
                <span
                  className="px-2.5 py-0.5 rounded-md text-xs font-bold uppercase tracking-wider text-white"
                  style={{ backgroundColor: group.color }}
                >
                  {group.label}
                </span>
                <span className="text-xs text-[var(--text-secondary)] font-medium">{groupTasks.length} tasks</span>
              </div>

              <div className="hidden md:grid grid-cols-4 gap-6 text-[11px] uppercase tracking-wider text-[var(--text-muted)] font-semibold w-96 text-center">
                <span>Assignee</span>
                <span>Priority</span>
                <span>Due Date</span>
                <span>Actions</span>
              </div>
            </div>

            {!isCollapsed && (
              <div className="divide-y divide-[var(--border-color)]">
                {groupTasks.map((task) => {
                  const doneSubs = task.subtasks?.filter((s) => s.completed).length || 0;
                  const totalSubs = task.subtasks?.length || 0;

                  return (
                    <div
                      key={task._id}
                      onClick={() => onSelectTask(task)}
                      className="px-4 py-2.5 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-[var(--bg-hover)] transition cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: group.color }}
                        />
                        <span className="text-sm font-medium text-[var(--text-primary)] truncate">{task.title}</span>

                        {totalSubs > 0 && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)] shrink-0">
                            <CheckSquare className="w-3 h-3" /> {doneSubs}/{totalSubs}
                          </span>
                        )}

                        {task.linkedCanvasId && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onJumpToCanvas(task.linkedCanvasId, task.linkedElementId);
                            }}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[var(--accent-soft)] text-[var(--accent)] text-[10px] font-medium shrink-0 cursor-pointer"
                          >
                            <PenTool className="w-2.5 h-2.5" /> Canvas
                          </button>
                        )}
                      </div>

                      <div
                        className="grid grid-cols-4 gap-4 items-center md:w-96 shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex justify-center">
                          <AssigneePicker
                            assignees={task.assignees || []}
                            members={members}
                            currentUser={currentUser}
                            align="center"
                            onChange={(nextAssignees) => onUpdateTask(task._id, { assignees: nextAssignees })}
                          />
                        </div>

                        <div className="flex justify-center">
                          <div className="inline-flex items-center gap-1">
                            <Flag className={`w-3.5 h-3.5 ${PRIORITY_COLORS[task.priority] || 'text-[var(--text-muted)]'}`} />
                            <select
                              value={task.priority}
                              onChange={(e) => onUpdateTask(task._id, { priority: e.target.value })}
                              className="bg-transparent text-xs text-[var(--text-secondary)] focus:outline-none cursor-pointer capitalize"
                            >
                              <option value="urgent" className="bg-[var(--bg-surface)]">Urgent</option>
                              <option value="high" className="bg-[var(--bg-surface)]">High</option>
                              <option value="normal" className="bg-[var(--bg-surface)]">Normal</option>
                              <option value="low" className="bg-[var(--bg-surface)]">Low</option>
                            </select>
                          </div>
                        </div>

                        <div className="text-center text-xs text-[var(--text-secondary)]">
                          {task.dueDate
                            ? new Date(task.dueDate).toLocaleDateString(undefined, {
                                month: 'short',
                                day: 'numeric',
                              })
                            : '—'}
                        </div>

                        <div className="flex items-center justify-center gap-1.5">
                          <select
                            value={task.status}
                            onChange={(e) => onUpdateTask(task._id, { status: e.target.value })}
                            className="px-1.5 py-1 rounded bg-[var(--bg-input)] border border-[var(--border-color)] text-[11px] text-[var(--text-primary)] focus:outline-none cursor-pointer max-w-[90px]"
                          >
                            {statuses.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.label}
                              </option>
                            ))}
                          </select>
                          <button
                            onClick={() => onDeleteTask(task._id)}
                            title="Delete task"
                            className="p-1 text-[var(--text-muted)] hover:text-rose-400 rounded cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}

                {/* Quick Add Row */}
                <div className="px-4 py-2 flex items-center gap-2 bg-[var(--bg-elevated)]">
                  <Plus className="w-4 h-4 text-[var(--text-muted)]" />
                  <input
                    type="text"
                    value={newTitles[group.id] || ''}
                    onChange={(e) => setNewTitles((p) => ({ ...p, [group.id]: e.target.value }))}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleQuickAdd(group.id);
                    }}
                    placeholder={`Quick add to ${group.label}... (press Enter)`}
                    className="flex-1 bg-transparent text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none py-1"
                  />
                  {(newTitles[group.id] || '').trim() && (
                    <button
                      onClick={() => handleQuickAdd(group.id)}
                      className="px-2.5 py-1 rounded bg-[var(--accent)] text-[var(--accent-fg)] text-[11px] font-semibold cursor-pointer"
                    >
                      Save
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
