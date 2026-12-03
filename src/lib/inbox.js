// Weekly Inbox: ideas captured during the week (from the Signal Feed's
// "Contemplate" flow, or a quick thought), waiting to be turned into drafts
// in one weekly session. localStorage-backed, same read/write pattern as
// history.js — the caller re-reads after every mutation.

const STORAGE_KEY = 'engine1.inbox';
const MAX_ENTRIES = 200;

function readAll() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeAll(entries) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // Quota exceeded or private browsing — the capture won't persist.
  }
}

// Newest first.
export function loadInbox() {
  return readAll().sort((a, b) => b.createdAt - a.createdAt);
}

// `take` is the user's own reaction — required; it's the human part of
// every draft that comes out of the inbox. `item` is the optional feed
// item it was a reaction to.
export function addInboxEntry({ take, item }) {
  const entry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt: Date.now(),
    take: take.trim(),
    item: item
      ? { title: item.title, link: item.link, source: item.source, note: item.note || '' }
      : null,
    status: 'new',
  };
  writeAll([entry, ...readAll()].slice(0, MAX_ENTRIES));
  return entry;
}

export function updateInboxEntry(id, patch) {
  writeAll(readAll().map((e) => (e.id === id ? { ...e, ...patch } : e)));
}

export function deleteInboxEntry(id) {
  writeAll(readAll().filter((e) => e.id !== id));
}

// Text dropped into the Drop Zone when an inbox entry is drafted. The
// user's take leads — that's the insight the drafts should build on; the
// news item is context. The link sits on its own line so the input parser
// classifies it as a link and enriches it like any pasted URL.
export function buildDraftInput(entry) {
  if (!entry.item) return entry.take;
  const context = [`Context: ${entry.item.title} (${entry.item.source})`];
  if (entry.item.note) context.push(`Why it matters for small businesses: ${entry.item.note}`);
  return `My take: ${entry.take}\n\n${context.join('\n')}\n${entry.item.link}`;
}

export function startOfWeek(ts = Date.now()) {
  const d = new Date(ts);
  const day = (d.getDay() + 6) % 7; // Monday = 0
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - day);
  return d.getTime();
}
