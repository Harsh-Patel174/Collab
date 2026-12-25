import React, { useState, useEffect } from 'react';
import {
  X,
  FolderKanban,
  Rocket,
  Layers,
  Palette,
  Code2,
  Briefcase,
  Sparkles,
  Globe,
  Plus,
  Trash2,
  Check,
  Pipette,
} from 'lucide-react';

const COLORS = ['#E5A93C', '#22C55E', '#3B82F6', '#EC4899', '#10B981', '#F59E0B', '#EF4444'];

function AccentColorPicker({ color, onChange }) {
  const safeHex = /^#[0-9a-fA-F]{6}$/.test(color || '') ? color : '#E5A93C';
  const [hexDraft, setHexDraft] = useState(safeHex);

  useEffect(() => {
    setHexDraft(safeHex);
  }, [safeHex]);

  const commitHex = () => {
    const raw = hexDraft.trim();
    const norm = raw.startsWith('#') ? raw : `#${raw}`;
    if (/^#[0-9a-fA-F]{6}$/.test(norm)) {
      onChange(norm.toUpperCase());
    } else if (/^#[0-9a-fA-F]{3}$/.test(norm)) {
      onChange(`#${norm[1]}${norm[1]}${norm[2]}${norm[2]}${norm[3]}${norm[3]}`.toUpperCase());
    } else {
      setHexDraft(safeHex);
    }
  };

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center gap-2 pt-0.5">
        {COLORS.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => onChange(c)}
            className={`w-7 h-7 rounded-full transition cursor-pointer ${
              safeHex.toUpperCase() === c.toUpperCase()
                ? 'ring-2 ring-[var(--accent)] ring-offset-2 ring-offset-[var(--bg-surface)]'
                : ''
            }`}
            style={{ backgroundColor: c }}
          />
        ))}
        <label
          title="Pick any custom color"
          className={`w-7 h-7 rounded-full border border-[var(--border-color)] flex items-center justify-center cursor-pointer transition hover:scale-105 ${
            !COLORS.some((c) => c.toUpperCase() === safeHex.toUpperCase())
              ? 'ring-2 ring-[var(--accent)] ring-offset-2 ring-offset-[var(--bg-surface)]'
              : ''
          }`}
          style={{
            background:
              'conic-gradient(#EF4444, #F59E0B, #22C55E, #06B6D4, #3B82F6, #EC4899, #EF4444)',
          }}
        >
          <span className="w-3.5 h-3.5 rounded-full bg-[var(--bg-surface)] flex items-center justify-center">
            <Pipette className="w-2.5 h-2.5 text-[var(--text-primary)]" />
          </span>
          <input
            type="color"
            value={safeHex}
            onChange={(e) => onChange(e.target.value.toUpperCase())}
            className="sr-only"
          />
        </label>
      </div>

      <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-[var(--bg-input)] border border-[var(--border-color)] max-w-[170px]">
        <span
          className="w-4 h-4 rounded border border-[var(--border-color)] shrink-0"
          style={{ backgroundColor: safeHex }}
        />
        <input
          type="text"
          value={hexDraft}
          onChange={(e) => setHexDraft(e.target.value)}
          onBlur={commitHex}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commitHex();
            }
          }}
          placeholder="#E5A93C"
          className="w-full bg-transparent text-xs font-mono text-[var(--text-primary)] focus:outline-none uppercase"
        />
      </div>
    </div>
  );
}

export const SPACE_ICONS = {
  FolderKanban,
  Rocket,
  Layers,
  Palette,
  Code2,
  Briefcase,
  Sparkles,
  Globe,
};

