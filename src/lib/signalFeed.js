// Client side of the Signal Feed: fetches /api/feed (cached in
// localStorage so reopening the drawer doesn't refetch every time), ranks
// items by relevance to the active persona + the SMB/local-AI niche, and
// caches AI-written "so what for a small business?" notes per item.

import { FEED_SOURCES } from '../../api/_lib/feedCore.js';

export const FEED_SOURCE_OPTIONS = FEED_SOURCES.map(({ id, name }) => ({ id, name }));

const CACHE_KEY = 'engine1.feedCache';
const ANGLES_KEY = 'engine1.feedAngles';
const SOURCES_KEY = 'engine1.feedSources';
const CACHE_TTL_MS = 30 * 60 * 1000;
const MAX_CACHED_ANGLES = 300;

function readJson(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Quota/private mode — the feed still works, it just won't be cached.
  }
}

export function loadSelectedSources() {
  const stored = readJson(SOURCES_KEY, null);
  const valid = Array.isArray(stored) ? stored.filter((id) => FEED_SOURCES.some((s) => s.id === id)) : [];
  return valid.length ? valid : FEED_SOURCES.map((s) => s.id);
}

export function saveSelectedSources(ids) {
  writeJson(SOURCES_KEY, ids);
}

export function loadCachedFeed() {
  return readJson(CACHE_KEY, null);
}

// `force` skips the 30-minute cache. A cache made with a different source
// selection is treated as stale.
export async function fetchSignalFeed(sourceIds, { force = false } = {}) {
  const cached = loadCachedFeed();
  const sameSources = cached && JSON.stringify(cached.requested) === JSON.stringify(sourceIds);
  if (!force && sameSources && Date.now() - cached.fetchedAt < CACHE_TTL_MS) return cached;

  let response;
  try {
    response = await fetch('/api/feed', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sources: sourceIds }),
    });
  } catch {
    throw new Error('Could not reach the feed service — check your connection.');
  }
  if (!response.ok) {
    throw new Error(
      response.status === 404
        ? 'Feed service not found — run `npm run dev` or the deployed app.'
        : `Feed service responded with ${response.status}.`
    );
  }

  const data = await response.json();
  const result = { ...data, requested: sourceIds };
  writeJson(CACHE_KEY, result);
  return result;
}

// Default niche vocabulary for the first persona (local AI tools for small
// and medium businesses). Persona interests are added on top, so the feed
// follows the persona if it changes.
export const NICHE_KEYWORDS = [
  'small business', 'smb', 'smbs', 'local', 'on-device', 'self-host', 'self-hosted', 'open source', 'open-source',
  'open-weight', 'ollama', 'llama', 'automation', 'automate', 'agent', 'agents', 'workflow', 'invoice', 'invoicing',
  'crm', 'customer', 'support', 'bookkeeping', 'accounting', 'receipt', 'ocr', 'no-code', 'low-code', 'privacy',
  'pricing', 'cost', 'cheaper', 'chatbot', 'voice', 'scheduling', 'booking', 'email', 'spreadsheet', 'excel',
  'retail', 'restaurant', 'clinic', 'freelancer', 'owner', 'owners', 'productivity',
];

const STOPWORDS = new Set(['and', 'the', 'with', 'for', 'from', 'that', 'this', 'into', 'about', 'tools', 'tool']);

export function buildKeywords(persona) {
  const fromPersona = (persona?.interests || [])
    .flatMap((tag) => tag.toLowerCase().split(/[^a-z0-9-]+/))
    .filter((w) => w.length >= 4 && !STOPWORDS.has(w));
  return [...new Set([...NICHE_KEYWORDS, ...fromPersona])];
}

// A niche item needs at least this many *distinct* keyword matches. One
// generic word ("chatbot", "agent") turned out to be enough to pull in
// celebrity consumer apps — two independent signals is a much better bar.
export const MIN_NICHE_MATCHES = 2;

// Title matches count double — a keyword in the headline is a much
// stronger signal than one buried in a summary. Returns the weighted
// score (for ranking) and the number of distinct keywords matched (for
// the niche filter).
export function scoreItem(item, keywords) {
  const title = ` ${item.title.toLowerCase()} `;
  const summary = ` ${(item.summary || '').toLowerCase()} `;
  let score = 0;
  let hits = 0;
  for (const kw of keywords) {
    const re = new RegExp(`[^a-z0-9]${kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[^a-z0-9]`);
    if (re.test(title)) {
      score += 2;
      hits += 1;
    } else if (re.test(summary)) {
      score += 1;
      hits += 1;
    }
  }
  return { score, hits };
}

export function rankItems(items, keywords, { relevantOnly }) {
  const scored = items.map((item) => ({ ...item, ...scoreItem(item, keywords) }));
  const filtered = relevantOnly ? scored.filter((i) => i.hits >= MIN_NICHE_MATCHES) : scored;
  return filtered.sort((a, b) => b.score - a.score || b.published - a.published);
}

export function loadAngles() {
  return readJson(ANGLES_KEY, {});
}

export function saveAngles(newAngles) {
  const merged = { ...loadAngles(), ...newAngles };
  const keys = Object.keys(merged);
  // Keep the cache bounded — oldest-inserted keys go first.
  const trimmed = keys.length > MAX_CACHED_ANGLES ? Object.fromEntries(keys.slice(-MAX_CACHED_ANGLES).map((k) => [k, merged[k]])) : merged;
  writeJson(ANGLES_KEY, trimmed);
  return trimmed;
}
