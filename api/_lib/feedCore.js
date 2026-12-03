// Signal Feed core: a fixed allowlist of AI / small-business news sources,
// fetched and parsed server-side (RSS 2.0 and Atom) so the browser never
// hits CORS walls. Plain JS with no dependencies so it runs unchanged in
// the Vercel Edge Function (api/feed.js) and in the Vite dev-server
// middleware (vite.config.js), which lets `npm run dev` serve the feed
// locally too.
//
// Files under api/ whose names start with "_" are never deployed as their
// own endpoints by Vercel, so this module is importable without becoming
// a route.
//
// Sources are an allowlist on purpose: the client only ever sends source
// *ids*, never URLs, so /api/feed can't be abused as an open proxy.

export const FEED_SOURCES = [
  { id: 'hn-ai', name: 'Hacker News · AI', url: 'https://hnrss.org/newest?q=AI+OR+LLM&points=40' },
  { id: 'techcrunch-ai', name: 'TechCrunch AI', url: 'https://techcrunch.com/category/artificial-intelligence/feed/' },
  { id: 'verge-ai', name: 'The Verge AI', url: 'https://www.theverge.com/rss/ai-artificial-intelligence/index.xml' },
  { id: 'venturebeat-ai', name: 'VentureBeat AI', url: 'https://venturebeat.com/category/ai/feed/' },
  { id: 'simonw', name: 'Simon Willison', url: 'https://simonwillison.net/atom/everything/' },
  { id: 'huggingface', name: 'Hugging Face Blog', url: 'https://huggingface.co/blog/feed.xml' },
  { id: 'localllama', name: 'r/LocalLLaMA', url: 'https://www.reddit.com/r/LocalLLaMA/top/.rss?t=day' },
  { id: 'smallbusiness', name: 'r/smallbusiness', url: 'https://www.reddit.com/r/smallbusiness/top/.rss?t=day' },
];

const FETCH_TIMEOUT_MS = 8000;
const MAX_ITEMS_PER_SOURCE = 25;
const MAX_ITEMS_TOTAL = 150;
const SUMMARY_MAX = 280;

function unwrapCdata(str) {
  return str.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
}

function decodeEntities(str) {
  return str
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&(#39|apos);/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/&amp;/g, '&');
}

// Feed text fields are often entity-encoded HTML ("&lt;p&gt;...") —
// decode first, then strip the now-real tags, then collapse whitespace.
function cleanText(raw) {
  if (!raw) return '';
  const decoded = decodeEntities(unwrapCdata(raw));
  return decodeEntities(decoded.replace(/<[^>]*>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Inner text of the first <name ...>...</name> in a block. `name` may be
// namespaced (content:encoded, dc:date).
function tagText(block, name) {
  const re = new RegExp(`<${escapeRegExp(name)}(?:\\s[^>]*)?>([\\s\\S]*?)</${escapeRegExp(name)}>`, 'i');
  const m = block.match(re);
  return m ? m[1] : '';
}

function atomLink(block) {
  const links = block.match(/<link\b[^>]*>/gi) || [];
  const hrefOf = (tag) => (tag.match(/href=["']([^"']+)["']/i) || [])[1];
  const alternate = links.find((l) => /rel=["']alternate["']/i.test(l)) || links.find((l) => !/rel=/i.test(l)) || links[0];
  return alternate ? decodeEntities(hrefOf(alternate) || '') : '';
}

function truncate(str, max) {
  return str.length <= max ? str : `${str.slice(0, max - 1).trimEnd()}…`;
}

// Small stable string hash → base36, used as an item id so the client can
// key AI notes and inbox references to an item across refreshes.
export function hashId(str) {
  let h = 5381;
  for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

export function parseFeed(xml, source) {
  const isAtom = /<feed\b/i.test(xml) && !/<rss\b/i.test(xml);
  const blocks = xml.match(isAtom ? /<entry\b[\s\S]*?<\/entry>/gi : /<item\b[\s\S]*?<\/item>/gi) || [];

  return blocks.slice(0, MAX_ITEMS_PER_SOURCE).map((block) => {
    const title = cleanText(tagText(block, 'title'));
    const link = isAtom ? atomLink(block) : cleanText(tagText(block, 'link')) || cleanText(tagText(block, 'guid'));
    const dateRaw = cleanText(
      tagText(block, 'pubDate') || tagText(block, 'published') || tagText(block, 'updated') || tagText(block, 'dc:date')
    );
    const summaryRaw =
      tagText(block, 'description') || tagText(block, 'summary') || tagText(block, 'content:encoded') || tagText(block, 'content');
    const published = Date.parse(dateRaw);

    return {
      id: hashId(link || title),
      title,
      link,
      source: source.name,
      sourceId: source.id,
      published: Number.isNaN(published) ? 0 : published,
      summary: truncate(cleanText(summaryRaw), SUMMARY_MAX),
    };
  }).filter((item) => item.title && item.link);
}

async function fetchSource(source, fetchImpl) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetchImpl(source.url, {
      signal: controller.signal,
      headers: {
        // Reddit and a few others reject requests without a descriptive UA.
        'user-agent': 'Engine1-SignalFeed/1.0 (personal reading feed)',
        accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.5',
      },
    });
    if (!res.ok) return { id: source.id, name: source.name, ok: false, count: 0, error: `HTTP ${res.status}`, items: [] };
    const items = parseFeed(await res.text(), source);
    return { id: source.id, name: source.name, ok: true, count: items.length, items };
  } catch (err) {
    const error = err?.name === 'AbortError' ? 'Timed out' : 'Unreachable';
    return { id: source.id, name: source.name, ok: false, count: 0, error, items: [] };
  } finally {
    clearTimeout(timer);
  }
}

// Fetches the requested sources (all of them if none/unknown are given) in
// parallel. One failing source never fails the whole feed — each reports
// its own status so the UI can say which ones didn't load.
export async function fetchFeeds(sourceIds, fetchImpl = fetch) {
  const wanted = Array.isArray(sourceIds) && sourceIds.length
    ? FEED_SOURCES.filter((s) => sourceIds.includes(s.id))
    : FEED_SOURCES;
  const sources = wanted.length ? wanted : FEED_SOURCES;

  const results = await Promise.all(sources.map((s) => fetchSource(s, fetchImpl)));

  const seen = new Set();
  const items = results
    .flatMap((r) => r.items)
    .filter((item) => {
      if (seen.has(item.link)) return false;
      seen.add(item.link);
      return true;
    })
    .sort((a, b) => b.published - a.published)
    .slice(0, MAX_ITEMS_TOTAL);

  return {
    fetchedAt: Date.now(),
    items,
    sources: results.map(({ id, name, ok, count, error }) => ({ id, name, ok, count, error })),
  };
}