export const SPACE_TEMPLATES = [
  {
    id: 'custom',
    label: 'Standard Workflow',
    desc: 'Backlog → To Do → In Progress → Design Review → Done',
    statuses: [
      { id: 'backlog', label: 'Backlog', color: '#64748B', order: 0 },
      { id: 'todo', label: 'To Do', color: '#3B82F6', order: 1 },
      { id: 'in_progress', label: 'In Progress', color: '#F59E0B', order: 2 },
      { id: 'review', label: 'Design Review', color: '#EC4899', order: 3 },
      { id: 'done', label: 'Done', color: '#10B981', order: 4 },
    ],
  },
  {
    id: 'design',
    label: 'Product & Design',
    desc: 'Discovery → Wireframes → UI Critique → Ready for Dev → Shipped',
    statuses: [
      { id: 'discovery', label: 'Discovery', color: '#8B5CF6', order: 0 },
      { id: 'wireframes', label: 'Wireframes', color: '#06B6D4', order: 1 },
      { id: 'critique', label: 'UI Critique', color: '#EC4899', order: 2 },
      { id: 'handoff', label: 'Dev Handoff', color: '#F59E0B', order: 3 },
      { id: 'done', label: 'Shipped', color: '#10B981', order: 4 },
    ],
  },
  {
    id: 'engineering',
    label: 'Software Sprint',
    desc: 'Triage → Ready → Building → Code Review → QA → Deployed',
    statuses: [
      { id: 'triage', label: 'Triage', color: '#64748B', order: 0 },
      { id: 'todo', label: 'Ready', color: '#3B82F6', order: 1 },
      { id: 'in_progress', label: 'Building', color: '#F59E0B', order: 2 },
      { id: 'review', label: 'Code Review', color: '#8B5CF6', order: 3 },
      { id: 'qa', label: 'QA', color: '#EC4899', order: 4 },
      { id: 'done', label: 'Deployed', color: '#10B981', order: 5 },
    ],
  },
  {
    id: 'marketing',
    label: 'Campaign Launch',
    desc: 'Ideas → Copywriting → Creative → Scheduled → Published',
    statuses: [
      { id: 'ideas', label: 'Ideas', color: '#64748B', order: 0 },
      { id: 'copy', label: 'Copywriting', color: '#3B82F6', order: 1 },
      { id: 'creative', label: 'Creative', color: '#EC4899', order: 2 },
      { id: 'scheduled', label: 'Scheduled', color: '#F59E0B', order: 3 },
      { id: 'done', label: 'Published', color: '#10B981', order: 4 },
    ],
  },
];

export function SpaceIcon({ name = 'FolderKanban', className = 'w-4 h-4', style }) {
  const Icon = SPACE_ICONS[name] || FolderKanban;
  return <Icon className={className} style={style} />;
}

