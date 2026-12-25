import React, { useState, useEffect } from 'react';
import {
  X,
  Trash2,
  Plus,
  CheckSquare,
  Square,
  Send,
  PenTool,
  Calendar,
  Flag,
  Clock,
  Tag,
  Users,
  Check,
} from 'lucide-react';
import MentionTextarea, { renderTextWithMentions } from '../MentionTextarea';

const TAG_COLORS = ['#E5A93C', '#22C55E', '#3B82F6', '#EC4899', '#10B981', '#F59E0B'];

export default function TaskDetailDrawer({
  task,
  statuses = [],
  members = [],
  currentUser = null,
  onClose,
  onUpdateTask,
  onDeleteTask,
  onAddComment,
  onDeleteComment,
  onJumpToCanvas,
}) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [newSubtask, setNewSubtask] = useState('');
  const [commentText, setCommentText] = useState('');
  const [newTag, setNewTag] = useState('');

  useEffect(() => {
    if (task) {
      setTitle(task.title || '');
      setDescription(task.description || '');
    }
  }, [task]);

  if (!task) return null;

  const saveTitleBlur = () => {
    if (title.trim() && title.trim() !== task.title) {
      onUpdateTask(task._id, { title: title.trim() });
    }
  };

  const saveDescBlur = () => {
    if (description !== task.description) {
      onUpdateTask(task._id, { description });
    }
  };

  const toggleAssignee = (uid) => {
    const current = (task.assignees || []).map((a) => a._id || a);
    const next = current.includes(uid) ? current.filter((id) => id !== uid) : [...current, uid];
    onUpdateTask(task._id, { assignees: next });
  };

  const handleAddSubtask = (e) => {
    e.preventDefault();
    if (!newSubtask.trim()) return;
    const updated = [...(task.subtasks || []), { title: newSubtask.trim(), completed: false }];
    onUpdateTask(task._id, { subtasks: updated });
    setNewSubtask('');
  };

  const toggleSubtask = (idx) => {
    const updated = (task.subtasks || []).map((s, i) =>
      i === idx ? { ...s, completed: !s.completed } : s
    );
    onUpdateTask(task._id, { subtasks: updated });
  };

  const removeSubtask = (idx) => {
    const updated = (task.subtasks || []).filter((_, i) => i !== idx);
    onUpdateTask(task._id, { subtasks: updated });
  };

  const handleAddTag = (e) => {
    e.preventDefault();
    if (!newTag.trim()) return;
    const color = TAG_COLORS[(task.tags?.length || 0) % TAG_COLORS.length];
    onUpdateTask(task._id, {
      tags: [...(task.tags || []), { label: newTag.trim(), color }],
    });
    setNewTag('');
  };

  const removeTag = (idx) => {
    onUpdateTask(task._id, {
      tags: (task.tags || []).filter((_, i) => i !== idx),
    });
  };

  const handlePostComment = (e) => {
    e?.preventDefault();
    if (!commentText.trim()) return;
    onAddComment(task._id, commentText.trim());
    setCommentText('');
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex justify-end">
      <div className="w-full max-w-2xl bg-[var(--bg-surface)] border-l border-[var(--border-color)] h-full flex flex-col shadow-2xl text-[var(--text-primary)]">
        {/* Top bar */}
        <div className="px-6 py-4 border-b border-[var(--border-color)] flex items-center justify-between gap-4 bg-[var(--bg-sidebar)]">
          <div className="flex items-center gap-2">
            <select
              value={task.status}
              onChange={(e) => onUpdateTask(task._id, { status: e.target.value })}
              className="px-3 py-1.5 rounded-lg bg-[var(--bg-input)] border border-[var(--border-color)] text-xs font-semibold text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] cursor-pointer"
            >
              {statuses.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>

            {task.linkedCanvasId && (
              <button
                onClick={() => onJumpToCanvas(task.linkedCanvasId, task.linkedElementId)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent)] text-xs font-semibold cursor-pointer"
              >
                <PenTool className="w-3.5 h-3.5" /> Open in Canvas
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                onDeleteTask(task._id);
                onClose();
              }}
              title="Delete task"
              className="p-2 rounded-lg text-[var(--text-muted)] hover:text-rose-400 hover:bg-[var(--bg-hover)] transition cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
            </button>
            <button
              onClick={onClose}
              className="p-2 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={saveTitleBlur}
            className="w-full bg-transparent text-xl font-bold font-display text-[var(--text-primary)] focus:outline-none border-b border-transparent focus:border-[var(--accent)] pb-1"
          />

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 p-4 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-color)]">
            <div>
              <label className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-1">
                <Flag className="w-3 h-3" /> Priority
              </label>
              <select
                value={task.priority}
                onChange={(e) => onUpdateTask(task._id, { priority: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--bg-input)] border border-[var(--border-color)] text-xs text-[var(--text-primary)] focus:outline-none cursor-pointer"
              >
                <option value="urgent">Urgent</option>
                <option value="high">High</option>
                <option value="normal">Normal</option>
                <option value="low">Low</option>
              </select>
            </div>

            <div>
              <label className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-1">
                <Calendar className="w-3 h-3" /> Due Date
              </label>
              <input
                type="date"
                value={task.dueDate ? new Date(task.dueDate).toISOString().slice(0, 10) : ''}
                onChange={(e) => onUpdateTask(task._id, { dueDate: e.target.value || null })}
                className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--bg-input)] border border-[var(--border-color)] text-xs text-[var(--text-primary)] focus:outline-none"
              />
            </div>

            <div>
              <label className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-1">
                <Clock className="w-3 h-3" /> Estimate (hrs)
              </label>
              <input
                type="number"
                min={0}
                value={task.estimatedHours || 0}
                onChange={(e) => onUpdateTask(task._id, { estimatedHours: Number(e.target.value) })}
                className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--bg-input)] border border-[var(--border-color)] text-xs text-[var(--text-primary)] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                <Users className="w-3.5 h-3.5" /> Assignees ({(task.assignees || []).length})
              </label>
              <div className="flex items-center gap-2.5">
                {currentUser &&
                  !(task.assignees || []).some(
                    (a) => String(a._id || a) === String(currentUser._id || currentUser.id)
                  ) && (
                    <button
                      type="button"
                      onClick={() => toggleAssignee(currentUser._id || currentUser.id)}
                      className="text-xs font-semibold text-[var(--accent)] hover:underline cursor-pointer"
                    >
                      Assign to me
                    </button>
                  )}
                {(task.assignees || []).length > 0 && (
                  <button
                    type="button"
                    onClick={() => onUpdateTask(task._id, { assignees: [] })}
                    className="text-xs text-[var(--text-muted)] hover:text-rose-400 cursor-pointer"
                  >
                    Clear all
                  </button>
                )}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {members.map((m) => {
                const u = m.user;
                if (!u) return null;
                const active = (task.assignees || []).some((a) => String(a._id || a) === String(u._id));
                const isMe = currentUser && String(u._id) === String(currentUser._id || currentUser.id);
                return (
                  <button
                    key={u._id}
                    type="button"
                    title={u.title ? `${u.name} — ${u.title}` : u.name}
                    onClick={() => toggleAssignee(u._id)}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs border transition cursor-pointer ${
                      active
                        ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--text-primary)] font-medium'
                        : 'bg-[var(--bg-elevated)] border-[var(--border-color)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <span
                      className="w-4 h-4 rounded-full text-[10px] font-bold flex items-center justify-center text-white"
                      style={{ backgroundColor: u.avatarColor || '#D99B26' }}
                    >
                      {u.name?.charAt(0)?.toUpperCase()}
                    </span>
                    <span>
                      {u.name}
                      {isMe && <span className="ml-1 text-[10px] text-[var(--accent)]">(You)</span>}
                    </span>
                    {active && <Check className="w-3 h-3 text-[var(--accent)]" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-2">
              <Tag className="w-3.5 h-3.5" /> Tags
            </label>
            <div className="flex flex-wrap items-center gap-2">
              {(task.tags || []).map((tag, idx) => (
                <span
                  key={idx}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold"
                  style={{ backgroundColor: `${tag.color}25`, color: tag.color }}
                >
                  {tag.label}
                  <button onClick={() => removeTag(idx)} className="hover:opacity-75 cursor-pointer">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
              <form onSubmit={handleAddTag} className="inline-flex items-center gap-1">
                <input
                  type="text"
                  value={newTag}
                  onChange={(e) => setNewTag(e.target.value)}
                  placeholder="+ tag"
                  className="w-24 px-2 py-1 rounded-md bg-[var(--bg-input)] border border-[var(--border-color)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                />
              </form>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-2">
              Description
            </label>
            <textarea
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              onBlur={saveDescBlur}
              placeholder="Write detailed task notes, specs, or links..."
              className="w-full p-3.5 rounded-xl bg-[var(--bg-input)] border border-[var(--border-color)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-2">
              Subtasks ({(task.subtasks || []).filter((s) => s.completed).length}/{(task.subtasks || []).length})
            </label>
            <div className="space-y-1.5 mb-2.5">
              {(task.subtasks || []).map((sub, idx) => (
                <div
                  key={sub._id || idx}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-color)]"
                >
                  <button
                    onClick={() => toggleSubtask(idx)}
                    className="flex items-center gap-2.5 text-left flex-1 cursor-pointer"
                  >
                    {sub.completed ? (
                      <CheckSquare className="w-4 h-4 text-[var(--badge-green)] shrink-0" />
                    ) : (
                      <Square className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
                    )}
                    <span className={`text-xs ${sub.completed ? 'line-through text-[var(--text-muted)]' : 'text-[var(--text-primary)]'}`}>
                      {sub.title}
                    </span>
                  </button>
                  <button
                    onClick={() => removeSubtask(idx)}
                    className="text-[var(--text-muted)] hover:text-rose-400 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
            <form onSubmit={handleAddSubtask} className="flex gap-2">
              <input
                type="text"
                value={newSubtask}
                onChange={(e) => setNewSubtask(e.target.value)}
                placeholder="Add a subtask..."
                className="flex-1 px-3 py-2 rounded-lg bg-[var(--bg-input)] border border-[var(--border-color)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
              />
              <button
                type="submit"
                className="px-3 py-2 rounded-lg bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border-color)] text-xs font-medium flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add
              </button>
            </form>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-2">
              Comments ({task.comments?.length || 0})
            </label>
            <div className="space-y-3 mb-3">
              {(task.comments || []).map((c) => (
                <div key={c._id} className="p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-color)]">
                  <div className="flex items-center justify-between mb-1">
                    <div className="flex items-center gap-2">
                      <span
                        className="w-5 h-5 rounded-full text-[10px] font-bold flex items-center justify-center text-white"
                        style={{ backgroundColor: c.author?.avatarColor || '#D99B26' }}
                      >
                        {c.author?.name?.charAt(0) || 'U'}
                      </span>
                      <span className="text-xs font-semibold text-[var(--text-primary)]">{c.author?.name || 'Teammate'}</span>
                      <span className="text-[10px] text-[var(--text-muted)]">
                        {new Date(c.createdAt).toLocaleString()}
                      </span>
                    </div>
                    <button
                      onClick={() => onDeleteComment(task._id, c._id)}
                      className="text-[var(--text-muted)] hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed pl-7">
                    {renderTextWithMentions(c.text, members)}
                  </p>
                </div>
              ))}
            </div>
            <form onSubmit={handlePostComment} className="flex items-end gap-2">
              <MentionTextarea
                rows={1}
                value={commentText}
                onChange={setCommentText}
                onSubmit={() => handlePostComment()}
                members={members}
                placeholder="Write a comment... (type @ to mention)"
                className="w-full px-3.5 py-2 rounded-lg bg-[var(--bg-input)] border border-[var(--border-color)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] resize-none"
              />
              <button
                type="submit"
                className="px-3.5 py-2 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <Send className="w-3.5 h-3.5" /> Send
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
