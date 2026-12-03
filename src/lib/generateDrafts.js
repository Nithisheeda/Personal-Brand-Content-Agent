import { parseInput } from './contentParser.js';
import {
  generateMockDrafts,
  refineDraftMock,
  generateAlternativesMock,
  generateAngleMatrixMock,
  generateThreadMock,
  generateImagePromptMock,
  generatePersonaMock,
} from './mockDrafts.js';
import {
  generateDraftsWithAI,
  refineDraftWithAI,
  generateAlternativesWithAI,
  analyzeWritingStyleWithAI,
  generateAngleMatrixWithAI,
  generateThreadWithAI,
  generateImagePromptWithAI,
  generatePersonaWithAI,
  generateFeedAnglesWithAI,
} from './aiClient.js';
import { parseUrl } from './parseUrl.js';
import { sanitizeText } from './sanitize.js';
import { stripBannedLanguage } from './writingRules.js';
import { getOutputStyle } from './outputStyles.js';
import { getDraftModifier } from './draftModifiers.js';
import { analyzeWritingStyleMock } from './styleAnalyzer.js';

// Enforces an output style's hard character cap (e.g. "Short X Post"'s
// 200) as the very last step, after sanitization has already run. Doing it
// last matters: sanitization expands a single-char ellipsis ("…") into
// three ASCII dots, which can push an already-truncated draft a couple of
// characters over its cap — truncating again afterward guarantees the cap
// actually holds. Applied to both the AI and mock paths, since the prompt
// asking the model to self-limit isn't itself a guarantee.
function enforceMaxChars(text, maxChars) {
  if (!maxChars || text.length <= maxChars) return text;
  return text.slice(0, maxChars - 1).trimEnd() + '…';
}

// "Short X Post" (and any future hard-cap output style) is meant to force
// a single-tweet fit — appropriate for the short/scannable variant,
// actively destructive for the long-form ones (Strategic Insight,
// Story & Lesson: 800-1,500 and 400-700 char targets respectively), which
// would get gutted mid-thought by a 200-char cap. Exempt those two from
// every output style's character cap; every other variant (Tactical
// Breakdown, and both Angle Matrix takes) is capped as before.
const CAP_EXEMPT_KEYS = new Set(['strategicInsight', 'storyLesson']);

// Sanitizes Unicode/quotes, runs the banned-language safety net, then caps
// length for the active output style (unless `key` is cap-exempt — see
// above). Applied identically to the AI and mock paths so a model slip-up
// never reaches the UI.
function finalizeSingle(text, outputStyleId, key) {
  const maxChars = CAP_EXEMPT_KEYS.has(key) ? undefined : getOutputStyle(outputStyleId).maxChars;
  return enforceMaxChars(stripBannedLanguage(sanitizeText(text)), maxChars);
}

function finalizeDrafts(drafts, outputStyleId) {
  const final = {};
  for (const key of Object.keys(drafts)) {
    final[key] = finalizeSingle(drafts[key], outputStyleId, key);
  }
  return final;
}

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

// Orchestrates draft generation: enriches links, then always attempts a
// live Anthropic call — via the user's own key if one's set in Settings,
// otherwise via the /api/claude serverless proxy (aiClient.js's
// createMessage()) — and falls back to local mock templates on any
// failure (network, missing server key, rejected origin, refusal, parse
// error) so the app never dead-ends. Output is always sanitized before it
// reaches the UI.
export async function generateDrafts(raw, persona, inputMode = 'auto', outputStyle = 'balanced') {
  const { segments } = parseInput(raw, inputMode);
  const { aiSegments, mockSegments, notices } = await enrichLinkSegments(segments);
  const mockRaw = mockSegments.map((s) => s.value).join('\n\n') || raw;

  try {
    const drafts = await generateDraftsWithAI(aiSegments, persona, outputStyle);
    return { drafts: finalizeDrafts(drafts, outputStyle), source: 'ai', linkNotices: notices };
  } catch (err) {
    console.warn('Live AI generation failed, falling back to mock templates:', err);
    return {
      drafts: finalizeDrafts(generateMockDrafts(mockRaw, persona), outputStyle),
      source: 'mock',
      error: err instanceof Error ? err.message : String(err),
      linkNotices: notices,
    };
  }
}

