import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';

export default function CalendarView({ tasks = [], statuses = [], onSelectTask, onCreateTaskOnDate }) {
  const [cursor, setCursor] = useState(() => new Date());

  const year = cursor.getFullYear();
  const month = cursor.getMonth();

  const firstDayOfMonth = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const cells = [];
  for (let i = 0; i < firstDayOfMonth; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(new Date(year, month, d));

  const statusColorMap = Object.fromEntries(statuses.map((s) => [s.id, s.color]));

  const prevMonth = () => setCursor(new Date(year, month - 1, 1));
  const nextMonth = () => setCursor(new Date(year, month + 1, 1));

  return (
    <div className="h-full flex flex-col p-5 overflow-hidden">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-bold font-display text-[var(--text-primary)]">
          {cursor.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
        </h2>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setCursor(new Date())}
            className="px-3 py-1.5 rounded-lg bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] border border-[var(--border-color)] text-xs font-medium text-[var(--text-primary)] cursor-pointer"
          >
            Today
          </button>
          <button
            onClick={prevMonth}
            className="p-1.5 rounded-lg bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] border border-[var(--border-color)] text-[var(--text-secondary)] cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            onClick={nextMonth}
            className="p-1.5 rounded-lg bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] border border-[var(--border-color)] text-[var(--text-secondary)] cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-px bg-[var(--border-color)] border border-[var(--border-color)] rounded-t-xl overflow-hidden text-center py-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
          <div key={d} className="bg-[var(--bg-sidebar)] py-1">{d}</div>
        ))}
      </div>

      <div className="flex-1 grid grid-cols-7 auto-rows-fr gap-px bg-[var(--border-color)] border-x border-b border-[var(--border-color)] rounded-b-xl overflow-y-auto">
        {cells.map((dateObj, idx) => {
          if (!dateObj) {
            return <div key={`empty-${idx}`} className="bg-[var(--bg-sidebar)] p-2" />;
          }

          const isoDate = `${dateObj.getFullYear()}-${String(dateObj.getMonth() + 1).padStart(2, '0')}-${String(
            dateObj.getDate()
          ).padStart(2, '0')}`;

          const dayTasks = tasks.filter((t) => {
            if (!t.dueDate) return false;
            return new Date(t.dueDate).toISOString().slice(0, 10) === isoDate;
          });

          const isToday = new Date().toISOString().slice(0, 10) === isoDate;

          return (
            <div
              key={isoDate}
              className="group bg-[var(--bg-surface)] p-2 flex flex-col min-h-[100px] hover:bg-[var(--bg-elevated)] transition"
            >
              <div className="flex items-center justify-between mb-1.5">
                <span
                  className={`text-xs font-semibold w-6 h-6 flex items-center justify-center rounded-full ${
                    isToday ? 'bg-[var(--accent)] text-[var(--accent-fg)]' : 'text-[var(--text-secondary)]'
                  }`}
                >
                  {dateObj.getDate()}
                </span>
                <button
                  onClick={() => onCreateTaskOnDate(isoDate)}
                  title="Add task on this date"
                  className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="space-y-1 overflow-y-auto">
                {dayTasks.map((t) => (
                  <button
                    key={t._id}
                    onClick={() => onSelectTask(t)}
                    className="w-full text-left px-2 py-1 rounded-md text-[11px] font-medium flex items-center justify-between gap-1.5 bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border-color)] text-[var(--text-primary)] cursor-pointer"
                  >
                    <span className="flex items-center gap-1.5 min-w-0">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: statusColorMap[t.status] || '#E5A93C' }}
                      />
                      <span className="truncate">{t.title}</span>
                    </span>
                    {t.assignees?.length > 0 && (
                      <span className="flex -space-x-1 shrink-0">
                        {t.assignees.slice(0, 2).map((u) => (
                          <span
                            key={u._id}
                            title={u.name}
                            className="w-4 h-4 rounded-full text-[8px] font-bold flex items-center justify-center text-white border border-[var(--bg-surface)]"
                            style={{ backgroundColor: u.avatarColor || '#D99B26' }}
                          >
                            {u.name?.charAt(0)}
                          </span>
                        ))}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
