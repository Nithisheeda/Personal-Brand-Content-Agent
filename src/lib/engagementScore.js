// Algorithmic Engagement & Hook Scorecard: a pure, deterministic 0-100
// score computed entirely client-side (no AI call, recalculates live on
// every keystroke) from four weighted components. This is a heuristic
// proxy for "will this read well," not a guarantee of engagement — it
// rewards the same structural things the writing-quality rules
// (writingRules.js) already push the AI/mock generators toward.

import { BANNED_PHRASES, ENGAGEMENT_BAIT_PHRASES } from './writingRules.js';

const VOWEL_GROUPS_RE = /[aeiouy]+/gi;

function countSyllables(word) {
  const clean = word.toLowerCase().replace(/[^a-z]/g, '');
  if (!clean) return 0;
  const matches = clean.match(VOWEL_GROUPS_RE) || [];
  let count = matches.length;
  if (clean.endsWith('e') && count > 1) count -= 1;
  return Math.max(1, count);
}

function splitSentences(text) {
  return text
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

// Rewards a hook that's substantial enough to carry a claim but short
// enough to read in one breath — roughly 20-110 characters is the sweet
// spot; too short or too long both cost points.
function scoreHookClarity(firstSentence) {
  const len = firstSentence.length;
  if (!len) return { points: 0, max: 30, note: 'No opening line detected.' };

  let ratio;
  if (len < 20) ratio = len / 20;
  else if (len <= 110) ratio = 1;
  else ratio = Math.max(0, 1 - (len - 110) / 150);

  const points = Math.round(ratio * 30);
  const note =
    len < 20
      ? 'Hook is very short — may not carry enough of a claim.'
      : len > 110
        ? 'Hook runs long — tighten it so it reads in one breath.'
        : 'Hook length is in a strong range.';
  return { points, max: 30, note };
}

// A simplified Flesch Reading Ease pass, bucketed onto a 0-30 scale —
// this is a well-known approximation (sentence length + syllable density),
// not a precise linguistic measure.
function scoreReadability(text) {
  const sentences = splitSentences(text);
  const words = text.trim() ? text.trim().split(/\s+/) : [];
  if (!sentences.length || !words.length) return { points: 0, max: 30, note: 'Not enough text to score.' };

  const avgWordsPerSentence = words.length / sentences.length;
  const totalSyllables = words.reduce((sum, w) => sum + countSyllables(w), 0);
  const avgSyllablesPerWord = totalSyllables / words.length;

  const flesch = 206.835 - 1.015 * avgWordsPerSentence - 84.6 * avgSyllablesPerWord;
  const ratio = Math.max(0, Math.min(1, flesch / 70));
  const points = Math.round(ratio * 30);
  const note =
    flesch >= 60
      ? 'Reads easily — short sentences, plain words.'
      : flesch >= 30
        ? 'Moderately dense — some longer sentences or words.'
        : 'Dense prose — long sentences or complex words likely hurt scannability.';
  return { points, max: 30, note };
}

// Rewards scannable paragraph breaks on longer drafts; a short draft
// doesn't need any, a long wall-of-text loses points, and over-fragmenting
// into too many tiny breaks also loses points.
function scoreSpacing(text) {
  const paragraphs = text.split(/\n\n+/).filter((p) => p.trim());
  const breaks = paragraphs.length - 1;
  const len = text.length;
  if (!len) return { points: 0, max: 20, note: 'No text yet.' };

  let points;
  if (len < 150) points = 20;
  else if (breaks === 0) points = 6;
  else if (breaks <= 3) points = 20;
  else points = Math.max(8, 20 - (breaks - 3) * 4);

  const note =
    breaks === 0 && len >= 150
      ? 'No paragraph breaks — consider splitting into shorter chunks.'
      : breaks > 3
        ? 'Very fragmented — a lot of breaks for the length.'
        : 'Good scannable spacing.';
  return { points: Math.round(points), max: 20, note };
}

// Starts at full marks and subtracts per clunky AI-transition/buzzword or
// engagement-bait phrase found — the same lists the banned-language safety
// net (writingRules.js) already strips from generated drafts, here scored
// instead of silently removed since this runs on live-edited text too.
function scoreBuzzwords(text) {
  const lower = text.toLowerCase();
  const hits = [...BANNED_PHRASES, ...ENGAGEMENT_BAIT_PHRASES].filter((phrase) => lower.includes(phrase));
  const points = Math.max(0, 20 - hits.length * 7);
  const note = hits.length
    ? `Found ${hits.length} clunky phrase${hits.length > 1 ? 's' : ''}: ${hits.slice(0, 3).join(', ')}${hits.length > 3 ? '…' : ''}`
    : 'No AI buzzwords or engagement-bait phrases detected.';
  return { points, max: 20, note };
}

export function scoreEngagement(text) {
  const trimmed = (text || '').trim();
  if (!trimmed) return { score: 0, breakdown: [] };

  const sentences = splitSentences(trimmed);
  const breakdown = [
    { label: 'Hook Clarity', ...scoreHookClarity(sentences[0] || '') },
    { label: 'Readability', ...scoreReadability(trimmed) },
    { label: 'Spacing', ...scoreSpacing(trimmed) },
    { label: 'Buzzword Penalty', ...scoreBuzzwords(trimmed) },
  ];

  const score = Math.max(0, Math.min(100, breakdown.reduce((sum, b) => sum + b.points, 0)));
  return { score, breakdown };
}
