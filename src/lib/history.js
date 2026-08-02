// LocalStorage-backed generation history: every completed run is auto-
// saved with a timestamp and a short topic preview, capped at MAX_ENTRIES
// so it can't grow unbounded. Read/write is synchronous and cheap — the
// caller (App.jsx) re-reads after every mutation to keep its state in sync
// rather than this module maintaining its own subscriber list.

const STORAGE_KEY = 'engine1.history';
const MAX_ENTRIES = 50;
const PREVIEW_LENGTH = 90;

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
    // Quota exceeded or private browsing — history just won't persist
    // beyond this run, which is a reasonable degrade rather than a crash.
  }
}

// Newest first.
export function loadHistory() {
  return readAll().sort((a, b) => b.timestamp - a.timestamp);
}

export function saveHistoryEntry({ input, persona, outputStyle, drafts, source }) {
  const entries = readAll();
  const entry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    timestamp: Date.now(),
    topicPreview: (input || '').replace(/\s+/g, ' ').trim().slice(0, PREVIEW_LENGTH),
    input,
    persona,
    outputStyle,
    drafts,
    source,
  };
  writeAll([entry, ...entries].slice(0, MAX_ENTRIES));
  return entry;
}

export function deleteHistoryEntry(id) {
  writeAll(readAll().filter((e) => e.id !== id));
}

export function clearHistory() {
  writeAll([]);
}
