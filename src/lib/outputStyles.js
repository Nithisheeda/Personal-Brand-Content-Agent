// Shared "primary output style" presets for the header quick-switcher.
// Selecting one doesn't change *which* drafts get generated — all three
// takes still come back — it re-weights how they're written: the AI path
// gets an extra instruction block in the system prompt, the mock path
// applies whatever mechanical constraint it can actually enforce (e.g. a
// hard character cap).
//
// Alongside the four built-ins, users can save their own custom presets
// (name + style directive + optional character cap) — persisted to
// localStorage and merged into the same list everywhere a style is looked
// up, so a custom preset works identically to a built-in one everywhere
// downstream (the live prompt, the mock cap enforcement, history entries).

export const BUILTIN_OUTPUT_STYLES = [
  {
    id: 'balanced',
    label: 'Balanced',
    description: 'All three takes get equal weight — the default.',
  },
  {
    id: 'analytical',
    label: 'Analytical',
    description: 'Bias every variant toward structural, mechanics-first reasoning.',
    promptInstruction:
      'PRIMARY OUTPUT STYLE FOR THIS RUN: Analytical-leaning. Even Story & Lesson and Tactical Breakdown should lean harder into structural, mechanics-first reasoning than usual, while still keeping their own distinct format and target length from Rule 2.',
  },
  {
    id: 'punchy',
    label: 'Punchy Builder',
    description: 'Bias every variant toward short, aggressive, execution-focused language.',
    promptInstruction:
      'PRIMARY OUTPUT STYLE FOR THIS RUN: Punchy Builder-leaning. Even Strategic Insight and Story & Lesson should read more direct and aggressive than usual, while still keeping their own distinct format and target length from Rule 2.',
  },
  {
    id: 'short-x',
    label: 'Short X Post',
    // The hard cap below is applied mechanically in generateDrafts.js's
    // finalizeDrafts(), which exempts the long-form variants (Strategic
    // Insight, Story & Lesson) from any style's cap — forcing an 800-1,500
    // char LinkedIn post down to 200 chars would gut it, not shorten it.
    // Tactical Breakdown and both Angle Matrix takes are still capped.
    description: 'Hard-cap the short-form variant(s) at 200 characters — exempts Strategic Insight & Story & Lesson.',
    promptInstruction:
      'PRIMARY OUTPUT STYLE FOR THIS RUN: Short X Post. Tactical Breakdown must fit comfortably as a single X/Twitter post — hard cap it at 200 characters total, no exceptions, even if it means cutting supporting detail. Strategic Insight and Story & Lesson keep their own target lengths from Rule 2 — this style does not shorten those two.',
    maxChars: 200,
  },
];

const CUSTOM_STORAGE_KEY = 'engine1.customOutputStyles';

export function loadCustomStyles() {
  try {
    const raw = window.localStorage.getItem(CUSTOM_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeCustomStyles(styles) {
  try {
    window.localStorage.setItem(CUSTOM_STORAGE_KEY, JSON.stringify(styles));
  } catch {
    // Quota exceeded or private browsing — the preset just won't persist
    // past this session, which is a reasonable degrade rather than a crash.
  }
}

export function saveCustomStyle({ label, description, promptInstruction, maxChars }) {
  const trimmedLabel = (label || '').trim();
  if (!trimmedLabel) throw new Error('A preset needs a name.');

  const entry = {
    id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    label: trimmedLabel,
    description: (description || '').trim(),
    promptInstruction: (promptInstruction || '').trim() || undefined,
    maxChars: maxChars ? Number(maxChars) : undefined,
    custom: true,
  };

  writeCustomStyles([...loadCustomStyles(), entry]);
  return entry;
}

export function deleteCustomStyle(id) {
  writeCustomStyles(loadCustomStyles().filter((s) => s.id !== id));
}

export function getAllOutputStyles() {
  return [...BUILTIN_OUTPUT_STYLES, ...loadCustomStyles()];
}

export function getOutputStyle(id) {
  return getAllOutputStyles().find((s) => s.id === id) || BUILTIN_OUTPUT_STYLES[0];
}