export function EntityModal({ open, title, initialData, onClose, onSubmit, submitLabel = 'Save' }) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [color, setColor] = useState('#E5A93C');

  useEffect(() => {
    if (open) {
      setName(initialData?.name || '');
      setDescription(initialData?.description || '');
      setColor(initialData?.color || '#E5A93C');
    }
  }, [open, initialData]);

  if (!open) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    onSubmit({ name: name.trim(), description: description.trim(), color });
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-color)] shadow-2xl overflow-hidden text-[var(--text-primary)]">
        <div className="px-5 py-4 border-b border-[var(--border-color)] flex items-center justify-between">
          <h3 className="font-bold text-base font-display">{title}</h3>
          <button onClick={onClose} className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">Name</label>
            <input
              type="text"
              required
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Design Systems"
              className="w-full px-3.5 py-2 rounded-lg bg-[var(--bg-input)] border border-[var(--border-color)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">Description</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional summary..."
              className="w-full px-3.5 py-2 rounded-lg bg-[var(--bg-input)] border border-[var(--border-color)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-2">Accent Color</label>
            <AccentColorPicker color={color} onChange={setColor} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-xs font-medium text-[var(--text-primary)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-semibold cursor-pointer"
            >
              {submitLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function SpaceModal({ open, initialData, onClose, onSubmit }) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [color, setColor] = useState('#E5A93C');
  const [icon, setIcon] = useState('FolderKanban');
  const [template, setTemplate] = useState('custom');
  const [statuses, setStatuses] = useState(SPACE_TEMPLATES[0].statuses);
  const [newStatusLabel, setNewStatusLabel] = useState('');

  useEffect(() => {
    if (open) {
      setName(initialData?.name || '');
      setDescription(initialData?.description || '');
      setColor(initialData?.color || '#E5A93C');
      setIcon(initialData?.icon || 'FolderKanban');
      setTemplate(initialData?.template || 'custom');
      setStatuses(
        initialData?.statuses?.length
          ? initialData.statuses.map((s) => ({ ...s }))
          : SPACE_TEMPLATES[0].statuses.map((s) => ({ ...s }))
      );
      setNewStatusLabel('');
    }
  }, [open, initialData]);

  if (!open) return null;

  const applyTemplate = (tpl) => {
    setTemplate(tpl.id);
    setStatuses(tpl.statuses.map((s) => ({ ...s })));
  };

  const handleAddStatus = () => {
    if (!newStatusLabel.trim()) return;
    const id = newStatusLabel
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '') || `status_${Date.now()}`;
    setStatuses((prev) => [
      ...prev,
      {
        id,
        label: newStatusLabel.trim(),
        color: COLORS[prev.length % COLORS.length],
        order: prev.length,
      },
    ]);
    setNewStatusLabel('');
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    onSubmit({
      name: name.trim(),
      description: description.trim(),
      color,
      icon,
      template,
      statuses: statuses.map((s, idx) => ({ ...s, order: idx })),
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-xl max-h-[90vh] flex flex-col rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-color)] shadow-2xl overflow-hidden text-[var(--text-primary)]">
        <div className="px-5 py-4 border-b border-[var(--border-color)] flex items-center justify-between shrink-0">
          <h3 className="font-bold text-base font-display">
            {initialData ? 'Edit Space & Workflow' : 'Create New Space'}
          </h3>
          <button onClick={onClose} className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-5 overflow-y-auto flex-1">
          {/* Name & Description */}
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">Space Name</label>
              <input
                type="text"
                required
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Mobile App V2"
                className="w-full px-3.5 py-2 rounded-lg bg-[var(--bg-input)] border border-[var(--border-color)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">Description</label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="What this space organizes..."
                className="w-full px-3.5 py-2 rounded-lg bg-[var(--bg-input)] border border-[var(--border-color)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
              />
            </div>
          </div>

          {/* Icon & Accent Color */}
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-2">Space Icon</label>
              <div className="flex flex-wrap gap-1.5">
                {Object.keys(SPACE_ICONS).map((key) => {
                  const active = icon === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setIcon(key)}
                      className={`p-2 rounded-lg border transition cursor-pointer ${
                        active
                          ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent)]'
                          : 'bg-[var(--bg-elevated)] border-[var(--border-color)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <SpaceIcon name={key} className="w-4 h-4" />
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="block text-xs font-medium text-[var(--text-secondary)]">Accent Color</label>
                <span
                  className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[10px] font-semibold text-white shadow-xs"
                  style={{ backgroundColor: color || '#E5A93C' }}
                >
                  <SpaceIcon name={icon} className="w-3 h-3" />
                  Preview
                </span>
              </div>
              <AccentColorPicker color={color} onChange={setColor} />
            </div>
          </div>

          {/* Workflow Templates (only when creating or switching template) */}
          {!initialData && (
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-2">Workflow Template</label>
              <div className="grid grid-cols-2 gap-2">
                {SPACE_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => applyTemplate(tpl)}
                    className={`text-left p-2.5 rounded-xl border transition cursor-pointer ${
                      template === tpl.id
                        ? 'bg-[var(--accent-soft)] border-[var(--accent)]'
                        : 'bg-[var(--bg-elevated)] border-[var(--border-color)] hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    <div className="text-xs font-bold text-[var(--text-primary)]">{tpl.label}</div>
                    <div className="text-[10px] text-[var(--text-muted)] line-clamp-1 mt-0.5">{tpl.desc}</div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Custom Task Statuses */}
          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-2">
              Workflow Statuses ({statuses.length})
            </label>
            <div className="space-y-1.5 mb-2.5 max-h-40 overflow-y-auto pr-1">
              {statuses.map((st, idx) => (
                <div
                  key={`${st.id}-${idx}`}
                  className="flex items-center gap-2 p-2 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-color)]"
                >
                  <input
                    type="color"
                    value={st.color}
                    onChange={(e) =>
                      setStatuses((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, color: e.target.value } : item))
                      )
                    }
                    className="w-6 h-6 rounded border-0 bg-transparent cursor-pointer p-0 shrink-0"
                  />
                  <input
                    type="text"
                    value={st.label}
                    onChange={(e) =>
                      setStatuses((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, label: e.target.value } : item))
                      )
                    }
                    className="flex-1 bg-transparent text-xs font-medium text-[var(--text-primary)] focus:outline-none"
                  />
                  {statuses.length > 2 && (
                    <button
                      type="button"
                      onClick={() => setStatuses((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-[var(--text-muted)] hover:text-rose-400 p-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={newStatusLabel}
                onChange={(e) => setNewStatusLabel(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddStatus();
                  }
                }}
                placeholder="Add custom status (e.g. QA Review)..."
                className="flex-1 px-3 py-1.5 rounded-lg bg-[var(--bg-input)] border border-[var(--border-color)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
              />
              <button
                type="button"
                onClick={handleAddStatus}
                className="px-3 py-1.5 rounded-lg bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border-color)] text-xs font-medium flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add
              </button>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-color)]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-xs font-medium text-[var(--text-primary)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-semibold cursor-pointer"
            >
              {initialData ? 'Save Space' : 'Create Space'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function CreateTaskModal({
  open,
  statuses = [],
  members = [],
  currentUser = null,
  defaultStatus = 'todo',
  defaultDueDate = '',
  onClose,
  onCreate,
}) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState(defaultStatus);
  const [priority, setPriority] = useState('normal');
  const [dueDate, setDueDate] = useState(defaultDueDate);
  const [assignees, setAssignees] = useState([]);
  const [tagText, setTagText] = useState('');

  useEffect(() => {
    if (open) {
      setTitle('');
      setDescription('');
      setStatus(defaultStatus || 'todo');
      setPriority('normal');
      setDueDate(defaultDueDate || '');
      setAssignees([]);
      setTagText('');
    }
  }, [open, defaultStatus, defaultDueDate]);

  if (!open) return null;

  const toggleAssignee = (uid) => {
    setAssignees((prev) => (prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    const tags = tagText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .map((label, i) => ({ label, color: COLORS[i % COLORS.length] }));

    onCreate({
      title: title.trim(),
      description: description.trim(),
      status,
      priority,
      dueDate: dueDate || null,
      assignees,
      tags,
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-color)] shadow-2xl overflow-hidden text-[var(--text-primary)]">
        <div className="px-5 py-4 border-b border-[var(--border-color)] flex items-center justify-between">
          <h3 className="font-bold text-base font-display">Create New Task</h3>
          <button onClick={onClose} className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">Task Title</label>
            <input
              type="text"
              required
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Build interactive prototype for onboarding"
              className="w-full px-3.5 py-2 rounded-lg bg-[var(--bg-input)] border border-[var(--border-color)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">Description</label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Acceptance criteria, design links, notes..."
              className="w-full px-3.5 py-2 rounded-lg bg-[var(--bg-input)] border border-[var(--border-color)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg bg-[var(--bg-input)] border border-[var(--border-color)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
              >
                {statuses.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">Priority</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg bg-[var(--bg-input)] border border-[var(--border-color)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
              >
                <option value="urgent">Urgent</option>
                <option value="high">High</option>
                <option value="normal">Normal</option>
                <option value="low">Low</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">Due Date</label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg bg-[var(--bg-input)] border border-[var(--border-color)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">Tags (comma separated)</label>
            <input
              type="text"
              value={tagText}
              onChange={(e) => setTagText(e.target.value)}
              placeholder="Design, Frontend, Sprint 1"
              className="w-full px-3.5 py-2 rounded-lg bg-[var(--bg-input)] border border-[var(--border-color)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
            />
          </div>

          {members.length > 0 && (
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-medium text-[var(--text-secondary)]">
                  Assignees ({assignees.length})
                </label>
                <div className="flex items-center gap-2">
                  {currentUser && !assignees.includes(currentUser._id || currentUser.id) && (
                    <button
                      type="button"
                      onClick={() => toggleAssignee(currentUser._id || currentUser.id)}
                      className="text-[11px] font-semibold text-[var(--accent)] hover:underline cursor-pointer"
                    >
                      Assign to me
                    </button>
                  )}
                  {assignees.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setAssignees([])}
                      className="text-[11px] text-[var(--text-muted)] hover:text-rose-400 cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {members.map((m) => {
                  const u = m.user;
                  if (!u) return null;
                  const selected = assignees.includes(u._id);
                  const isMe = currentUser && String(u._id) === String(currentUser._id || currentUser.id);
                  return (
                    <button
                      key={u._id}
                      type="button"
                      onClick={() => toggleAssignee(u._id)}
                      className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs border transition cursor-pointer ${
                        selected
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
                      {selected && <Check className="w-3 h-3 text-[var(--accent)]" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-xs font-medium text-[var(--text-primary)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-semibold cursor-pointer"
            >
              Create Task
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
