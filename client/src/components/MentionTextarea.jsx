import React, { useState, useRef } from 'react';
import { AtSign } from 'lucide-react';

function normalizeUsers(members = []) {
  return members
    .map((m) => m?.user || m)
    .filter((u) => u && (u._id || u.name));
}

function escapeRegExp(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function renderTextWithMentions(text = '', members = []) {
  if (!text) return null;
  const users = normalizeUsers(members);
  const terms = new Set(['channel', 'everyone']);
  for (const u of users) {
    const full = String(u.name || '').trim();
    const first = full.split(/\s+/)[0] || '';
    const slug = full.replace(/\s+/g, '');
    if (full.length >= 2) terms.add(full);
    if (slug.length >= 2) terms.add(slug);
    if (first.length >= 2) terms.add(first);
  }
  const sorted = Array.from(terms).sort((a, b) => b.length - a.length);
  if (sorted.length === 0) return text;

  const pattern = new RegExp(`(@(?:${sorted.map(escapeRegExp).join('|')}))(?=$|[\\s.,!?:;)\\]}"'])`, 'gi');
  const parts = String(text).split(pattern);

  return parts.map((part, idx) => {
    if (idx % 2 === 1 && part.startsWith('@')) {
      return (
        <span
          key={idx}
          className="inline-block px-1.5 py-0.2 rounded-md bg-[var(--accent)]/20 text-[var(--accent)] font-semibold"
        >
          {part}
        </span>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export default function MentionTextarea({
  value,
  onChange,
  onSubmit,
  onPaste,
  members = [],
  placeholder = 'Write a message... (type @ to mention)',
  rows = 1,
  className = '',
  inputRef: externalRef = null,
}) {
  const internalRef = useRef(null);
  const ref = externalRef || internalRef;
  const [mentionState, setMentionState] = useState(null); // { start, end, query }
  const [activeIndex, setActiveIndex] = useState(0);

  const users = normalizeUsers(members);
  const options = mentionState
    ? [
        ...users
          .filter((u) => {
            const q = mentionState.query.toLowerCase();
            return (
              !q ||
              u.name?.toLowerCase().includes(q) ||
              u.email?.toLowerCase().includes(q)
            );
          })
          .map((u) => ({
            id: u._id,
            label: u.name,
            sub: u.title || u.email || 'Teammate',
            avatarColor: u.avatarColor || '#E5A93C',
            insertValue: `@${u.name}`,
          })),
        ...('channel'.includes(mentionState.query.toLowerCase()) || !mentionState.query
          ? [
              {
                id: '__channel',
                label: 'channel',
                sub: 'Notify everyone in this channel',
                avatarColor: '#0EA5E9',
                insertValue: '@channel',
              },
            ]
          : []),
      ].slice(0, 7)
    : [];

  const detectMention = (nextVal, cursorPos) => {
    const beforeCursor = nextVal.slice(0, cursorPos);
    const match = /(^|\s)@([^\s@]{0,24})$/.exec(beforeCursor);
    if (match) {
      const start = cursorPos - match[2].length - 1;
      setMentionState({ start, end: cursorPos, query: match[2] });
      setActiveIndex(0);
    } else {
      setMentionState(null);
    }
  };

  const applyMention = (opt) => {
    if (!mentionState || !opt) return;
    const before = value.slice(0, mentionState.start);
    const after = value.slice(mentionState.end);
    const spacer = after.startsWith(' ') ? '' : ' ';
    const nextVal = `${before}${opt.insertValue}${spacer}${after}`;
    const nextCursor = before.length + opt.insertValue.length + 1;
    setMentionState(null);
    onChange(nextVal);
    requestAnimationFrame(() => {
      if (ref.current) {
        ref.current.focus();
        ref.current.setSelectionRange(nextCursor, nextCursor);
      }
    });
  };

  return (
    <div className="relative flex-1 min-w-0">
      {mentionState && options.length > 0 && (
        <div className="absolute bottom-full mb-2 left-0 w-72 max-w-full rounded-xl bg-[var(--bg-surface)] border border-[var(--border-color)] shadow-2xl overflow-hidden z-50">
          <div className="px-3 py-1.5 border-b border-[var(--border-color)] bg-[var(--bg-elevated)] text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1.5">
            <AtSign className="w-3 h-3 text-[var(--accent)]" />
            Mention Teammate
          </div>
          <div className="max-h-52 overflow-y-auto py-1">
            {options.map((opt, idx) => (
              <button
                key={opt.id}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  applyMention(opt);
                }}
                className={`w-full px-3 py-2 flex items-center gap-2.5 text-left text-xs cursor-pointer transition ${
                  idx === activeIndex
                    ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                <span
                  className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold text-white shrink-0"
                  style={{ backgroundColor: opt.avatarColor }}
                >
                  {opt.id === '__channel' ? '@' : opt.label?.charAt(0)?.toUpperCase() || 'U'}
                </span>
                <div className="min-w-0">
                  <div className="font-semibold text-[var(--text-primary)] truncate">
                    @{opt.label}
                  </div>
                  <div className="text-[10px] text-[var(--text-muted)] truncate">{opt.sub}</div>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      <textarea
        ref={ref}
        rows={rows}
        value={value}
        onPaste={onPaste}
        onChange={(e) => {
          const val = e.target.value;
          onChange(val);
          detectMention(val, e.target.selectionStart ?? val.length);
        }}
        onClick={(e) => detectMention(value, e.target.selectionStart ?? value.length)}
        onBlur={() => setTimeout(() => setMentionState(null), 150)}
        onKeyDown={(e) => {
          if (mentionState && options.length > 0) {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setActiveIndex((i) => (i + 1) % options.length);
              return;
            }
            if (e.key === 'ArrowUp') {
              e.preventDefault();
              setActiveIndex((i) => (i - 1 + options.length) % options.length);
              return;
            }
            if (e.key === 'Enter' || e.key === 'Tab') {
              e.preventDefault();
              applyMention(options[activeIndex] || options[0]);
              return;
            }
            if (e.key === 'Escape') {
              e.preventDefault();
              setMentionState(null);
              return;
            }
          }
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            onSubmit?.();
          }
        }}
        placeholder={placeholder}
        className={className}
      />
    </div>
  );
}
