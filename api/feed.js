// Vercel Edge Function: POST /api/feed → { fetchedAt, items, sources }.
// Fetches the Signal Feed's allowlisted news sources server-side (see
// _lib/feedCore.js). Same POST-only + Origin allowlist rules as
// api/claude.ts — POST because browsers reliably send an Origin header on
// it (they don't on a same-origin GET), which keeps the origin check
// meaningful.

import { fetchFeeds } from './_lib/feedCore.js';

export const config = { runtime: 'edge' };

const LOCALHOST_ORIGIN_RE = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

function isAllowedOrigin(origin) {
  if (!origin) return false;
  if (LOCALHOST_ORIGIN_RE.test(origin)) return true;
  let hostname;
  try {
    hostname = new URL(origin).hostname;
  } catch {
    return false;
  }
  if (hostname.endsWith('.vercel.app')) return true;
  const customDomain = process.env.ALLOWED_ORIGIN;
  return Boolean(customDomain && (hostname === customDomain || hostname === `www.${customDomain}`));
}

function corsHeaders(origin) {
  return origin
    ? {
        'access-control-allow-origin': origin,
        'access-control-allow-methods': 'POST, OPTIONS',
        'access-control-allow-headers': 'Content-Type',
        vary: 'Origin',
      }
    : {};
}

function json(body, status, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  });
}

export default async function handler(req) {
  const origin = req.headers.get('origin');

  if (req.method === 'OPTIONS') {
    if (!isAllowedOrigin(origin)) return json({ error: 'Origin not allowed.' }, 403);
    return new Response(null, { status: 204, headers: corsHeaders(origin) });
  }
  if (req.method !== 'POST') return json({ error: 'Method not allowed — use POST.' }, 405, corsHeaders(origin));
  if (!isAllowedOrigin(origin)) return json({ error: 'Origin not allowed.' }, 403);

  let sourceIds;
  try {
    const body = await req.json();
    sourceIds = Array.isArray(body?.sources) ? body.sources.filter((s) => typeof s === 'string') : undefined;
  } catch {
    sourceIds = undefined; // empty/invalid body → all sources
  }

  const result = await fetchFeeds(sourceIds);
  return json(result, 200, corsHeaders(origin));
}
