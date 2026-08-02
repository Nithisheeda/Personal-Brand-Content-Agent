// Local template-based fallback generator.
// Used when no Anthropic API key is configured, or when the live API call
// fails — extracts a core idea from the dropped knowledge and re-composes it
// through three distinct voice templates, shaped by the persona context.
// No network calls, so the app still works end-to-end without a key.
//
// This is a regex/template engine, not a language model — it can't reason
// about the source the way the live AI can. It still applies the same
// house rules directionally: skip meta/definitional openers in favor of a
// hook-style line and keep each take's own analytical angle, so a fallback
// draft doesn't read like the exact "Wikipedia summary" pattern the live
// prompt explicitly forbids. (Banned-language stripping is applied once,
// uniformly for both the AI and mock paths, by generateDrafts.js.)
//
// The output-style quick-switcher (src/lib/outputStyles.js) can't really
// reweight this engine's *reasoning* the way it reweights the live AI's —
// there's no reasoning here to reweight — but a mechanical constraint like
// "Short X Post"'s character cap is honored, so switching styles still
// visibly changes the fallback output.

import { getOutputStyle } from './outputStyles.js';

const URL_RE = /https?:\/\/\S+/gi;

// Sentences that are pure meta-commentary about the source ("in this
// article...") or the source restating a source ("this piece explores...")
// carry zero information — never worth leading a draft with.
const FILLER_OPENER_RE =
  /^(in this (article|post|piece|video)|this (article|post|piece|video) (discusses|explores|explains|covers))/i;

// "X is a Y that/which does Z" — the canonical dictionary-style definition
// opener. Captures the subject and predicate so it can be reframed as a
// hook instead of echoed verbatim.
const DEFINITIONAL_RE = /^(.{2,60}?)\s+(?:is|are|was|were)\s+((?:a|an|the)\s+.{3,120}?)\.?$/i;

function extractCoreIdea(raw) {
  const withoutUrls = raw.replace(URL_RE, '').trim();
  const sentences = withoutUrls
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .filter((s) => !FILLER_OPENER_RE.test(s));

  const idea = sentences[0] || withoutUrls || raw.trim();
  const supporting = sentences.slice(1, 3);
  const hasLink = URL_RE.test(raw);

  return {
    idea: idea.replace(/\s+/g, ' ').trim(),
    supporting,
    hasLink,
  };
}

function truncate(str, max) {
  if (str.length <= max) return str;
  return str.slice(0, max - 1).trimEnd() + '…';
}

// If the idea is a flat definition ("Bitchat is a messaging app that..."),
// reframe it as a hook per the take's analytical angle instead of echoing
// the definition — that exact pattern is banned as an opener. Non-
// definitional ideas (already a thesis, a stat, a quote) pass through
// untouched, since the user's own phrasing is usually already the hook.
function hookifyForTake(idea, take) {
  const match = idea.match(DEFINITIONAL_RE);
  if (!match) return truncate(idea, 150);

  const subject = match[1].trim();
  const predicate = truncate(match[2].trim().replace(/\.$/, ''), 70).toLowerCase();

  if (take === 'analytical') {
    return `${subject} being ${predicate} is the least interesting fact here — the structure underneath it is what forces the outcome.`;
  }
  if (take === 'philosophical') {
    return `Calling ${subject} "${predicate}" misses the point. What it's really changing is how people trust and coordinate.`;
  }
  return `Forget that ${subject} is ${predicate}. The only question that matters: can you ship with it today.`;
}

// Best-effort local enforcement of a few common anti-pattern requests. The
// mock generator can't reason about arbitrary free-text rules the way the
// live AI can, but it can catch the couple of concrete, checkable ones.
function applyAntiPatterns(text, antiPatterns) {
  const rules = (antiPatterns || '').toLowerCase();
  let out = text;
  if (rules.includes('hashtag')) {
    out = out.replace(/\s?#\w+/g, '');
  }
  if (rules.includes('emoji')) {
    out = out.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '');
  }
  return out.trim();
}

export function generateAnalyticalTake(raw, persona) {
  const { idea, supporting } = extractCoreIdea(raw);
  const lines = [];
  lines.push(hookifyForTake(idea, 'analytical'));

  if (supporting.length) {
    lines.push('');
    lines.push('The mechanics that actually drive this:');
    supporting.slice(0, 2).forEach((s) => lines.push(`→ ${truncate(s, 100)}`));
  } else {
    lines.push('');
    lines.push('→ The incentive structure holds up under scrutiny — not a one-off.');
    lines.push('→ Second-order effect: it compounds faster than the headline suggests.');
  }

  lines.push('');
  lines.push('The unit economics decide who this actually works for.');

  if (persona.interests.includes('Business Case Studies')) {
    lines.push('Worth tracking as a case study, not a headline.');
  }
  if (persona.mentalModels?.length) {
    lines.push(`Running this through ${persona.mentalModels[0].toLowerCase()}.`);
  }

  return lines.join('\n');
}

