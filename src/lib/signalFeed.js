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

// Niche vocabulary for the first persona (local AI tools for small and
// medium businesses), as *concept groups*: each inner array is one concept
// and its spelling variants, so "agent" + "agents" counts once, not twice.
//
// STRONG concepts are specific to the niche — small businesses, their
// back-office work, their industries, and running AI locally. WEAK ones
// are generic AI-news words ("agents", "cost", "open source") that show up
// in almost every headline; on real feeds two of those were enough to make
// general AI news look niche. An item only counts as niche with at least
// one STRONG concept (see isNiche).
export const STRONG_CONCEPTS = [
  ['small business', 'small businesses', 'smb', 'smbs', 'small and medium', 'small- and medium', 'mid-size business', 'mid-sized business', 'mid-sized businesses', 'local business', 'local businesses'],
  ['business owner', 'business owners', 'shop owner', 'shop owners', 'solopreneur', 'solopreneurs', 'main street'],
  ['bookkeeping', 'accounting', 'invoice', 'invoices', 'invoicing', 'receipt', 'receipts', 'payroll', 'quickbooks', 'xero'],
  ['crm', 'hubspot', 'lead follow-up', 'sales leads'],
  ['scheduling', 'booking', 'bookings', 'appointment', 'appointments', 'reservations'],
  ['no-code', 'low-code', 'zapier', 'n8n', 'make.com'],
  ['self-host', 'self-hosted', 'self-hosting', 'on-device', 'on-prem', 'on-premise', 'on-premises', 'run locally', 'runs locally', 'local model', 'local models', 'local llm', 'local llms', 'local ai', 'ollama', 'llama.cpp', 'lm studio'],
  ['open-weight', 'open weights', 'open-weights', 'open-weight model', 'small model', 'small models'],
  ['retail', 'restaurant', 'restaurants', 'clinic', 'clinics', 'dental', 'dentist', 'salon', 'salons', 'contractor', 'contractors', 'plumber', 'plumbers', 'freelancer', 'freelancers', 'agency', 'agencies', 'e-commerce', 'ecommerce', 'shopify', 'etsy'],
  ['spreadsheet', 'spreadsheets', 'excel', 'google sheets'],
];

export const WEAK_CONCEPTS = [
  ['agent', 'agents', 'agentic'],
  ['automation', 'automate', 'automates', 'automated', 'workflow', 'workflows'],
  ['cost', 'costs', 'cheaper', 'pricing', 'price cut', 'per month'],
  ['customer support', 'customer service', 'support tickets', 'help desk'],
  ['email', 'emails'],
  ['privacy', 'private data'],
  ['open source', 'open-source'],
  ['productivity'],
  ['chatbot', 'chatbots'],
  ['ocr', 'document processing'],
];

const STOPWORDS = new Set(['and', 'the', 'with', 'for', 'from', 'that', 'this', 'into', 'about', 'tools', 'tool']);

// Persona interests are added as WEAK concepts: they help rank, but a
// persona word alone ("technology", "business") is too broad to make an
// item niche by itself.
export function buildKeywords(persona) {
  const fromPersona = [...new Set(
    (persona?.interests || [])
      .flatMap((tag) => tag.toLowerCase().split(/[^a-z0-9-]+/))
      .filter((w) => w.length >= 4 && !STOPWORDS.has(w))
  )].map((w) => [w]);
  return { strong: STRONG_CONCEPTS, weak: [...WEAK_CONCEPTS, ...fromPersona] };
}

function variantRegex(variant) {
  return new RegExp(`[^a-z0-9]${variant.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[^a-z0-9]`);
}

// 2 for a concept in the headline, 1 for one only in the summary, 0 if absent.
function conceptWeight(concept, title, summary) {
  if (concept.some((v) => variantRegex(v).test(title))) return 2;
  if (concept.some((v) => variantRegex(v).test(summary))) return 1;
  return 0;
}

// Returns a ranking score (strong concepts count 3x weak ones, headline
// matches 2x summary ones) and how many distinct strong/weak concepts hit.
export function scoreItem(item, { strong, weak }) {
  const title = ` ${item.title.toLowerCase()} `;
  const summary = ` ${(item.summary || '').toLowerCase()} `;
  let score = 0;
  let strongHits = 0;
  let weakHits = 0;
  for (const concept of strong) {
    const w = conceptWeight(concept, title, summary);
    if (w) {
      strongHits += 1;
      score += w * 3;
    }
  }
  for (const concept of weak) {
    const w = conceptWeight(concept, title, summary);
    if (w) {
      weakHits += 1;
      score += w;
    }
  }
  return { score, strongHits, weakHits };
}

// Niche = at least one niche-specific concept, backed by a second signal
// of any kind (or a second niche concept). A lone "Shopify earnings" or
// "agents + cost" headline doesn't qualify.
export function isNiche({ strongHits, weakHits }) {
  return strongHits >= 1 && strongHits + weakHits >= 2;
}

export function rankItems(items, keywords, { relevantOnly }) {
  const scored = items.map((item) => ({ ...item, ...scoreItem(item, keywords) }));
  const filtered = relevantOnly ? scored.filter(isNiche) : scored;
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
