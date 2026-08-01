import { parseInput } from './contentParser.js';
import { generateMockDrafts } from './mockDrafts.js';
import { generateDraftsWithAI, isAiConfigured } from './aiClient.js';
import { parseUrl } from './parseUrl.js';
import { sanitizeDrafts } from './sanitize.js';

function hostnameOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return 'that link';
  }
}

// Attempts to fetch and extract real content for every link segment.
// Never throws — a blocked/failed fetch becomes a UI notice, plus two
// fallback framings of the segment so generation always proceeds:
// a context-rich note for the AI prompt, and a template-friendly one-liner
// for the mock generator (which can't reason about arbitrary prose the way
// the model can, so it needs something short and usable as "the idea").
async function enrichLinkSegments(segments) {
  const notices = [];

  const results = await Promise.all(
    segments.map(async (segment) => {
      if (segment.type !== 'link') return { ai: segment, mock: segment };

      const result = await parseUrl(segment.value);
      if (result.ok) {
        const parts = [`URL: ${segment.value}`];
        if (result.title) parts.push(`Title: ${result.title}`);
        if (result.summary) parts.push(`Summary: ${result.summary}`);
        if (result.excerpt) parts.push(`Excerpt: ${result.excerpt}`);
        const enriched = { ...segment, value: parts.join('\n') };
        return { ai: enriched, mock: enriched };
      }

      notices.push({ url: segment.value, message: result.error });
      return {
        ai: {
          ...segment,
          value: `${segment.value}\n(Could not fetch this link's content — ${result.error} Treating the URL as reference only.)`,
        },
        mock: { ...segment, value: `A shared link from ${hostnameOf(segment.value)}.` },
      };
    })
  );

  return {
    aiSegments: results.map((r) => r.ai),
    mockSegments: results.map((r) => r.mock),
    notices,
  };
}

// Orchestrates draft generation: enriches links, tries the live Anthropic
// API when a key is configured, and falls back to local mock templates on
// missing config or any failure (network, refusal, parse error) so the app
// never dead-ends. Output is always sanitized before it reaches the UI.
export async function generateDrafts(raw, persona, inputMode = 'auto') {
  const { segments } = parseInput(raw, inputMode);
  const { aiSegments, mockSegments, notices } = await enrichLinkSegments(segments);
  const mockRaw = mockSegments.map((s) => s.value).join('\n\n') || raw;

  if (!isAiConfigured()) {
    return {
      drafts: sanitizeDrafts(generateMockDrafts(mockRaw, persona)),
      source: 'mock',
      linkNotices: notices,
    };
  }

  try {
    const drafts = await generateDraftsWithAI(aiSegments, persona);
    return { drafts: sanitizeDrafts(drafts), source: 'ai', linkNotices: notices };
  } catch (err) {
    console.warn('Live AI generation failed, falling back to mock templates:', err);
    return {
      drafts: sanitizeDrafts(generateMockDrafts(mockRaw, persona)),
      source: 'mock',
      error: err instanceof Error ? err.message : String(err),
      linkNotices: notices,
    };
  }
}
