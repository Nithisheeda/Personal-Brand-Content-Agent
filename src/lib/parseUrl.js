// Best-effort client-side link scraper. Tries a direct `fetch` against the
// pasted URL first, and — since most sites don't send CORS headers
// permitting cross-origin reads from a browser (this bites mobile browsers
// especially hard, as they have no dev-tools workaround) — falls back to a
// public CORS proxy before giving up. Extracts a title, meta description,
// and a handful of body paragraphs to use as grounding context.
//
// Caveat: even with the proxy fallback this can still fail (proxy rate
// limits, sites that block known proxy IPs, JS-rendered content). That's
// expected — callers must treat failure as a normal outcome, not an error
// state, and fall back to using the raw URL as context only. There is no
// app-owned backend, by design, so a public proxy is the ceiling of what's
// possible from the browser alone.

const MIN_PARAGRAPH_LENGTH = 40;
const MAX_PARAGRAPHS = 8;
const MAX_EXCERPT_CHARS = 4000;
const FETCH_TIMEOUT_MS = 8000;

const CORS_PROXY_URL = 'https://api.allorigins.win/raw?url=';

function extractFromHtml(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');

  const title = doc.querySelector('title')?.textContent?.trim() || '';
  const summary =
    doc.querySelector('meta[name="description"]')?.getAttribute('content')?.trim() ||
    doc.querySelector('meta[property="og:description"]')?.getAttribute('content')?.trim() ||
    '';

  const paragraphs = Array.from(doc.querySelectorAll('p'))
    .map((p) => p.textContent.trim())
    .filter((text) => text.length >= MIN_PARAGRAPH_LENGTH)
    .slice(0, MAX_PARAGRAPHS);

  const excerpt = paragraphs.join('\n\n').slice(0, MAX_EXCERPT_CHARS);

  return { title, summary, excerpt };
}

// Fetches a URL with a timeout, optionally through the CORS proxy. Returns
// `{ ok: true, html }` or `{ ok: false, error }` — never throws.
async function fetchHtml(url, { viaProxy = false } = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  const target = viaProxy ? `${CORS_PROXY_URL}${encodeURIComponent(url)}` : url;

  try {
    const res = await fetch(target, { signal: controller.signal });
    clearTimeout(timeout);

    if (!res.ok) {
      return { ok: false, error: `Site responded with HTTP ${res.status}.` };
    }

    // The proxy doesn't reliably forward the original content-type, so only
    // gate on it for the direct request.
    if (!viaProxy) {
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('text/html')) {
        return { ok: false, error: 'URL did not return an HTML page.' };
      }
    }

    return { ok: true, html: await res.text() };
  } catch (err) {
    clearTimeout(timeout);
    const message = err?.name === 'AbortError' ? 'Request timed out.' : 'Blocked or unreachable.';
    return { ok: false, error: message };
  }
}

export async function parseUrl(url) {
  let fetchResult = await fetchHtml(url, { viaProxy: false });

  if (!fetchResult.ok) {
    const directError = fetchResult.error;
    fetchResult = await fetchHtml(url, { viaProxy: true });
    if (!fetchResult.ok) {
      return { ok: false, error: `${directError} Proxy fallback also failed: ${fetchResult.error}` };
    }
  }

  const { title, summary, excerpt } = extractFromHtml(fetchResult.html);

  if (!title && !summary && !excerpt) {
    return { ok: false, error: 'No readable article content found on the page.' };
  }

  return { ok: true, title, summary, excerpt };
}
