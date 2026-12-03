// Vercel Edge Function: a thin, server-to-server proxy in front of the
// Anthropic Messages API. This is the piece that makes a "master" server
// API key possible without ever exposing it to the browser — the client
// (src/lib/aiClient.js) POSTs the exact same request body it would have
// sent straight to Anthropic, this function reads the real key from
// process.env on the server, forwards the request, and streams the
// response straight back. No request/response bodies are inspected beyond
// what's needed to proxy them; all prompt construction stays client-side.

export const config = { runtime: 'edge' };

const ANTHROPIC_MESSAGES_URL = 'https://api.anthropic.com/v1/messages';
const ANTHROPIC_VERSION = '2023-06-01';

// Origins allowed to call this endpoint. In production this should be a
// same-origin call from the deployed app itself (Origin may even be null
// for same-origin fetches in some browsers), but we validate explicitly
// anyway as a defense-in-depth measure: localhost during local dev, any
// *.vercel.app preview/production deployment, and an optional custom
// domain via ALLOWED_ORIGIN.
const LOCALHOST_ORIGIN_RE = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

function isAllowedOrigin(origin: string | null): boolean {
  if (!origin) return false;
  if (LOCALHOST_ORIGIN_RE.test(origin)) return true;

  let hostname: string;
  try {
    hostname = new URL(origin).hostname;
  } catch {
    return false;
  }

  if (hostname.endsWith('.vercel.app')) return true;

  const customDomain = process.env.ALLOWED_ORIGIN;
  if (customDomain && (hostname === customDomain || hostname === `www.${customDomain}`)) return true;

  return false;
}

function jsonResponse(body: unknown, status: number, extraHeaders: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...extraHeaders },
  });
}

function corsHeaders(origin: string | null): Record<string, string> {
  return origin
    ? {
        'access-control-allow-origin': origin,
        'access-control-allow-methods': 'POST, OPTIONS',
        'access-control-allow-headers': 'Content-Type',
        vary: 'Origin',
      }
    : {};
}

function isHealthCheck(payload: string): boolean {
  try {
    return JSON.parse(payload)?.health === true;
  } catch {
    return false;
  }
}

export default async function handler(req: Request): Promise<Response> {
  const origin = req.headers.get('origin');

  // Preflight for the cross-origin case (e.g. a Vercel preview deployment
  // calling a different preview's proxy during local iteration). A true
  // same-origin call from the deployed app never triggers this.
  if (req.method === 'OPTIONS') {
    if (!isAllowedOrigin(origin)) return jsonResponse({ error: 'Origin not allowed.' }, 403);
    return new Response(null, { status: 204, headers: corsHeaders(origin) });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed — use POST.' }, 405, corsHeaders(origin));
  }

  if (!isAllowedOrigin(origin)) {
    return jsonResponse({ error: 'Origin not allowed.' }, 403);
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;

  let payload: string;
  try {
    payload = await req.text();
    if (!payload) throw new Error('empty body');
  } catch {
    return jsonResponse({ error: 'Request body must be JSON matching the Anthropic Messages API.' }, 400, corsHeaders(origin));
  }

  // Health check for the app's AI status indicator: { "health": true }
  // answers whether a server key is configured — never the key itself,
  // and without calling Anthropic (so it costs nothing).
  if (isHealthCheck(payload)) {
    return jsonResponse({ ok: true, configured: Boolean(apiKey) }, 200, corsHeaders(origin));
  }

  if (!apiKey) {
    return jsonResponse(
      { error: 'Server is missing ANTHROPIC_API_KEY — set it in the Vercel project environment variables.' },
      500,
      corsHeaders(origin)
    );
  }

  let upstream: Response;
  try {
    upstream = await fetch(ANTHROPIC_MESSAGES_URL, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': ANTHROPIC_VERSION,
      },
      body: payload,
    });
  } catch {
    return jsonResponse({ error: 'Could not reach the Anthropic API.' }, 502, corsHeaders(origin));
  }

  const upstreamBody = await upstream.text();
  return new Response(upstreamBody, {
    status: upstream.status,
    headers: {
      'content-type': upstream.headers.get('content-type') || 'application/json',
      ...corsHeaders(origin),
    },
  });
}
