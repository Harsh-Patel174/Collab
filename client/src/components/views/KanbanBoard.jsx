import React, { useState } from 'react';
import { Plus, Flag, Calendar, CheckSquare, MessageSquare, PenTool } from 'lucide-react';

const PRIORITY_META = {
  urgent: { label: 'Urgent', color: 'text-rose-400 bg-rose-500/15 border-rose-500/30' },
  high: { label: 'High', color: 'text-amber-500 bg-amber-500/15 border-amber-500/30' },
  normal: { label: 'Normal', color: 'text-sky-500 bg-sky-500/15 border-sky-500/30' },
  low: { label: 'Low', color: 'text-[var(--text-muted)] bg-[var(--bg-elevated)] border-[var(--border-color)]' },
};

export default function KanbanBoard({
  statuses = [],
  tasks = [],
  onSelectTask,
  onUpdateTask,
  onQuickAddStatus,
  onJumpToCanvas,
}) {
  const [draggedTaskId, setDraggedTaskId] = useState(null);
  const [dragOverCol, setDragOverCol] = useState(null);
  const [inlineCol, setInlineCol] = useState(null);
  const [inlineTitle, setInlineTitle] = useState('');

  const handleDrop = (e, targetStatusId) => {
    e.preventDefault();
    setDragOverCol(null);
    const taskId = draggedTaskId || e.dataTransfer.getData('text/plain');
    if (!taskId) return;
    const task = tasks.find((t) => t._id === taskId);
    if (task && task.status !== targetStatusId) {
      onUpdateTask(taskId, { status: targetStatusId });
    }
    setDraggedTaskId(null);
  };

  const submitInline = (statusId) => {
    if (!inlineTitle.trim()) {
      setInlineCol(null);
      return;
    }
    onQuickAddStatus(statusId, inlineTitle.trim());
    setInlineTitle('');
    setInlineCol(null);
  };

  return (
    <div className="h-full overflow-x-auto p-5 flex gap-4 items-start">
      {statuses.map((col) => {
        const colTasks = tasks.filter((t) => t.status === col.id);
        const isOver = dragOverCol === col.id;

        return (
          <div
            key={col.id}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOverCol(col.id);
            }}
            onDragLeave={() => setDragOverCol(null)}
            onDrop={(e) => handleDrop(e, col.id)}
            className={`w-80 shrink-0 rounded-2xl border flex flex-col max-h-full transition ${
              isOver
                ? 'bg-[var(--accent-soft)] border-[var(--accent)] shadow-lg'
                : 'bg-[var(--bg-sidebar)] border-[var(--border-color)]'
            }`}
          >
            {/* Column Header */}
            <div className="px-3.5 py-3 flex items-center justify-between border-b border-[var(--border-color)]">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: col.color }} />
                <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)]">
                  {col.label}
                </span>
                <span className="px-1.5 py-0.5 rounded-full bg-[var(--bg-elevated)] text-[11px] font-semibold text-[var(--text-secondary)]">
                  {colTasks.length}
                </span>
              </div>
              <button
                onClick={() => {
                  setInlineCol(col.id);
                  setInlineTitle('');
                }}
                title="Quick add task"
                className="p-1 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition cursor-pointer"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            {/* Cards */}
            <div className="p-2.5 space-y-2.5 overflow-y-auto flex-1">
              {inlineCol === col.id && (
                <div className="p-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--accent)]">
                  <input
                    type="text"
                    autoFocus
                    value={inlineTitle}
                    onChange={(e) => setInlineTitle(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') submitInline(col.id);
                      if (e.key === 'Escape') setInlineCol(null);
                    }}
                    placeholder="Task name... (Enter to save)"
                    className="w-full bg-transparent text-xs text-[var(--text-primary)] focus:outline-none mb-2"
                  />
                  <div className="flex justify-end gap-1.5">
                    <button
                      onClick={() => setInlineCol(null)}
                      className="px-2 py-1 text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={() => submitInline(col.id)}
                      className="px-2.5 py-1 rounded bg-[var(--accent)] text-[11px] font-semibold text-[var(--accent-fg)] cursor-pointer"
                    >
                      Add
                    </button>
                  </div>
                </div>
              )}

              {colTasks.map((task) => {
                const prio = PRIORITY_META[task.priority] || PRIORITY_META.normal;
                const doneSubtasks = task.subtasks?.filter((s) => s.completed).length || 0;
                const totalSubtasks = task.subtasks?.length || 0;

                return (
                  <div
                    key={task._id}
                    draggable
                    onDragStart={(e) => {
                      setDraggedTaskId(task._id);
                      e.dataTransfer.setData('text/plain', task._id);
                    }}
                    onDragEnd={() => {
                      setDraggedTaskId(null);
                      setDragOverCol(null);
                    }}
                    onClick={() => onSelectTask(task)}
                    className="group p-3.5 rounded-xl bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] border border-[var(--border-color)] hover:border-[var(--accent-border)] shadow-sm transition cursor-pointer"
                  >
                    {/* Tags & Priority */}
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <div className="flex flex-wrap gap-1">
                        {task.tags?.slice(0, 2).map((tag, i) => (
                          <span
                            key={i}
                            className="px-2 py-0.5 rounded-md text-[10px] font-semibold"
                            style={{
                              backgroundColor: `${tag.color}22`,
                              color: tag.color,
                            }}
                          >
                            {tag.label}
                          </span>
                        ))}
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold border ${prio.color}`}
                      >
                        <Flag className="w-2.5 h-2.5" />
                        {prio.label}
                      </span>
                    </div>

                    <h4 className="text-sm font-semibold text-[var(--text-primary)] leading-snug mb-2 group-hover:text-[var(--accent)]">
                      {task.title}
                    </h4>

                    {task.linkedCanvasId && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onJumpToCanvas(task.linkedCanvasId, task.linkedElementId);
                        }}
                        className="mb-2.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[10px] font-medium text-[var(--accent)] cursor-pointer"
                      >
                        <PenTool className="w-2.5 h-2.5" /> Linked to Canvas
                      </button>
                    )}

                    {/* Subtask progress */}
                    {totalSubtasks > 0 && (
                      <div className="mb-2.5">
                        <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)] mb-1">
                          <span className="flex items-center gap-1">
                            <CheckSquare className="w-3 h-3" /> {doneSubtasks}/{totalSubtasks}
                          </span>
                        </div>
                        <div className="h-1 rounded-full bg-[var(--bg-hover)] overflow-hidden">
                          <div
                            className="h-full bg-[var(--accent)] rounded-full transition-all"
                            style={{ width: `${(doneSubtasks / totalSubtasks) * 100}%` }}
                          />
                        </div>
                      </div>
                    )}

                    {/* Footer: Assignees, Due Date, Comments */}
                    <div className="flex items-center justify-between pt-2 border-t border-[var(--border-color)]">
                      <div className="flex -space-x-1.5">
                        {task.assignees?.slice(0, 3).map((u) => (
                          <div
                            key={u._id}
                            title={u.name}
                            className="w-6 h-6 rounded-full border-2 border-[var(--bg-surface)] flex items-center justify-center text-[10px] font-bold text-white"
                            style={{ backgroundColor: u.avatarColor || '#D99B26' }}
                          >
                            {u.name?.charAt(0)}
                          </div>
                        ))}
                      </div>

                      <div className="flex items-center gap-2.5 text-[11px] text-[var(--text-muted)]">
                        {task.comments?.length > 0 && (
                          <span className="flex items-center gap-1">
                            <MessageSquare className="w-3 h-3" />
                            {task.comments.length}
                          </span>
                        )}
                        {task.dueDate && (
                          <span className="flex items-center gap-1">
                            <Calendar className="w-3 h-3" />
                            {new Date(task.dueDate).toLocaleDateString(undefined, {
                              month: 'short',
                              day: 'numeric',
                            })}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}

              {colTasks.length === 0 && inlineCol !== col.id && (
                <button
                  onClick={() => setInlineCol(col.id)}
                  className="w-full py-6 border border-dashed border-[var(--border-color)] rounded-xl text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:border-[var(--accent-border)] transition cursor-pointer"
                >
                  + Add task
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