export function generatePhilosophicalTake(raw, persona) {
  const { idea, supporting } = extractCoreIdea(raw);
  const lines = [];

  lines.push(hookifyForTake(idea, 'philosophical'));
  lines.push('');
  lines.push('The interesting question isn\'t whether it works — it\'s what it does to who holds the leverage.');

  if (supporting.length) {
    lines.push('');
    lines.push(truncate(supporting[0], 150));
  }

  lines.push('');
  lines.push('Every shift like this rewrites who has to trust whom, and that part never makes the headline.');

  if (persona.interests.includes('Philosophy')) {
    lines.push('');
    lines.push('Sit with that before the next hot take.');
  }

  return lines.join('\n');
}

export function generatePunchyTake(raw, persona) {
  const { idea, supporting } = extractCoreIdea(raw);
  const lines = [];

  lines.push(hookifyForTake(idea, 'punchy'));
  lines.push('');
  lines.push('What this means if you\'re building:');

  const points = supporting.length
    ? supporting.slice(0, 3).map((s) => truncate(s, 80))
    : ['Utility beats hype every time reality shows up.', 'Ship the smallest working version today.', 'Get real usage data, not opinions.'];

  points.forEach((p) => lines.push(`⚡ ${p}`));

  lines.push('');
  lines.push('Stop debating it. Ship something and let the market argue back.');

  if (persona.interests.includes('AI/Technology')) {
    lines.push('#BuildInPublic');
  }

  return lines.join('\n');
}

export function generateMockDrafts(raw, persona, outputStyleId = 'balanced') {
  const style = getOutputStyle(outputStyleId);
  const finalize = (text) => {
    const clean = applyAntiPatterns(text, persona.antiPatterns);
    return style.maxChars ? truncate(clean, style.maxChars) : clean;
  };

  return {
    analytical: finalize(generateAnalyticalTake(raw, persona)),
    philosophical: finalize(generatePhilosophicalTake(raw, persona)),
    punchy: finalize(generatePunchyTake(raw, persona)),
  };
}

// Fallback for the inline fine-tuner chips when there's no reasoning
// engine behind them — mechanical heuristics standing in for what the
// live AI does with actual understanding of the text.
export function refineDraftMock(text, modifierId) {
  if (modifierId === 'shorter') {
    const target = Math.max(60, Math.round(text.length * 0.6));
    return truncate(text, target);
  }

  if (modifierId === 'punchier') {
    // Keep only the first sentence of each paragraph — a crude proxy for
    // "cut the hedging," the one thing a template engine can do reliably.
    return text
      .split('\n\n')
      .map((para) => (para.split(/(?<=[.!?])\s/)[0] || para).trim())
      .filter(Boolean)
      .join('\n\n');
  }

  if (modifierId === 'data-point') {
    // Can't fabricate a real stat responsibly without reasoning over the
    // source — say so plainly rather than inventing one.
    return `${text}\n\n(Add a real stat here — mock mode can't infer one from the source.)`;
  }

  return text;
}

// Fallback for the Hook & CTA Alternative Matrix when there's no reasoning
// engine behind it — three generic, template-shaped rewrites of the
// opening or closing block, distinct from each other and from the
// original, without inventing any facts.
export function generateAlternativesMock(text, kind) {
  const blocks = text.split(/\n\n+/);
  const block = (kind === 'hook' ? blocks[0] : blocks[blocks.length - 1]) || text;
  const compact = block.replace(/\s+/g, ' ').trim();
  const short = truncate(compact, 90);
  const shortLower = short.replace(/[.?!]$/, '').toLowerCase();

  if (kind === 'hook') {
    return [
      `Here's the part most people skip past: ${short}`,
      `${short} That's the headline. It's not the interesting part.`,
      `What if ${shortLower} isn't the story — what it forces next is?`,
    ];
  }

  return [
    'The teams that move first on this set the terms for everyone else.',
    "Worth watching where this goes over the next two quarters, not just this news cycle.",
    "This is the kind of shift that looks small right up until it isn't.",
  ];
}
