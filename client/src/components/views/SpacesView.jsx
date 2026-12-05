import React, { useState } from 'react';
import {
  Plus,
  Search,
  Star,
  Edit3,
  Copy,
  Trash2,
  Kanban,
  PenTool,
  FileText,
  ArrowRight,
  Layers,
} from 'lucide-react';
import { SpaceIcon } from '../Modals';

export default function SpacesView({
  workspace,
  projects = [],
  activeProject,
  onOpenSpace,
  onCreateSpace,
  onEditSpace,
  onToggleStarSpace,
  onDuplicateSpace,
  onDeleteSpace,
}) {
  const [filterText, setFilterText] = useState('');
  const [onlyStarred, setOnlyStarred] = useState(false);

  const visibleSpaces = projects.filter((p) => {
    if (onlyStarred && !p.starred) return false;
    if (!filterText.trim()) return true;
    const q = filterText.toLowerCase();
    return p.name?.toLowerCase().includes(q) || p.description?.toLowerCase().includes(q);
  });

  return (
    <div className="h-full overflow-y-auto p-6 max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold font-display text-[var(--text-primary)] flex items-center gap-2">
            <Layers className="w-5 h-5 text-[var(--accent)]" />
            {workspace?.name ? `${workspace.name} — Spaces` : 'Spaces'}
          </h2>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Organize teams, products, and sprints into dedicated Spaces with custom workflows, boards, and docs.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Filter spaces..."
              className="w-44 sm:w-56 pl-8 pr-3 py-1.5 rounded-lg bg-[var(--bg-input)] border border-[var(--border-color)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
            />
          </div>

          <button
            onClick={() => setOnlyStarred((v) => !v)}
            className={`px-3 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 cursor-pointer transition ${
              onlyStarred
                ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent)]'
                : 'bg-[var(--bg-surface)] border-[var(--border-color)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Star className={`w-3.5 h-3.5 ${onlyStarred ? 'fill-current' : ''}`} />
            Starred
          </button>

          <button
            onClick={onCreateSpace}
            className="px-3.5 py-1.5 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-semibold flex items-center gap-1.5 cursor-pointer shadow-sm"
          >
            <Plus className="w-3.5 h-3.5" />
            New Space
          </button>
        </div>
      </div>

      {/* Spaces Grid */}
      {visibleSpaces.length === 0 ? (
        <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-color)] p-12 text-center space-y-3">
          <Layers className="w-10 h-10 text-[var(--text-muted)] mx-auto opacity-50" />
          <p className="text-sm font-medium text-[var(--text-primary)]">
            {filterText || onlyStarred ? 'No matching spaces found.' : 'No spaces yet.'}
          </p>
          <button
            onClick={onCreateSpace}
            className="px-4 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Create Space
          </button>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {visibleSpaces.map((proj) => {
            const isActive = activeProject?._id === proj._id;
            const stats = proj.stats || { taskCount: 0, doneCount: 0, canvasCount: 0, docCount: 0 };
            const pct = stats.taskCount > 0 ? Math.round((stats.doneCount / stats.taskCount) * 100) : 0;

            return (
              <div
                key={proj._id}
                onClick={() => onOpenSpace(proj)}
                className={`group rounded-2xl bg-[var(--bg-surface)] border p-5 flex flex-col justify-between gap-4 cursor-pointer transition hover:shadow-lg ${
                  isActive
                    ? 'border-[var(--accent)] ring-1 ring-[var(--accent-soft)]'
                    : 'border-[var(--border-color)] hover:border-[var(--accent-border)]'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0 shadow-sm"
                        style={{ backgroundColor: proj.color || '#E5A93C' }}
                      >
                        <SpaceIcon name={proj.icon} className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h3 className="font-bold text-sm font-display text-[var(--text-primary)] truncate">
                            {proj.name}
                          </h3>
                          {isActive && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--accent-soft)] text-[var(--accent)] font-semibold shrink-0">
                              Active
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[var(--text-secondary)] line-clamp-2 mt-0.5">
                          {proj.description || 'Workspace space for tasks, design boards, and docs.'}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleStarSpace(proj);
                      }}
                      title={proj.starred ? 'Unstar space' : 'Star space'}
                      className={`p-1 rounded-lg cursor-pointer transition ${
                        proj.starred
                          ? 'text-[var(--accent)]'
                          : 'text-[var(--text-muted)] opacity-0 group-hover:opacity-100 hover:text-[var(--accent)]'
                      }`}
                    >
                      <Star className={`w-4 h-4 ${proj.starred ? 'fill-current' : ''}`} />
                    </button>
                  </div>

                  {/* Status Pills Preview */}
                  <div className="flex flex-wrap gap-1 mb-3">
                    {(proj.statuses || []).slice(0, 5).map((st) => (
                      <span
                        key={st.id}
                        className="px-2 py-0.5 rounded text-[10px] font-semibold"
                        style={{ backgroundColor: `${st.color}22`, color: st.color }}
                      >
                        {st.label}
                      </span>
                    ))}
                  </div>

                  {/* Stats & Progress */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                      <span className="flex items-center gap-3">
                        <span className="inline-flex items-center gap-1">
                          <Kanban className="w-3 h-3 text-[var(--accent)]" />
                          {stats.taskCount} tasks
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <PenTool className="w-3 h-3 text-[var(--link-blue)]" />
                          {stats.canvasCount} boards
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <FileText className="w-3 h-3 text-[var(--badge-green)]" />
                          {stats.docCount} docs
                        </span>
                      </span>
                      <span className="font-semibold text-[var(--text-primary)]">{pct}%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[var(--bg-elevated)] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: proj.color || 'var(--accent)',
                        }}
                      />
                    </div>
                  </div>
                </div>

                {/* Card Footer Actions */}
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="pt-3 border-t border-[var(--border-color)] flex items-center justify-between"
                >
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => onEditSpace(proj)}
                      title="Edit Space & Statuses"
                      className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => onDuplicateSpace(proj._id)}
                      title="Duplicate Space"
                      className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    {projects.length > 1 && (
                      <button
                        onClick={() => onDeleteSpace(proj._id)}
                        title="Delete Space"
                        className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <button
                    onClick={() => onOpenSpace(proj)}
                    className="text-xs font-semibold text-[var(--accent)] hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    Open Space <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
