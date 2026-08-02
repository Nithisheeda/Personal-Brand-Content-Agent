import { useMemo, useState } from 'react';
import { exportHistory } from '../lib/exportHistory.js';

function formatRelativeTime(ts) {
  const diffMs = Date.now() - ts;
  const mins = Math.round(diffMs / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(ts).toLocaleDateString();
}

// Slide-over from the right (full-width sheet on mobile, fixed-width panel
// on desktop). Kept mounted at all times so the translate-x transition can
// run — visibility is `open`, not conditional rendering.
export default function HistoryDrawer({ open, onClose, entries, onView, onCopyEntry, onDelete, onToast }) {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter((e) => e.topicPreview.toLowerCase().includes(q));
  }, [entries, query]);

  const handleExport = (format) => {
    const exported = exportHistory(filtered, format);
    if (exported) {
      onToast?.(`Exported ${filtered.length} ${filtered.length === 1 ? 'entry' : 'entries'} as .${format}`);
    } else {
      onToast?.('Nothing to export');
    }
  };

  return (
    <>
      <div
        className={`fixed inset-0 z-40 bg-black/60 backdrop-blur-sm transition-opacity ${
          open ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
        onClick={onClose}
        aria-hidden={!open}
      />
      <aside
        className={`fixed inset-y-0 right-0 z-50 flex w-full max-w-sm flex-col border-l border-white/10 bg-neutral-900 shadow-2xl shadow-black/40 transition-transform duration-200 ${
          open ? 'translate-x-0' : 'translate-x-full'
        }`}
        aria-hidden={!open}
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-white/5 px-4 py-3">
          <h2 className="text-sm font-semibold text-white">History</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close history"
            className="-m-1.5 rounded-lg p-1.5 text-neutral-500 transition hover:text-white"
          >
            <svg className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
              <path d="M6.28 5.22a.75.75 0 00-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 101.06 1.06L10 11.06l3.72 3.72a.75.75 0 101.06-1.06L11.06 10l3.72-3.72a.75.75 0 00-1.06-1.06L10 8.94 6.28 5.22z" />
            </svg>
          </button>
        </div>

        <div className="shrink-0 space-y-2.5 border-b border-white/5 px-4 py-3">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search past topics…"
            className="w-full rounded-lg border border-white/10 bg-neutral-950/70 px-3 py-2.5 text-base text-neutral-100 outline-none transition placeholder:text-neutral-600 focus:border-indigo-500/60 focus:ring-2 focus:ring-indigo-500/20 lg:text-sm"
          />

          <div className="flex items-center gap-1.5">
            <span className="shrink-0 text-[10px] font-medium uppercase tracking-wider text-neutral-600">
              Export {filtered.length !== entries.length ? `(${filtered.length} shown)` : 'History'}
            </span>
            <div className="flex flex-1 items-center justify-end gap-1.5">
              {['md', 'txt', 'csv'].map((format) => (
                <button
                  key={format}
                  type="button"
                  onClick={() => handleExport(format)}
                  disabled={filtered.length === 0}
                  className="rounded-lg border border-white/10 bg-white/[0.02] px-2.5 py-1.5 text-[11px] font-medium text-neutral-400 transition hover:border-white/20 hover:text-neutral-200 active:scale-95 disabled:cursor-not-allowed disabled:opacity-30"
                >
                  .{format}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-3">
          {filtered.length === 0 ? (
            <p className="mt-8 text-center text-xs text-neutral-600">
              {entries.length === 0 ? 'No drafts generated yet.' : 'No matches for that search.'}
            </p>
          ) : (
            <ul className="space-y-2">
              {filtered.map((entry) => (
                <li key={entry.id} className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
                  <div className="flex items-start justify-between gap-2">
                    <p className="min-w-0 flex-1 truncate text-xs font-medium text-neutral-200">
                      {entry.topicPreview || '(empty input)'}
                    </p>
                    <span className="shrink-0 text-[10px] text-neutral-600">{formatRelativeTime(entry.timestamp)}</span>
                  </div>
                  <div className="mt-1 flex items-center gap-1.5">
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${
                        entry.source === 'ai'
                          ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                          : 'border-amber-500/30 bg-amber-500/10 text-amber-300'
                      }`}
                    >
                      {entry.source === 'ai' ? 'AI' : 'Mock'}
                    </span>
                    {entry.outputStyle && entry.outputStyle !== 'balanced' && (
                      <span className="rounded-full border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 text-[10px] font-medium text-indigo-300">
                        {entry.outputStyle}
                      </span>
                    )}
                  </div>
                  <div className="mt-2 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onView(entry)}
                      className="rounded-lg border border-white/10 px-2.5 py-1.5 text-[11px] font-medium text-neutral-300 transition hover:border-white/20 hover:text-white active:scale-95"
                    >
                      View
                    </button>
                    <button
                      type="button"
                      onClick={() => onCopyEntry(entry)}
                      className="rounded-lg border border-white/10 px-2.5 py-1.5 text-[11px] font-medium text-neutral-300 transition hover:border-white/20 hover:text-white active:scale-95"
                    >
                      Copy
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(entry.id)}
                      aria-label="Delete this history entry"
                      className="ml-auto rounded-lg border border-red-500/20 px-2.5 py-1.5 text-[11px] font-medium text-red-400/80 transition hover:border-red-500/40 hover:text-red-300 active:scale-95"
                    >
                      Delete
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </aside>
    </>
  );
}
