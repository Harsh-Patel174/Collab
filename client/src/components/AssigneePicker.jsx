import React, { useState, useRef, useEffect } from 'react';
import { UserPlus, Check, Search, X } from 'lucide-react';

export default function AssigneePicker({
  assignees = [],
  members = [],
  currentUser = null,
  onChange,
  align = 'left',
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [pos, setPos] = useState({ top: 0, left: 0 });
  const triggerRef = useRef(null);
  const menuRef = useRef(null);

  const memberUsers = members.map((m) => m.user).filter(Boolean);
  const assignedIds = (assignees || []).map((a) => String(a._id || a));
  const assignedUsers = assignedIds
    .map((id) => {
      const fromTask = (assignees || []).find((a) => String(a._id || a) === id && typeof a === 'object' && a.name);
      if (fromTask) return fromTask;
      return memberUsers.find((u) => String(u._id) === id);
    })
    .filter(Boolean);

  const currentUserId = currentUser ? String(currentUser._id || currentUser.id) : '';
  const isCurrentUserAssigned = Boolean(currentUserId && assignedIds.includes(currentUserId));

  const updateMenuPosition = () => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const menuWidth = 248;
    const estimatedHeight = 290;

    let left = rect.left;
    if (align === 'right') left = rect.right - menuWidth;
    if (align === 'center') left = rect.left + rect.width / 2 - menuWidth / 2;
    left = Math.max(12, Math.min(left, window.innerWidth - menuWidth - 12));

    const openAbove = rect.bottom + estimatedHeight > window.innerHeight - 12 && rect.top > estimatedHeight;
    const top = openAbove ? Math.max(12, rect.top - estimatedHeight - 6) : rect.bottom + 6;

    setPos({ top, left });
  };

  useEffect(() => {
    if (!open) return;
    updateMenuPosition();

    const onDocClick = (e) => {
      if (
        triggerRef.current?.contains(e.target) ||
        menuRef.current?.contains(e.target)
      ) {
        return;
      }
      setOpen(false);
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };

    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const toggleMember = (uid) => {
    const strId = String(uid);
    const next = assignedIds.includes(strId)
      ? assignedIds.filter((id) => id !== strId)
      : [...assignedIds, strId];
    onChange(next);
  };

  const assignToMe = () => {
    if (!currentUserId || isCurrentUserAssigned) return;
    onChange([...assignedIds, currentUserId]);
  };

  const clearAll = () => {
    onChange([]);
  };

  const q = query.trim().toLowerCase();
  const filteredMembers = q
    ? memberUsers.filter(
        (u) =>
          u.name?.toLowerCase().includes(q) ||
          u.email?.toLowerCase().includes(q) ||
          u.title?.toLowerCase().includes(q)
      )
    : memberUsers;

  return (
    <div
      className="relative inline-flex items-center"
      onClick={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
    >
      <button
        ref={triggerRef}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setQuery('');
          setOpen((v) => !v);
        }}
        title={
          assignedUsers.length > 0
            ? `Assigned to ${assignedUsers.map((u) => u.name).join(', ')} (click to change)`
            : 'Assign task'
        }
        className="inline-flex items-center gap-1 rounded-full py-0.5 px-1 hover:bg-[var(--bg-hover)] transition cursor-pointer"
      >
        {assignedUsers.length > 0 ? (
          <div className="flex items-center -space-x-1.5">
            {assignedUsers.slice(0, 3).map((u) => (
              <div
                key={u._id}
                title={u.name}
                className="w-6 h-6 rounded-full border-2 border-[var(--bg-surface)] flex items-center justify-center text-[10px] font-bold text-white shadow-xs"
                style={{ backgroundColor: u.avatarColor || '#D99B26' }}
              >
                {u.name?.charAt(0)?.toUpperCase()}
              </div>
            ))}
            {assignedUsers.length > 3 && (
              <div className="w-6 h-6 rounded-full border-2 border-[var(--bg-surface)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] flex items-center justify-center text-[9px] font-bold">
                +{assignedUsers.length - 3}
              </div>
            )}
            <span className="ml-2 w-5 h-5 rounded-full border border-dashed border-[var(--border-color)] flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--accent)] hover:border-[var(--accent-border)] opacity-0 group-hover:opacity-100 transition">
              <UserPlus className="w-2.5 h-2.5" />
            </span>
          </div>
        ) : (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-dashed border-[var(--border-color)] text-[10px] font-medium text-[var(--text-muted)] hover:text-[var(--accent)] hover:border-[var(--accent-border)] transition">
            <UserPlus className="w-3 h-3" />
            Assign
          </span>
        )}
      </button>

      {open && (
        <div
          ref={menuRef}
          style={{ top: pos.top, left: pos.left, width: 248 }}
          onClick={(e) => e.stopPropagation()}
          className="fixed z-[70] rounded-xl bg-[var(--bg-surface)] border border-[var(--border-color)] shadow-2xl overflow-hidden text-left"
        >
          <div className="px-3 py-2 border-b border-[var(--border-color)] bg-[var(--bg-elevated)]/50 flex items-center justify-between">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Assign Task ({assignedUsers.length})
            </span>
            <div className="flex items-center gap-1.5">
              {currentUserId && !isCurrentUserAssigned && (
                <button
                  type="button"
                  onClick={assignToMe}
                  className="text-[10px] font-semibold text-[var(--accent)] hover:underline cursor-pointer"
                >
                  Assign me
                </button>
              )}
              {assignedUsers.length > 0 && (
                <button
                  type="button"
                  onClick={clearAll}
                  title="Unassign all"
                  className="text-[10px] font-medium text-[var(--text-muted)] hover:text-rose-400 cursor-pointer flex items-center gap-0.5"
                >
                  <X className="w-2.5 h-2.5" />
                  Clear
                </button>
              )}
            </div>
          </div>

          {memberUsers.length > 4 && (
            <div className="p-2 border-b border-[var(--border-color)]">
              <div className="relative">
                <Search className="w-3 h-3 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Filter team members..."
                  className="w-full pl-7 pr-2.5 py-1 rounded-lg bg-[var(--bg-input)] border border-[var(--border-color)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                />
              </div>
            </div>
          )}

          <div className="p-1.5 max-h-56 overflow-y-auto space-y-0.5">
            {filteredMembers.map((u) => {
              const selected = assignedIds.includes(String(u._id));
              const isMe = currentUserId && String(u._id) === currentUserId;
              return (
                <button
                  key={u._id}
                  type="button"
                  onClick={() => toggleMember(u._id)}
                  className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-left transition cursor-pointer ${
                    selected
                      ? 'bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--text-primary)]'
                      : 'border border-transparent hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-6 h-6 rounded-full text-[11px] font-bold flex items-center justify-center text-white shrink-0"
                      style={{ backgroundColor: u.avatarColor || '#D99B26' }}
                    >
                      {u.name?.charAt(0)?.toUpperCase()}
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-[var(--text-primary)] truncate">
                        {u.name}
                        {isMe && <span className="ml-1 text-[10px] text-[var(--accent)]">(You)</span>}
                      </div>
                      {u.title && (
                        <div className="text-[10px] text-[var(--text-muted)] truncate">{u.title}</div>
                      )}
                    </div>
                  </div>
                  {selected && <Check className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />}
                </button>
              );
            })}

            {filteredMembers.length === 0 && (
              <div className="px-3 py-4 text-center text-xs text-[var(--text-muted)]">
                No matching workspace members
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