// Angle Matrix mode: same orchestration as generateDrafts() (link
// enrichment, live-AI-with-mock-fallback) but produces three distinct
// psychological angles on the same core idea — Story-Driven, Data/
// Analytical, and Contrarian/Bold — instead of three analytical lenses.
export async function generateAngleMatrix(raw, persona, inputMode = 'auto', outputStyle = 'balanced') {
  const { segments } = parseInput(raw, inputMode);
  const { aiSegments, mockSegments, notices } = await enrichLinkSegments(segments);
  const mockRaw = mockSegments.map((s) => s.value).join('\n\n') || raw;

  try {
    const drafts = await generateAngleMatrixWithAI(aiSegments, persona, outputStyle);
    return { drafts: finalizeDrafts(drafts, outputStyle), source: 'ai', linkNotices: notices };
  } catch (err) {
    console.warn('Live AI angle-matrix generation failed, falling back to mock templates:', err);
    return {
      drafts: finalizeDrafts(generateAngleMatrixMock(mockRaw, persona), outputStyle),
      source: 'mock',
      error: err instanceof Error ? err.message : String(err),
      linkNotices: notices,
    };
  }
}

// Inline fine-tuner: applies one modifier ("Make Shorter", "Punchier",
// "Add Data Point") to a single existing draft, in place — the other two
// cards are untouched, and this never calls generateDraftsWithAI, only the
// focused single-draft refine endpoint. Same graceful mock fallback as
// full generation: missing key or any live failure falls back to a
// mechanical heuristic rather than leaving the card unchanged with no
// explanation. `variant` is passed through to finalizeSingle so a
// cap-exempt card (Strategic Insight, Story & Lesson) stays exempt even
// when refined under a hard-cap output style like "Short X Post".
export async function refineDraft(text, modifierId, persona, outputStyle = 'balanced', variant) {
  const modifier = getDraftModifier(modifierId);
  if (!modifier) throw new Error(`Unknown draft modifier: ${modifierId}`);

  try {
    const refined = await refineDraftWithAI(text, modifier.instruction, persona);
    return { text: finalizeSingle(refined, outputStyle, variant), source: 'ai' };
  } catch (err) {
    console.warn('Live AI refine failed, falling back to a mock heuristic:', err);
    return {
      text: finalizeSingle(refineDraftMock(text, modifierId), outputStyle, variant),
      source: 'mock',
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

// Hook & CTA Alternative Matrix: generates 3 distinct alternative versions
// of just a draft's opening hook or closing CTA ("hook" | "cta"), leaving
// the rest of the draft untouched — the caller (DraftCard.jsx) swaps one
// in client-side via src/lib/hookCta.js. Same graceful mock fallback as
// everything else.
export async function generateAlternatives(text, kind, persona) {
  const finalizeAlt = (alt) => stripBannedLanguage(sanitizeText(alt));

  try {
    const alternatives = await generateAlternativesWithAI(text, kind, persona);
    return { alternatives: alternatives.map(finalizeAlt), source: 'ai' };
  } catch (err) {
    console.warn('Live AI alternatives failed, falling back to mock heuristics:', err);
    return {
      alternatives: generateAlternativesMock(text, kind).map(finalizeAlt),
      source: 'mock',
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

// Writing Style Analyzer (PresetCreator.jsx "Analyze My Writing Style"):
// extracts a style directive from 3-5 pasted sample posts, ready to drop
// straight into a preset's style-directive field. Same graceful mock
// fallback as everything else.
export async function analyzeWritingStyle(samples) {
  try {
    const directive = await analyzeWritingStyleWithAI(samples);
    return { directive: stripBannedLanguage(sanitizeText(directive)), source: 'ai' };
  } catch (err) {
    console.warn('Live AI style analysis failed, falling back to a local heuristic:', err);
    return {
      directive: analyzeWritingStyleMock(samples),
      source: 'mock',
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

// A tweet's hard cap — enforced per-post, independent of the active output
// style's cap (which applies to the source draft, not its atomized posts).
const THREAD_TWEET_LIMIT = 280;

// Smart Repurposing Engine ("Unpack into Thread"): atomizes one existing,
// completed draft into a structured 3-5 post numbered thread without
// touching the original card. Same graceful mock fallback as everything
// else — missing key or a failed live call falls back to a mechanical
// heuristic in mockDrafts.js (generateThreadMock) instead of leaving the
// action a no-op.
export async function generateThread(text, persona) {
  const finalizePost = (post) => enforceMaxChars(stripBannedLanguage(sanitizeText(post)), THREAD_TWEET_LIMIT);

  try {
    const posts = await generateThreadWithAI(text, persona);
    return { posts: posts.map(finalizePost), source: 'ai' };
  } catch (err) {
    console.warn('Live AI thread unpack failed, falling back to a mock heuristic:', err);
    return {
      posts: generateThreadMock(text).map(finalizePost),
      source: 'mock',
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

// Visual Asset & Graphic Prompt Generator ("Generate Image Prompt"):
// produces one tailored, high-concept visual prompt matching a draft's
// core hook, for Midjourney/DALL-E/Canva. Only sanitizes (no
// banned-language stripping — a legitimate image-generation term like
// "seamless" shouldn't be stripped from a visual brief the way it would
// from a written post). Same graceful mock fallback as everything else.
export async function generateImagePrompt(text, persona) {
  try {
    const prompt = await generateImagePromptWithAI(text, persona);
    return { prompt: sanitizeText(prompt), source: 'ai' };
  } catch (err) {
    console.warn('Live AI image prompt generation failed, falling back to a mock heuristic:', err);
    return {
      prompt: sanitizeText(generateImagePromptMock(text)),
      source: 'mock',
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

// Cleans one persona tag list: sanitized, deduped (case-insensitive),
// non-empty, capped — whatever produced it.
function cleanTags(tags, max = 6) {
  const seen = new Set();
  return (tags || [])
    .map((t) => sanitizeText(String(t)).trim())
    .filter((t) => {
      const key = t.toLowerCase();
      if (!t || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, max);
}

// Persona Starter: builds the four Persona Panel fields from a few
// plain-language answers. Live AI first, local heuristic fallback (which
// only reuses the user's own words).
export async function generatePersonaFromAnswers(answers) {
  const finalize = (p) => ({
    interests: cleanTags(p.interests),
    tones: cleanTags(p.tones),
    mentalModels: cleanTags(p.mentalModels, 5),
    antiPatterns: sanitizeText(p.antiPatterns || '').trim(),
  });

  try {
    return { persona: finalize(await generatePersonaWithAI(answers)), source: 'ai' };
  } catch (err) {
    console.warn('Live AI persona generation failed, falling back to a local heuristic:', err);
    return {
      persona: finalize(generatePersonaMock(answers)),
      source: 'mock',
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

// Signal Feed: one "so what for a small business owner?" note per item,
// keyed by item id. No mock fallback on purpose — a template can't know
// what a news item means for a business, and a fake note would be worse
// than none. On failure this returns no notes plus the error.
export async function generateFeedAngles(items, persona) {
  if (!items.length) return { notes: {}, source: 'ai' };
  try {
    const angles = await generateFeedAnglesWithAI(items, persona);
    const ids = new Set(items.map((i) => i.id));
    const notes = Object.fromEntries(
      angles
        .filter((a) => ids.has(a.id) && a.note?.trim())
        .map((a) => [a.id, stripBannedLanguage(sanitizeText(a.note)).trim()])
    );
    return { notes, source: 'ai' };
  } catch (err) {
    console.warn('Live AI feed angles failed:', err);
    return { notes: {}, source: 'mock', error: err instanceof Error ? err.message : String(err) };
  }
}
