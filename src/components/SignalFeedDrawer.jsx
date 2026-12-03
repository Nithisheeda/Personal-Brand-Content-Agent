import { useEffect, useMemo, useState } from 'react';
import {
  FEED_SOURCE_OPTIONS,
  buildKeywords,
  fetchSignalFeed,
  loadAngles,
  loadCachedFeed,
  loadSelectedSources,
  rankItems,
  saveAngles,
  saveSelectedSources,
} from '../lib/signalFeed.js';
import { addInboxEntry, deleteInboxEntry, startOfWeek } from '../lib/inbox.js';
import { generateFeedAngles } from '../lib/generateDrafts.js';

const MAX_VISIBLE = 40;
const ANGLE_BATCH = 12;

function timeAgo(ts) {
  if (!ts) return '';
  const mins = Math.round((Date.now() - ts) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(ts).toLocaleDateString();
}

function Spinner({ className = 'h-3 w-3' }) {
  return (
    <svg className={`${className} animate-spin`} viewBox="0 0 24 24" fill="none">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
    </svg>
  );
}

const chipClass = (active) =>
  `rounded-full border px-2.5 py-1 text-[11px] font-medium transition active:scale-95 ${
    active
      ? 'border-indigo-400/50 bg-indigo-500/15 text-indigo-300'
      : 'border-white/10 bg-white/[0.02] text-neutral-500 hover:border-white/20 hover:text-neutral-300'
  }`;

// Signal Feed + Weekly Inbox. The feed is for reading and reacting; the
// inbox holds your reactions until your weekly drafting session. Nothing
// goes from the feed to a draft without passing through your own take
// first — that's the part that makes the post yours.
export default function SignalFeedDrawer({ open, onClose, persona, inbox, onInboxChange, onDraft, onToast }) {
  const [tab, setTab] = useState('feed');
  const [selectedSources, setSelectedSources] = useState(() => loadSelectedSources());
  const [showSources, setShowSources] = useState(false);
  const [feed, setFeed] = useState(() => loadCachedFeed());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [relevantOnly, setRelevantOnly] = useState(true);
  const [angles, setAngles] = useState(() => loadAngles());
  const [anglesLoading, setAnglesLoading] = useState(false);
  const [contemplateId, setContemplateId] = useState(null);
  const [take, setTake] = useState('');
  const [quickTake, setQuickTake] = useState('');

  const keywords = useMemo(() => buildKeywords(persona), [persona]);
  const visibleItems = useMemo(
    () => (feed?.items ? rankItems(feed.items, keywords, { relevantOnly }).slice(0, MAX_VISIBLE) : []),
    [feed, keywords, relevantOnly]
  );

  const load = async (force) => {
    setLoading(true);
    setError('');
    try {
      setFeed(await fetchSignalFeed(selectedSources, { force }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load the feed.');
    } finally {
      setLoading(false);
    }
  };

  // Opening the feed (or changing sources) loads it — fetchSignalFeed
  // serves the localStorage copy if it's under 30 minutes old and was
  // fetched for the same sources, so reopening doesn't hit the network.
  useEffect(() => {
    if (open && tab === 'feed') load(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, tab, selectedSources]);

  const toggleSource = (id) => {
    const next = selectedSources.includes(id) ? selectedSources.filter((s) => s !== id) : [...selectedSources, id];
    if (!next.length) return; // keep at least one source
    setSelectedSources(next);
    saveSelectedSources(next);
  };

  const handleAddAngles = async () => {
    const pending = visibleItems.filter((i) => !angles[i.id]).slice(0, ANGLE_BATCH);
    if (!pending.length) {
      onToast?.('Every visible item already has an angle');
      return;
    }
    setAnglesLoading(true);
    try {
      const { notes, error: angleError } = await generateFeedAngles(
        pending.map(({ id, title, source, summary }) => ({ id, title, source, summary })),
        persona
      );
      if (angleError || !Object.keys(notes).length) {
        onToast?.('AI unavailable — no angles added. Your own take works just as well.');
        return;
      }
      setAngles(saveAngles(notes));
      onToast?.(`Added ${Object.keys(notes).length} small-business angles`);
    } finally {
      setAnglesLoading(false);
    }
  };

  const openContemplate = (id) => {
    setContemplateId(contemplateId === id ? null : id);
    setTake('');
  };

  const captureFromItem = (item, { draftNow }) => {
    const entry = addInboxEntry({ take, item: { ...item, note: angles[item.id] } });
    setContemplateId(null);
    setTake('');
    onInboxChange();
    if (draftNow) onDraft(entry);
    else onToast?.('Saved to your Inbox');
  };

  const handleQuickCapture = () => {
    if (!quickTake.trim()) return;
    addInboxEntry({ take: quickTake });
    setQuickTake('');
    onInboxChange();
    onToast?.('Captured');
  };

  const handleDelete = (id) => {
    deleteInboxEntry(id);
    onInboxChange();
  };

  const weekStart = startOfWeek();
  const thisWeek = inbox.filter((e) => e.createdAt >= weekStart);
  const earlier = inbox.filter((e) => e.createdAt < weekStart);
  const newCount = inbox.filter((e) => e.status === 'new').length;
  const failedSources = feed?.sources?.filter((s) => !s.ok) || [];

  const renderInboxEntry = (entry) => (
    <li
      key={entry.id}
      className={`rounded-xl border border-white/10 bg-white/[0.02] p-3 ${entry.status === 'used' ? 'opacity-60' : ''}`}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="min-w-0 flex-1 whitespace-pre-wrap text-xs leading-relaxed text-neutral-200">{entry.take}</p>
        <span
          className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-medium ${
            entry.status === 'used'
              ? 'border-neutral-500/30 bg-neutral-500/10 text-neutral-400'
              : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
          }`}
        >
          {entry.status === 'used' ? 'Drafted' : 'New'}
        </span>
      </div>
      {entry.item && (
        <a
          href={entry.item.link}
          target="_blank"
          rel="noreferrer"
          className="mt-1.5 block truncate text-[11px] text-indigo-300/80 hover:underline"
        >
          ↳ {entry.item.title}
        </a>
      )}
      <div className="mt-2 flex items-center gap-2">
        <span className="text-[10px] text-neutral-600">{timeAgo(entry.createdAt)}</span>
        <button
          type="button"
          onClick={() => onDraft(entry)}
          className="ml-auto rounded-lg border border-white/10 px-2.5 py-1.5 text-[11px] font-medium text-neutral-300 transition hover:border-white/20 hover:text-white active:scale-95"
        >
          Draft
        </button>
        <button
          type="button"
          onClick={() => handleDelete(entry.id)}
          aria-label="Delete inbox entry"
          className="rounded-lg border border-red-500/20 px-2.5 py-1.5 text-[11px] font-medium text-red-400/80 transition hover:border-red-500/40 hover:text-red-300 active:scale-95"
        >
          Delete
        </button>
      </div>
    </li>
  );

  return (
    <>
      <div
        className={`fixed inset-0 z-40 bg-black/60 backdrop-blur-sm transition-opacity ${open ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
        onClick={onClose}
        aria-hidden={!open}
      />
      <aside
        className={`fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col border-l border-white/10 bg-neutral-900 shadow-2xl shadow-black/40 transition-transform duration-200 ${
          open ? 'translate-x-0' : 'translate-x-full'
        }`}
        aria-hidden={!open}
        aria-label="Signal Feed"
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-white/5 px-4 py-3">
          <div className="flex items-center gap-1.5" role="tablist">
            <button type="button" role="tab" aria-selected={tab === 'feed'} onClick={() => setTab('feed')} className={chipClass(tab === 'feed')}>
              Signal Feed
            </button>
            <button type="button" role="tab" aria-selected={tab === 'inbox'} onClick={() => setTab('inbox')} className={chipClass(tab === 'inbox')}>
              Inbox{newCount ? ` (${newCount})` : ''}
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close signal feed"
            className="-m-1.5 rounded-lg p-1.5 text-neutral-500 transition hover:text-white"
          >
            <svg className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
              <path d="M6.28 5.22a.75.75 0 00-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 101.06 1.06L10 11.06l3.72 3.72a.75.75 0 101.06-1.06L11.06 10l3.72-3.72a.75.75 0 00-1.06-1.06L10 8.94 6.28 5.22z" />
            </svg>
          </button>
        </div>

        {tab === 'feed' ? (
          <>
            <div className="shrink-0 space-y-2.5 border-b border-white/5 px-4 py-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <button type="button" onClick={() => setRelevantOnly(true)} className={chipClass(relevantOnly)}>
                  For my niche
                </button>
                <button type="button" onClick={() => setRelevantOnly(false)} className={chipClass(!relevantOnly)}>
                  Everything
                </button>
                <button type="button" onClick={() => setShowSources((s) => !s)} className={chipClass(showSources)}>
                  Sources ({selectedSources.length})
                </button>
                <button
                  type="button"
                  onClick={() => load(true)}
                  disabled={loading}
                  className="ml-auto inline-flex items-center gap-1 rounded-lg border border-white/10 px-2.5 py-1 text-[11px] font-medium text-neutral-300 transition hover:border-white/20 hover:text-white disabled:opacity-40"
                >
                  {loading && <Spinner />}
                  Refresh
                </button>
              </div>

              {showSources && (
                <div className="flex flex-wrap gap-1.5">
                  {FEED_SOURCE_OPTIONS.map((s) => (
                    <button key={s.id} type="button" onClick={() => toggleSource(s.id)} className={chipClass(selectedSources.includes(s.id))}>
                      {s.name}
                    </button>
                  ))}
                </div>
              )}

              <div className="flex items-center justify-between gap-2">
                <p className="truncate text-[10px] text-neutral-600" title={failedSources.map((s) => `${s.name}: ${s.error}`).join('\n')}>
                  {feed
                    ? `Updated ${timeAgo(feed.fetchedAt)} · ${feed.sources.length - failedSources.length}/${feed.sources.length} sources${
                        failedSources.length ? ` · ${failedSources.length} unavailable` : ''
                      }`
                    : 'Not loaded yet'}
                </p>
                <button
                  type="button"
                  onClick={handleAddAngles}
                  disabled={anglesLoading || !visibleItems.length}
                  title="One plain sentence per item: what does this mean for a small business owner?"
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-indigo-400/30 bg-indigo-500/10 px-2.5 py-1 text-[11px] font-medium text-indigo-300 transition hover:border-indigo-400/50 disabled:opacity-40"
                >
                  {anglesLoading && <Spinner />}
                  Add SMB angles
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-3">
              {error ? (
                <p className="mt-8 text-center text-xs text-red-400/90">{error}</p>
              ) : loading && !feed ? (
                <div className="mt-8 flex items-center justify-center gap-2 text-xs text-neutral-500">
                  <Spinner className="h-4 w-4" /> Loading your feed…
                </div>
              ) : !visibleItems.length ? (
                <p className="mt-8 text-center text-xs text-neutral-600">
                  {feed?.items?.length
                    ? 'Nothing small-business-specific in today\'s news. Try "Everything" and use "Add SMB angles" to spot what still matters.'
                    : feed
                      ? "Couldn't load any sources right now. Try Refresh in a minute."
                      : 'Open the feed to load it.'}
                </p>
              ) : (
                <ul className="space-y-2">
                  {visibleItems.map((item) => (
                    <li key={item.id} className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
                      <p className="text-[10px] text-neutral-500">
                        {item.source}
                        {item.published ? ` · ${timeAgo(item.published)}` : ''}
                      </p>
                      <a
                        href={item.link}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-0.5 block text-sm font-medium leading-snug text-neutral-100 hover:underline"
                      >
                        {item.title}
                      </a>
                      {item.summary && <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-neutral-500">{item.summary}</p>}
                      {angles[item.id] && (
                        <p className="mt-1.5 rounded-lg bg-indigo-500/[0.07] px-2.5 py-1.5 text-xs leading-relaxed text-indigo-200/90">
                          <span className="font-semibold">So what:</span> {angles[item.id]}
                        </p>
                      )}

                      {contemplateId === item.id ? (
                        <div className="mt-2 space-y-2">
                          <textarea
                            value={take}
                            onChange={(e) => setTake(e.target.value)}
                            rows={3}
                            autoFocus
                            placeholder="Your take — what do you actually think? Have you seen this in a real business? Do you agree?"
                            className="w-full resize-none rounded-lg border border-white/10 bg-neutral-950/70 p-2.5 text-base leading-relaxed text-neutral-200 outline-none transition placeholder:text-neutral-600 focus:border-indigo-500/60 focus:ring-2 focus:ring-indigo-500/20 lg:text-xs"
                          />
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setContemplateId(null)}
                              className="text-[11px] text-neutral-500 transition hover:text-neutral-300"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => captureFromItem(item, { draftNow: false })}
                              disabled={!take.trim()}
                              className="ml-auto rounded-lg border border-white/10 px-2.5 py-1.5 text-[11px] font-medium text-neutral-300 transition hover:border-white/20 hover:text-white disabled:opacity-40"
                            >
                              Save to Inbox
                            </button>
                            <button
                              type="button"
                              onClick={() => captureFromItem(item, { draftNow: true })}
                              disabled={!take.trim()}
                              className="rounded-lg bg-indigo-500 px-2.5 py-1.5 text-[11px] font-semibold text-white transition hover:bg-indigo-400 disabled:opacity-40"
                            >
                              Draft now
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => openContemplate(item.id)}
                          className="mt-2 rounded-lg border border-white/10 px-2.5 py-1.5 text-[11px] font-medium text-neutral-300 transition hover:border-white/20 hover:text-white active:scale-95"
                        >
                          Contemplate
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </>
        ) : (
          <>
            <div className="shrink-0 space-y-2 border-b border-white/5 px-4 py-3">
              <textarea
                value={quickTake}
                onChange={(e) => setQuickTake(e.target.value)}
                rows={2}
                placeholder="Capture a thought — something that happened today, a tool that surprised you, a take you disagree with…"
                className="w-full resize-none rounded-lg border border-white/10 bg-neutral-950/70 p-2.5 text-base leading-relaxed text-neutral-200 outline-none transition placeholder:text-neutral-600 focus:border-indigo-500/60 focus:ring-2 focus:ring-indigo-500/20 lg:text-xs"
              />
              <div className="flex items-center justify-between gap-2">
                <p className="text-[10px] text-neutral-600">Capture during the week, draft once a week.</p>
                <button
                  type="button"
                  onClick={handleQuickCapture}
                  disabled={!quickTake.trim()}
                  className="rounded-lg bg-indigo-500 px-3 py-1.5 text-[11px] font-semibold text-white transition hover:bg-indigo-400 disabled:opacity-40"
                >
                  Capture
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-3">
              {!inbox.length ? (
                <p className="mt-8 text-center text-xs text-neutral-600">
                  Nothing captured yet. Contemplate something in the Signal Feed, or jot a thought above.
                </p>
              ) : (
                <div className="space-y-4">
                  {thisWeek.length > 0 && (
                    <section>
                      <p className="mb-2 text-[10px] font-medium uppercase tracking-wider text-neutral-500">This week</p>
                      <ul className="space-y-2">{thisWeek.map(renderInboxEntry)}</ul>
                    </section>
                  )}
                  {earlier.length > 0 && (
                    <section>
                      <p className="mb-2 text-[10px] font-medium uppercase tracking-wider text-neutral-500">Earlier</p>
                      <ul className="space-y-2">{earlier.map(renderInboxEntry)}</ul>
                    </section>
                  )}
                </div>
              )}
            </div>
          </>
        )}
      </aside>
    </>
  );
}
