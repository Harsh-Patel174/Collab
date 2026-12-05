import React, { useState } from 'react';
import { UserPlus, Trash2, Activity, Shield, Mail } from 'lucide-react';

export default function ActivityTeamView({
  currentUser,
  workspace,
  activities = [],
  onInviteMember,
  onUpdateMemberRole,
  onRemoveMember,
}) {
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('editor');
  const [statusMsg, setStatusMsg] = useState({ type: '', text: '' });

  const currentUserId = currentUser?._id || currentUser?.id;
  const ownerId = workspace?.owner?._id || workspace?.owner;
  const currentMembership = (workspace?.members || []).find(
    (m) => (m.user?._id || m.user) === currentUserId
  );
  const isCurrentUserAdmin =
    Boolean(currentUserId && ownerId && currentUserId === ownerId) ||
    currentMembership?.role === 'admin';

  const handleInvite = async (e) => {
    e.preventDefault();
    if (!email.trim()) return;
    setStatusMsg({ type: '', text: '' });
    try {
      await onInviteMember(email.trim(), role);
      setEmail('');
      setStatusMsg({ type: 'ok', text: 'Collaborator added to workspace!' });
    } catch (err) {
      setStatusMsg({ type: 'err', text: err.message });
    }
  };

  const handleRoleChange = async (userId, nextRole) => {
    setStatusMsg({ type: '', text: '' });
    try {
      await onUpdateMemberRole(userId, nextRole);
      setStatusMsg({ type: 'ok', text: `Member role updated to ${nextRole}.` });
    } catch (err) {
      setStatusMsg({ type: 'err', text: err.message });
    }
  };

  return (
    <div className="h-full overflow-y-auto p-6 grid lg:grid-cols-2 gap-6 max-w-6xl mx-auto">
      {/* Team Panel */}
      <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-color)] p-5 flex flex-col">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="font-bold text-base font-display text-[var(--text-primary)]">Workspace Members</h3>
            <p className="text-xs text-[var(--text-secondary)]">Invite existing Collab users by email to collaborate.</p>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)] text-xs font-semibold">
            {workspace?.members?.length || 0} members
          </span>
        </div>

        <form onSubmit={handleInvite} className="flex gap-2 mb-4">
          <div className="relative flex-1">
            <Mail className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="teammate@company.com"
              className="w-full pl-8 pr-3 py-2 rounded-lg bg-[var(--bg-input)] border border-[var(--border-color)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
            />
          </div>
          <select
            value={role}
            onChange={(e) => setRole(e.target.value)}
            className="px-2.5 py-2 rounded-lg bg-[var(--bg-input)] border border-[var(--border-color)] text-xs text-[var(--text-primary)] focus:outline-none"
          >
            <option value="editor">Editor</option>
            <option value="admin">Admin</option>
            <option value="viewer">Viewer</option>
          </select>
          <button
            type="submit"
            className="px-3.5 py-2 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5" /> Add
          </button>
        </form>

        {statusMsg.text && (
          <div
            className={`mb-4 p-2.5 rounded-lg text-xs border ${
              statusMsg.type === 'ok'
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-500'
                : 'bg-rose-500/10 border-rose-500/30 text-rose-400'
            }`}
          >
            {statusMsg.text}
          </div>
        )}

        <div className="space-y-2 overflow-y-auto">
          {(workspace?.members || []).map((m) => {
            const u = m.user;
            if (!u) return null;
            const isOwner = ownerId === u._id;
            return (
              <div
                key={u._id}
                className="p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-color)] flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold text-white shrink-0"
                    style={{ backgroundColor: u.avatarColor || '#D99B26' }}
                  >
                    {u.name?.charAt(0)}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[var(--text-primary)] truncate">{u.name}</div>
                    <div className="text-xs text-[var(--text-secondary)] truncate">
                      {u.email} • {u.title || 'Collaborator'}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {isCurrentUserAdmin && !isOwner ? (
                    <div className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[var(--bg-surface)] border border-[var(--border-color)] text-[11px] font-medium text-[var(--text-primary)]">
                      <Shield className="w-3 h-3 text-[var(--accent)] shrink-0" />
                      <select
                        value={m.role}
                        onChange={(e) => handleRoleChange(u._id, e.target.value)}
                        aria-label={`Change role for ${u.name}`}
                        className="bg-transparent text-[11px] font-medium text-[var(--text-primary)] focus:outline-none cursor-pointer capitalize"
                      >
                        <option value="admin" className="bg-[var(--bg-surface)] text-[var(--text-primary)]">Admin</option>
                        <option value="editor" className="bg-[var(--bg-surface)] text-[var(--text-primary)]">Editor</option>
                        <option value="viewer" className="bg-[var(--bg-surface)] text-[var(--text-primary)]">Viewer</option>
                      </select>
                    </div>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--bg-surface)] border border-[var(--border-color)] text-[11px] font-medium text-[var(--text-secondary)] capitalize">
                      <Shield className="w-3 h-3 text-[var(--accent)]" />
                      {isOwner ? 'Owner' : m.role}
                    </span>
                  )}
                  {isCurrentUserAdmin && !isOwner && (
                    <button
                      onClick={() => onRemoveMember(u._id)}
                      title="Remove member"
                      className="p-1.5 text-[var(--text-muted)] hover:text-rose-400 rounded cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Activity Feed */}
      <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-color)] p-5 flex flex-col">
        <div className="flex items-center gap-2 mb-4">
          <Activity className="w-4 h-4 text-[var(--accent)]" />
          <h3 className="font-bold text-base font-display text-[var(--text-primary)]">Workspace Activity</h3>
        </div>
        <div className="space-y-3 overflow-y-auto flex-1">
          {activities.map((log) => (
            <div key={log._id} className="p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-color)]">
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="text-xs font-semibold text-[var(--text-primary)]">
                  {log.actorName}{' '}
                  <span className="font-normal text-[var(--text-secondary)]">{log.action}</span>{' '}
                  <span className="text-[var(--accent)]">{log.entityTitle}</span>
                </span>
                <span className="text-[10px] text-[var(--text-muted)] shrink-0">
                  {new Date(log.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
              {log.details && <p className="text-[11px] text-[var(--text-secondary)]">{log.details}</p>}
            </div>
          ))}
          {activities.length === 0 && (
            <div className="text-xs text-[var(--text-muted)] text-center py-8">No recent activity logged yet.</div>
          )}
        </div>
      </div>
    </div>
  );
}
