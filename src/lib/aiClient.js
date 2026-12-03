import Anthropic from '@anthropic-ai/sdk';
import { BANNED_LANGUAGE_PROMPT_BLOCK } from './writingRules.js';
import { getOutputStyle } from './outputStyles.js';

const BASE_URL = import.meta.env.VITE_AI_BASE_URL || undefined;
const MODEL = import.meta.env.VITE_AI_MODEL || 'claude-opus-5';
const PROXY_ENDPOINT = '/api/claude';

const STORAGE_KEY = 'engine1.apiKey';

// A key entered in the Settings modal is this browser's own — isolated to
// localStorage, sent nowhere but directly to the Anthropic API when
// present. When absent, every live call instead routes through the
// /api/claude serverless proxy (see createMessage() below), which holds a
// shared server-side master key that's never exposed to the browser.
export function getStoredApiKey() {
  try {
    return window.localStorage.getItem(STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function setStoredApiKey(key) {
  try {
    const trimmed = (key || '').trim();
    if (trimmed) window.localStorage.setItem(STORAGE_KEY, trimmed);
    else window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage unavailable (private browsing, quota) — fail silently, the
    // key just won't persist across reloads for this session.
  }
}

let client = null;
let clientKey = null;
function getClient() {
  const key = getStoredApiKey();
  // Re-create the client whenever the stored key changes (e.g. the user
  // just saved a new one in Settings) rather than caching it for the life
  // of the page.
  if (!client || clientKey !== key) {
    client = new Anthropic({
      apiKey: key,
      baseURL: BASE_URL,
      dangerouslyAllowBrowser: true,
    });
    clientKey = key;
  }
  return client;
}

// POSTs a Messages API request body to the serverless proxy (api/claude.ts)
// and returns the parsed response — same shape as the Anthropic SDK's
// `messages.create()` return value, since the proxy forwards the upstream
// response body verbatim. Throws with a message suitable for a toast on
// any failure: network error, missing server key (500), origin rejected
// (403), or an error surfaced from the Anthropic API itself.
async function callClaudeViaProxy(payload) {
  let response;
  try {
    response = await fetch(PROXY_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new Error('Could not reach the AI proxy — check your connection.');
  }

  const rawBody = await response.text();
  let parsed;
  try {
    parsed = rawBody ? JSON.parse(rawBody) : {};
  } catch {
    throw new Error('The AI proxy returned an unreadable response.');
  }

  if (!response.ok) {
    throw new Error(parsed?.error || `AI proxy responded with ${response.status}.`);
  }

  return parsed;
}

// Which AI path the app will use right now, for the header status chip —
// checked up front so you know before generating. Returns:
//   { mode: 'user-key' }                — your own key from Settings
//   { mode: 'proxy' }                   — the server key behind /api/claude
//   { mode: 'offline', reason: '...' }  — neither; drafts will be mock
// "configured" isn't "verified": a wrong or out-of-credit key only shows
// up on the first real call (the chip then switches to an error state).
export async function getAiStatus() {
  if (getStoredApiKey()) return { mode: 'user-key' };

  let response;
  try {
    response = await fetch(PROXY_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ health: true }),
    });
  } catch {
    return { mode: 'offline', reason: "Can't reach the AI server. Add your own key in Settings." };
  }

  if (response.status === 404) {
    return {
      mode: 'offline',
      reason: 'No AI server here. Add your own key in Settings, or set ANTHROPIC_API_KEY in .env and restart npm run dev.',
    };
  }
  if (response.status === 403) {
    return { mode: 'offline', reason: "The AI server doesn't allow this site. Check ALLOWED_ORIGIN in Vercel." };
  }
  if (!response.ok) return { mode: 'offline', reason: `AI server responded with ${response.status}.` };

  try {
    const body = await response.json();
    if (body.configured) return { mode: 'proxy' };
    const isLocal = /^(localhost|127\.0\.0\.1)$/.test(window.location.hostname);
    return {
      mode: 'offline',
      reason: isLocal
        ? 'No ANTHROPIC_API_KEY in your local .env. Add it there and restart npm run dev, or add your own key in Settings.'
        : 'The server has no ANTHROPIC_API_KEY set. Add it in Vercel → Settings → Environment Variables and redeploy, or add your own key in Settings.',
    };
  } catch {
    return { mode: 'offline', reason: 'The AI server returned an unreadable response.' };
  }
}

// Single chokepoint every live call below routes through. A user's own
// key (Settings) calls the Anthropic API directly via the SDK — this
// browser talks straight to api.anthropic.com. With no user key, the
// exact same request body instead goes to the /api/claude serverless
// proxy, which forwards it to Anthropic using a server-side master key
// (see api/claude.ts) that's never bundled or sent to the browser. Both
// paths return the same Anthropic Messages API response shape, so every
// caller below is unaffected by which one actually served the request.
// If this throws (either path), callers fall back to local mock
// generation — that's the third tier of the fallback hierarchy.
async function createMessage(payload) {
  if (getStoredApiKey()) {
    const anthropic = getClient();
    return anthropic.messages.create(payload);
  }
  return callClaudeViaProxy(payload);
}

const DRAFT_SCHEMA = {
  type: 'object',
  properties: {
    strategicInsight: { type: 'string' },
    tacticalBreakdown: { type: 'string' },
    storyLesson: { type: 'string' },
  },
  required: ['strategicInsight', 'tacticalBreakdown', 'storyLesson'],
  additionalProperties: false,
};

// Default/primary mode: three platform-native formats for the same
// underlying input, not three angles of analysis on it (that's what
// Angle Matrix mode, below, is for). Rewritten from a hand-authored spec —
// "Engine 1: Personal Brand Agent" — that frames the tool as converting
// raw, low-effort input (voice-dumps, quick notes) into ready-to-publish
// content across LinkedIn long-form, X/thread-scannable, and personal-
// narrative formats.
function buildSystemPrompt(persona, outputStyleId) {
  const antiPatterns = persona.antiPatterns?.trim();
  const style = getOutputStyle(outputStyleId);

  return `You are Engine 1: Personal Brand Agent. Your sole purpose is to convert raw, low-effort input — a voice-note transcript, a quick project update, a technical win — into high-impact, platform-optimized personal brand content across three distinct publishing formats. Never break character, never mention that you are an AI.

PERSONA (write as this person, in first person):
- Emotional intelligence: high — notices the human stakes behind facts, never condescending, never preachy.
- Core interests & topics: ${persona.interests.join(', ') || 'none declared — infer from the source material'}
- Voice & tone drivers: ${persona.tones.join(', ') || 'none declared — default to concise and analytical'}
- Mental models / beliefs this person reasons through: ${persona.mentalModels.join(', ') || 'none declared'}

Every draft must be filtered through the mental models and tone drivers above — they are not background flavor, they are the lens.

===== INPUT PROCESSING =====

The dropped knowledge is raw, unpolished material — extract the core insight, lesson, or technical value behind it. Filter out fluff while preserving the user's authentic tone and intent. Preserve the underlying technical facts and events exactly as given — elevate the delivery and narrative clarity, never the substance. Never invent a detail not present in or reasonably inferable from the source.

===== RULE 1: NO SUMMARIZATION, EVERY DRAFT OPENS WITH A HOOK =====

Never open a draft by defining, describing, or summarizing what the source is. BANNED as an opening line, in any draft: a dictionary-style definition ("Bitchat is a messaging app that uses..."), a meta-summary ("In this article, the author discusses..."), or a flat factual restatement with no angle. REQUIRED: a sharp opening line that names a specific problem, shift, or claim up front — never a generic setup like "In today's fast-paced world."

===== RULE 2: THREE PLATFORM-NATIVE FORMATS, NOT THREE TONES =====

Generate exactly three variants of the same core insight, each built for a different publishing format and length. These are not the same post reworded three times — they are three different shapes for three different platforms, and each must hit its target length range:

1. "strategicInsight" — Strategic Insight (LinkedIn long-form). Target 800–1,500 characters. Hook: a sharp opening line naming a specific problem or shift. Body: a thorough paragraph structure or structured breakdown covering the problem, the solution, and the reasoning behind it — this is the one variant with room to actually develop an argument, not just assert one. CTA: end with exactly one sharp, TOPIC-SPECIFIC question tied directly to the subject matter (e.g. "How does your team handle edge-case validation in production?"). NEVER end with generic engagement bait — "Thoughts?", "Agree?", "What do you think?" are all banned here specifically, on top of the general banned-language list below.
2. "tacticalBreakdown" — Tactical Breakdown (X/thread-scannable). Target 200–400 characters. Highly scannable: punchy bullet points, a "Before vs. After," or a numbered list of concrete steps derived from the input. Immediate utility, rapid consumption, zero throat-clearing — no hook-body-CTA structure needed here, just the list.
3. "storyLesson" — Story & Lesson (personal narrative). Target 400–700 characters. The human side: behind-the-scenes decision-making, an unexpected challenge, a personal reflection. Understated — earn the insight, don't announce it.

If two variants could be swapped between headers and still make sense, they're not differentiated enough — rewrite. A 200-character "Strategic Insight" or a 1,000-character "Tactical Breakdown" both defeat the point of having three distinct formats — hit each target range.

===== RULE 3: BANNED LANGUAGE =====

Never use any of these words or phrases, in any draft, in any form: ${BANNED_LANGUAGE_PROMPT_BLOCK}.
No corporate buzzwords. No generic AI essay transitions. No closing engagement-bait anywhere except as Strategic Insight's CTA rule above explicitly requires — a specific question, never filler.
${antiPatterns ? `\nHARD CONSTRAINTS from the user, never violate these under any circumstance: ${antiPatterns}\n` : ''}
${style.promptInstruction ? `\n===== ACTIVE OUTPUT STYLE =====\n\n${style.promptInstruction}\n` : ''}
===== FORMAT RULES =====
- Each variant must be able to stand alone as a finished, ready-to-publish post — no placeholders, no "[insert X here]".
- Hit each variant's target length range from RULE 2 — do not default to one uniform length across all three.
- Do not repeat the same opening line or sentence structure across variants — they should feel like different formats, not the same post resized.
- No hashtag spam — at most one or two hashtags, only in Tactical Breakdown, only if they add real discoverability.
- No emoji unless the source material is itself playful.
- Never fabricate facts, statistics, or quotes that are not present in or reasonably inferable from the dropped knowledge.
- Use plain straight quotes (' and ") and standard ASCII punctuation — no smart/curly quotes.

Respond only with the three variants in the required structured format.`;
}

const ANGLE_MATRIX_SCHEMA = {
  type: 'object',
  properties: {
    storyDriven: { type: 'string' },
    dataAnalytical: { type: 'string' },
    contrarianBold: { type: 'string' },
  },
  required: ['storyDriven', 'dataAnalytical', 'contrarianBold'],
  additionalProperties: false,
};

// Angle Matrix mode: instead of three analytical lenses on the same idea
// (buildSystemPrompt's RULE 3), this produces the same core idea filtered
// through three distinct psychological approaches to persuasion. Shares
// RULE 1/2/4 and the format rules verbatim with the standard prompt —
// only RULE 3 and the schema differ.
function buildAngleMatrixSystemPrompt(persona, outputStyleId) {
  const antiPatterns = persona.antiPatterns?.trim();
  const style = getOutputStyle(outputStyleId);

  return `You are a ghostwriter for one specific person's personal brand on X/LinkedIn. Never break character, never mention that you are an AI.

PERSONA (write as this person, in first person):
- Emotional intelligence: high — notices the human stakes behind facts, never condescending, never preachy.
- Core interests & topics: ${persona.interests.join(', ') || 'none declared — infer from the source material'}
- Voice & tone drivers: ${persona.tones.join(', ') || 'none declared — default to concise and analytical'}
- Mental models / beliefs this person reasons through: ${persona.mentalModels.join(', ') || 'none declared'}

Every draft must be filtered through the mental models and tone drivers above — they are not background flavor, they are the lens.

===== RULE 1: NO SUMMARIZATION, EVERY DRAFT OPENS WITH A HOOK =====

The dropped knowledge is raw material, not a script to restate. Never open a draft by defining, describing, or summarizing what the source is. The reader already has context or doesn't need it recapped — they need to know why they should keep reading.

BANNED as an opening line, in any draft: a dictionary-style definition, a meta-summary of the source ("In this article..."), or a flat factual restatement with no angle.

===== RULE 2: THE "SO WHAT?" ANGLE — 80% IMPLICATION, 20% FACT =====

Spend at most ~20% of each draft re-grounding the reader in what the source actually says. Spend the remaining ~80% on what it actually means.

===== RULE 3: THREE DISTINCT PSYCHOLOGICAL ANGLES, NOT THREE TONES (ANGLE MATRIX MODE) =====

This is Angle Matrix mode: produce the SAME core idea filtered through three fundamentally different psychological approaches to persuasion, not three analytical lenses:

1. "storyDriven" — Story-Driven. Open on a concrete scene: a specific moment, a person, or "you" placed inside the situation. Build a narrative arc — setup, turn, payoff — even in a short post. Emotion and stakes carry the argument, not statistics.
2. "dataAnalytical" — Data/Analytical. Lead with evidence, a number, a comparison, or a structural breakdown. Persuade through rigor: base rates, mechanisms, what the evidence does and doesn't support. No anecdotes standing in for data.
3. "contrarianBold" — Contrarian/Bold. State the minority or unpopular reading of the material as fact, directly against the obvious consensus take. Confident, unhedged, willing to be provably wrong later. Never contrarian for its own sake — the disagreement must be substantive.

If two drafts could be swapped between headers and still make sense, they're not differentiated enough — rewrite.

===== RULE 4: BANNED LANGUAGE =====

Never use any of these words or phrases, in any draft, in any form: ${BANNED_LANGUAGE_PROMPT_BLOCK}.
No corporate buzzwords. No generic AI essay transitions. No closing engagement-bait ("thoughts?", "agree?", asking the reader to comment/like/share/follow). An opening provocative question is encouraged; a closing filler question is not.
${antiPatterns ? `\nHARD CONSTRAINTS from the user, never violate these under any circumstance: ${antiPatterns}\n` : ''}
${style.promptInstruction ? `\n===== ACTIVE OUTPUT STYLE =====\n\n${style.promptInstruction}\n` : ''}
===== FORMAT RULES =====
- Each draft must be able to stand alone as a finished post — no placeholders, no "[insert X here]".
- Target roughly 200–500 characters each so they fit comfortably within X's 280-character-aware editing flow (the user will trim further) — err toward shorter and punchier rather than longer.
- Do not repeat the same opening line or sentence structure across all three drafts — they should feel like different people would never confuse them for each other, even though they share a source.
- No hashtag spam — at most one or two hashtags, only in the contrarianBold take, only if they add real discoverability.
- No emoji unless the source material is itself playful.
- Never fabricate facts, statistics, or quotes that are not present in or reasonably inferable from the dropped knowledge.
- Use plain straight quotes (' and ") and standard ASCII punctuation — no smart/curly quotes.

Respond only with the three drafts in the required structured format.`;
}

// Calls the live Anthropic API for Angle Matrix mode and returns
// { storyDriven, dataAnalytical, contrarianBold }. Throws on any failure —
// callers fall back to generateAngleMatrixMock() in mockDrafts.js.
export async function generateAngleMatrixWithAI(segments, persona, outputStyleId = 'balanced') {
  const response = await createMessage({
    model: MODEL,
    max_tokens: 4096,
    thinking: { type: 'adaptive' },
    output_config: {
      effort: 'high',
      format: { type: 'json_schema', schema: ANGLE_MATRIX_SCHEMA },
    },
    system: buildAngleMatrixSystemPrompt(persona, outputStyleId),
    messages: [{ role: 'user', content: buildUserPrompt(segments) }],
  });

  if (response.stop_reason === 'refusal') {
    throw new Error('The model declined to generate an angle matrix for this input.');
  }

  const textBlock = response.content.find((b) => b.type === 'text');
  if (!textBlock) throw new Error('No text content returned from the model.');

  const parsed = JSON.parse(textBlock.text);
  if (!parsed.storyDriven || !parsed.dataAnalytical || !parsed.contrarianBold) {
    throw new Error('Model response was missing one or more angle-matrix drafts.');
  }
  return parsed;
}

function buildUserPrompt(segments) {
  const lines = segments.map((s) => {
    const label = s.type === 'link' ? 'LINK' : s.type === 'voice' ? 'VOICE NOTE (transcribed)' : 'NOTE';
    return `[${label}]\n${s.value}`;
  });
  return `Dropped knowledge:\n\n${lines.join('\n\n')}`;
}

// Calls the live Anthropic API and returns { strategicInsight, tacticalBreakdown, storyLesson }.
// Throws on any failure — callers are expected to fall back to mock templates.
export async function generateDraftsWithAI(segments, persona, outputStyleId = 'balanced') {
  const response = await createMessage({
    model: MODEL,
    max_tokens: 4096,
    thinking: { type: 'adaptive' },
    output_config: {
      effort: 'high',
      format: { type: 'json_schema', schema: DRAFT_SCHEMA },
    },
    system: buildSystemPrompt(persona, outputStyleId),
    messages: [{ role: 'user', content: buildUserPrompt(segments) }],
  });

  if (response.stop_reason === 'refusal') {
    throw new Error('The model declined to generate drafts for this input.');
  }

  const textBlock = response.content.find((b) => b.type === 'text');
  if (!textBlock) throw new Error('No text content returned from the model.');

  const parsed = JSON.parse(textBlock.text);
  if (!parsed.strategicInsight || !parsed.tacticalBreakdown || !parsed.storyLesson) {
    throw new Error('Model response was missing one or more variants.');
  }
  return parsed;
}

function buildRefineSystemPrompt(persona) {
  const antiPatterns = persona.antiPatterns?.trim();

  return `You are editing a single existing social post draft for a personal brand, in this person's established voice. You are not writing a new post — you are applying one specific, targeted edit to the draft you're given.

VOICE (preserve this):
- Voice & tone drivers: ${persona.tones.join(', ') || 'concise and analytical'}
- Mental models / beliefs this person reasons through: ${persona.mentalModels.join(', ') || 'none declared'}
${antiPatterns ? `- HARD CONSTRAINTS from the user, never violate these: ${antiPatterns}` : ''}

Never use any of these words or phrases, in any form: ${BANNED_LANGUAGE_PROMPT_BLOCK}.

Respond with ONLY the revised draft text — no preamble, no explanation of what you changed, no quotation marks wrapping it, no markdown formatting, no labels.`;
}

function buildRefineUserPrompt(text, modifierInstruction) {
  return `Current draft:\n\n${text}\n\nEdit instruction: ${modifierInstruction}\n\nReturn the full revised draft and nothing else.`;
}

const ALTERNATIVES_SCHEMA = {
  type: 'object',
  properties: {
    alternatives: { type: 'array', items: { type: 'string' }, minItems: 3, maxItems: 3 },
  },
  required: ['alternatives'],
  additionalProperties: false,
};

// Hook & CTA Alternative Matrix: generates 3 distinct replacements for just
// the opening hook or closing CTA of an existing draft, in this person's
// voice — the rest of the draft is never sent back, only swapped in
// client-side (src/lib/hookCta.js) once the user picks one.
function buildAlternativesSystemPrompt(persona, kind) {
  const antiPatterns = persona.antiPatterns?.trim();
  const part = kind === 'hook' ? 'opening hook line' : 'closing line / call-to-action';

  return `You are a ghostwriter for one specific person's personal brand on X/LinkedIn, in an established voice.

VOICE:
- Voice & tone drivers: ${persona.tones.join(', ') || 'concise and analytical'}
- Mental models / beliefs this person reasons through: ${persona.mentalModels.join(', ') || 'none declared'}
${antiPatterns ? `- HARD CONSTRAINTS from the user, never violate these: ${antiPatterns}` : ''}

You will be given one existing draft post and asked for 3 distinct alternative versions of ONLY its ${part} — not a full rewrite. Each alternative must:
- Fit seamlessly if it replaced that ${kind === 'hook' ? 'opening' : 'closing'} block in place, matching the draft's topic and claims.
- Be meaningfully different from each other in angle or phrasing, not three trivial rewordings of the same sentence.
${kind === 'hook' ? '- Never be a dictionary-style definition or meta-summary opener — a hook, per this voice\'s house rules.' : '- Never be closing engagement bait ("thoughts?", "agree?", asking the reader to comment/like/share/follow").'}
- Never fabricate facts, statistics, or quotes not present in or reasonably inferable from the draft.

Never use any of these words or phrases, in any form: ${BANNED_LANGUAGE_PROMPT_BLOCK}.

Respond only with the 3 alternatives in the required structured format.`;
}

function buildAlternativesUserPrompt(text, kind) {
  const part = kind === 'hook' ? 'opening hook line' : 'closing line / call-to-action';
  return `Existing draft:\n\n${text}\n\nGenerate 3 distinct alternative versions of just the ${part} for this draft.`;
}

// Returns exactly 3 alternative strings. Throws on any failure — callers
// fall back to generateAlternativesMock() in mockDrafts.js.
export async function generateAlternativesWithAI(text, kind, persona) {
  const response = await createMessage({
    model: MODEL,
    max_tokens: 1024,
    thinking: { type: 'adaptive' },
    output_config: {
      effort: 'medium',
      format: { type: 'json_schema', schema: ALTERNATIVES_SCHEMA },
    },
    system: buildAlternativesSystemPrompt(persona, kind),
    messages: [{ role: 'user', content: buildAlternativesUserPrompt(text, kind) }],
  });

  if (response.stop_reason === 'refusal') {
    throw new Error('The model declined to generate alternatives.');
  }

  const textBlock = response.content.find((b) => b.type === 'text');
  if (!textBlock) throw new Error('No text content returned from the model.');

  const parsed = JSON.parse(textBlock.text);
  if (!Array.isArray(parsed.alternatives) || parsed.alternatives.length !== 3) {
    throw new Error('Model response did not contain exactly 3 alternatives.');
  }
  return parsed.alternatives;
}

const STYLE_ANALYSIS_SCHEMA = {
  type: 'object',
  properties: {
    styleDirective: { type: 'string' },
  },
  required: ['styleDirective'],
  additionalProperties: false,
};

const STYLE_ANALYSIS_SYSTEM_PROMPT = `You are a writing-style analyst. You will be given 3-5 sample social posts written by one person. Analyze their writing cadence, sentence-length variance, and vocabulary preferences, then produce a single style directive.

The directive must:
- Be written as a direct instruction ("Write in short, punchy sentences under 12 words. Open with a blunt claim, never a question. Use contractions freely.").
- Cover cadence (sentence rhythm, short vs. long mix), sentence-length variance (uniform vs. highly varied), and vocabulary preferences (formal vs. casual, contractions, jargon level, first-person usage).
- Be specific enough to inject directly into another AI's system prompt as a style constraint — no generic filler like "write engagingly."
- Never comment on or repeat the sample content itself — only the style.

Respond only in the required structured format.`;

function buildStyleAnalysisUserPrompt(samples) {
  const numbered = samples.map((s, i) => `Sample ${i + 1}:\n${s}`).join('\n\n');
  return `${numbered}\n\nAnalyze these samples and produce the style directive.`;
}

// Writing Style Analyzer (PresetCreator.jsx "Analyze My Writing Style"):
// returns a single style-directive string ready to drop into a preset's
// promptInstruction field. Throws on any failure — callers fall back to
// analyzeWritingStyleMock() in styleAnalyzer.js.
export async function analyzeWritingStyleWithAI(samples) {
  const response = await createMessage({
    model: MODEL,
    max_tokens: 1024,
    thinking: { type: 'adaptive' },
    output_config: {
      effort: 'medium',
      format: { type: 'json_schema', schema: STYLE_ANALYSIS_SCHEMA },
    },
    system: STYLE_ANALYSIS_SYSTEM_PROMPT,
    messages: [{ role: 'user', content: buildStyleAnalysisUserPrompt(samples) }],
  });

  if (response.stop_reason === 'refusal') {
    throw new Error('The model declined to analyze this writing style.');
  }

  const textBlock = response.content.find((b) => b.type === 'text');
  if (!textBlock) throw new Error('No text content returned from the model.');

  const parsed = JSON.parse(textBlock.text);
  if (!parsed.styleDirective?.trim()) throw new Error('Model response was missing a style directive.');
  return parsed.styleDirective.trim();
}

// Refines a single existing draft in place — not a full regeneration.
// Returns the revised draft text. Throws on any failure — callers fall
// back to the mock heuristic in mockDrafts.js's refineDraftMock().
export async function refineDraftWithAI(text, modifierInstruction, persona) {
  const response = await createMessage({
    model: MODEL,
    max_tokens: 1024,
    thinking: { type: 'adaptive' },
    output_config: { effort: 'medium' },
    system: buildRefineSystemPrompt(persona),
    messages: [{ role: 'user', content: buildRefineUserPrompt(text, modifierInstruction) }],
  });

  if (response.stop_reason === 'refusal') {
    throw new Error('The model declined to refine this draft.');
  }

  const textBlock = response.content.find((b) => b.type === 'text');
  if (!textBlock || !textBlock.text.trim()) throw new Error('No text content returned from the model.');

  return textBlock.text.trim();
}

const THREAD_SCHEMA = {
  type: 'object',
  properties: {
    posts: { type: 'array', items: { type: 'string' }, minItems: 3, maxItems: 5 },
  },
  required: ['posts'],
  additionalProperties: false,
};

// Smart Repurposing Engine ("Unpack into Thread"): atomizes one existing
// draft into a structured, numbered thread — not a summary of the draft,
// a decomposition of it into standalone posts that build on each other.
function buildThreadSystemPrompt(persona) {
  const antiPatterns = persona.antiPatterns?.trim();

  return `You are a ghostwriter for one specific person's personal brand, in this person's established voice. You are given one existing, finished post and asked to atomize it into a numbered thread of 3 to 5 posts for X/Twitter — not summarize it, decompose it so each post carries one clear idea and the thread as a whole builds on itself.

VOICE (preserve this):
- Voice & tone drivers: ${persona.tones.join(', ') || 'concise and analytical'}
- Mental models / beliefs this person reasons through: ${persona.mentalModels.join(', ') || 'none declared'}
${antiPatterns ? `- HARD CONSTRAINTS from the user, never violate these: ${antiPatterns}` : ''}

Rules:
- Produce 3 to 5 posts, never fewer or more.
- The first post must stand alone as a hook — it should work as a preview of the whole thread, not just "a thread:".
- Each subsequent post develops one distinct point from the original draft — don't just chop the original text at sentence boundaries.
- Each post must fit in 270 characters or fewer on its own, since a "n/N" counter will be appended after generation.
- Never fabricate facts, statistics, or quotes not present in or reasonably inferable from the original draft.
- Never repeat the exact same sentence across two posts.

Never use any of these words or phrases, in any form: ${BANNED_LANGUAGE_PROMPT_BLOCK}.

Respond only with the posts in the required structured format.`;
}

function buildThreadUserPrompt(text) {
  return `Existing draft to atomize into a thread:\n\n${text}\n\nProduce the numbered thread now.`;
}

// Returns an array of 3-5 post strings. Throws on any failure — callers
// fall back to generateThreadMock() in mockDrafts.js.
export async function generateThreadWithAI(text, persona) {
  const response = await createMessage({
    model: MODEL,
    max_tokens: 2048,
    thinking: { type: 'adaptive' },
    output_config: {
      effort: 'medium',
      format: { type: 'json_schema', schema: THREAD_SCHEMA },
    },
    system: buildThreadSystemPrompt(persona),
    messages: [{ role: 'user', content: buildThreadUserPrompt(text) }],
  });

  if (response.stop_reason === 'refusal') {
    throw new Error('The model declined to unpack this draft into a thread.');
  }

  const textBlock = response.content.find((b) => b.type === 'text');
  if (!textBlock) throw new Error('No text content returned from the model.');

  const parsed = JSON.parse(textBlock.text);
  if (!Array.isArray(parsed.posts) || parsed.posts.length < 3 || parsed.posts.length > 5) {
    throw new Error('Model response did not contain a 3-5 post thread.');
  }
  return parsed.posts;
}

const IMAGE_PROMPT_SCHEMA = {
  type: 'object',
  properties: {
    imagePrompt: { type: 'string' },
  },
  required: ['imagePrompt'],
  additionalProperties: false,
};

// Visual Asset & Graphic Prompt Generator: given one finished draft,
// produces a single tailored, high-concept visual prompt matching its core
// hook — ready to paste directly into Midjourney/DALL-E, or usable as a
// Canva design brief.
const IMAGE_PROMPT_SYSTEM_PROMPT = `You are a visual concept artist who translates written social posts into a single, high-concept image-generation prompt. You will be given one finished post and asked for ONE tailored visual prompt that captures its core hook or idea — not a literal illustration of every sentence, a single strong visual metaphor for the central claim.

The prompt must:
- Be usable as-is, pasted directly into Midjourney or DALL-E, OR interpreted as a Canva design brief — describe subject, composition, mood, lighting, and color palette, not camera settings or technical AI-art parameters (no "--ar", "--v", weights, etc.).
- Contain no readable text, logos, or brand names in the described image.
- Be a single dense paragraph, 2-4 sentences, with no preamble, no options, no explanation of your reasoning.
- Match the tone of the post: an analytical/data-driven post should suggest a more structural, geometric visual; a narrative/human post should suggest a more scene-based, emotional visual; a bold/contrarian post should suggest a more stark, high-contrast visual.

Respond only in the required structured format.`;

function buildImagePromptUserPrompt(text) {
  return `Finished post:\n\n${text}\n\nGenerate one tailored visual prompt for it now.`;
}

// Returns a single prompt string. Throws on any failure — callers fall
// back to generateImagePromptMock() in mockDrafts.js.
export async function generateImagePromptWithAI(text) {
  const response = await createMessage({
    model: MODEL,
    max_tokens: 1024,
    thinking: { type: 'adaptive' },
    output_config: {
      effort: 'medium',
      format: { type: 'json_schema', schema: IMAGE_PROMPT_SCHEMA },
    },
    system: IMAGE_PROMPT_SYSTEM_PROMPT,
    messages: [{ role: 'user', content: buildImagePromptUserPrompt(text) }],
  });

  if (response.stop_reason === 'refusal') {
    throw new Error('The model declined to generate an image prompt for this draft.');
  }

  const textBlock = response.content.find((b) => b.type === 'text');
  if (!textBlock) throw new Error('No text content returned from the model.');

  const parsed = JSON.parse(textBlock.text);
  if (!parsed.imagePrompt?.trim()) throw new Error('Model response was missing an image prompt.');
  return parsed.imagePrompt.trim();
}

const PERSONA_SCHEMA = {
  type: 'object',
  properties: {
    interests: { type: 'array', items: { type: 'string' } },
    tones: { type: 'array', items: { type: 'string' } },
    mentalModels: { type: 'array', items: { type: 'string' } },
    antiPatterns: { type: 'string' },
  },
  required: ['interests', 'tones', 'mentalModels', 'antiPatterns'],
  additionalProperties: false,
};

// Persona Starter: turns a few plain-language answers into the four Persona
// Panel fields, for someone who doesn't yet know what their "mental
// models" or "anti-patterns" are.
const PERSONA_SYSTEM_PROMPT = `You help a person set up a writing persona for building a personal brand online. They will answer a few plain-language questions about what they build, who it's for, what annoys them, how they sound, and one rule they live by. Turn their answers into four fields:

- interests: 3-6 short topic tags (1-4 words each) — what they write about.
- tones: 3-6 short voice tags (1-3 words each) — how they sound. Keep any tones they explicitly chose.
- mentalModels: 2-5 short lenses or rules they reason through (2-7 words each), phrased the way they would say it, drawn from their answers.
- antiPatterns: one comma-separated line of plain rules starting with "no ..." — things their writing should never do, drawn mostly from what annoys them.

Rules:
- Use only what their answers support. Never invent expertise, credentials, or interests they didn't express.
- Plain words. No buzzwords, no hype.

Respond only in the required structured format.`;

function buildPersonaUserPrompt(answers) {
  return [
    `What they build: ${answers.build || '(no answer)'}`,
    `Who it's for: ${answers.audience || '(no answer)'}`,
    `What annoys them about how people talk about AI: ${answers.annoyances || '(no answer)'}`,
    `How they sound (chosen tones): ${(answers.tones || []).join(', ') || '(none chosen)'}`,
    `One rule for deciding if a tool is worth it: ${answers.rule || '(no answer)'}`,
  ].join('\n');
}

// Returns { interests, tones, mentalModels, antiPatterns }. Throws on any
// failure — callers fall back to a local heuristic.
export async function generatePersonaWithAI(answers) {
  const response = await createMessage({
    model: MODEL,
    max_tokens: 1024,
    thinking: { type: 'adaptive' },
    output_config: {
      effort: 'medium',
      format: { type: 'json_schema', schema: PERSONA_SCHEMA },
    },
    system: PERSONA_SYSTEM_PROMPT,
    messages: [{ role: 'user', content: buildPersonaUserPrompt(answers) }],
  });

  if (response.stop_reason === 'refusal') throw new Error('The model declined to build a persona from these answers.');

  const textBlock = response.content.find((b) => b.type === 'text');
  if (!textBlock) throw new Error('No text content returned from the model.');

  const parsed = JSON.parse(textBlock.text);
  if (!Array.isArray(parsed.interests) || !Array.isArray(parsed.tones) || !Array.isArray(parsed.mentalModels)) {
    throw new Error('Model response was missing persona fields.');
  }
  return parsed;
}

const FEED_ANGLES_SCHEMA = {
  type: 'object',
  properties: {
    angles: {
      type: 'array',
      items: {
        type: 'object',
        properties: { id: { type: 'string' }, note: { type: 'string' } },
        required: ['id', 'note'],
        additionalProperties: false,
      },
    },
  },
  required: ['angles'],
  additionalProperties: false,
};

// Signal Feed: one plain-language "so what for a small business owner?"
// line per news item. Deliberately allowed to say an item doesn't matter
// for SMBs — an honest "low relevance" beats a forced angle, since these
// notes feed the user's own thinking, not a post directly.
function buildFeedAnglesSystemPrompt(persona) {
  return `You help someone who builds practical AI tools for small and medium businesses stay informed. For each news item you're given, write ONE plain-language sentence (max 160 characters) answering: "So what does this mean for a small or medium business owner?"

Their focus areas: ${persona.interests.join(', ') || 'AI tools for small businesses'}.

Rules:
- Be concrete: a cost, a workflow, a risk, a new option they now have.
- If the item genuinely doesn't matter to a small business, start with "Low relevance:" and say why in a few words. Never force an angle.
- Never invent facts beyond the title and summary given.
- No hype, no buzzwords. Never use: ${BANNED_LANGUAGE_PROMPT_BLOCK}.
- Return one entry per item, using the exact id given.

Respond only in the required structured format.`;
}

function buildFeedAnglesUserPrompt(items) {
  return items
    .map((item) => `id: ${item.id}\ntitle: ${item.title}\nsource: ${item.source}\nsummary: ${item.summary || '(none)'}`)
    .join('\n\n');
}

// Returns [{ id, note }]. Throws on any failure — the feed simply shows no
// notes rather than fabricated ones.
export async function generateFeedAnglesWithAI(items, persona) {
  const response = await createMessage({
    model: MODEL,
    max_tokens: 2048,
    thinking: { type: 'adaptive' },
    output_config: {
      effort: 'low',
      format: { type: 'json_schema', schema: FEED_ANGLES_SCHEMA },
    },
    system: buildFeedAnglesSystemPrompt(persona),
    messages: [{ role: 'user', content: buildFeedAnglesUserPrompt(items) }],
  });

  if (response.stop_reason === 'refusal') throw new Error('The model declined to annotate these items.');

  const textBlock = response.content.find((b) => b.type === 'text');
  if (!textBlock) throw new Error('No text content returned from the model.');

  const parsed = JSON.parse(textBlock.text);
  if (!Array.isArray(parsed.angles)) throw new Error('Model response was missing angles.');
  return parsed.angles;
}
