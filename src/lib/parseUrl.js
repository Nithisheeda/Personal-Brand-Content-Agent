// Best-effort client-side link scraper. Runs a plain `fetch` against the
// pasted URL and extracts a title, meta description, and a handful of body
// paragraphs to use as grounding context for draft generation.
//
// Caveat: most sites don't send CORS headers permitting cross-origin reads,
// so this will fail for a large share of real-world links (news sites,
// most blogs). That's expected — callers must treat failure as a normal
// outcome, not an error state, and fall back to using the raw URL as
// context only. There is no server-side proxy in this app, by design (no
// backend), so this is the ceiling of what's possible from the browser.

const MIN_PARAGRAPH_LENGTH = 40;
const MAX_PARAGRAPHS = 8;
const MAX_EXCERPT_CHARS = 4000;
const FETCH_TIMEOUT_MS = 8000;

export async function parseUrl(url) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timeout);

    if (!res.ok) {
      return { ok: false, error: `Site responded with HTTP ${res.status}.` };
    }

    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('text/html')) {
      return { ok: false, error: 'URL did not return an HTML page.' };
    }

    const html = await res.text();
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

    if (!title && !summary && !excerpt) {
      return { ok: false, error: 'No readable article content found on the page.' };
    }

    return { ok: true, title, summary, excerpt };
  } catch (err) {
    clearTimeout(timeout);
    const message =
      err?.name === 'AbortError'
        ? 'Request timed out.'
        : 'Blocked by the site (likely CORS) or unreachable.';
    return { ok: false, error: message };
  }
}
