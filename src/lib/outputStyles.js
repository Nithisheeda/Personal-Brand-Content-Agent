// Shared "primary output style" presets for the header quick-switcher.
// Selecting one doesn't change *which* drafts get generated — all three
// takes still come back — it re-weights how they're written: the AI path
// gets an extra instruction block in the system prompt, the mock path
// applies whatever mechanical constraint it can actually enforce (e.g. a
// hard character cap).

export const OUTPUT_STYLES = [
  {
    id: 'balanced',
    label: 'Balanced',
    description: 'All three takes get equal weight — the default.',
  },
  {
    id: 'analytical',
    label: 'Analytical',
    description: 'Bias every draft toward structural, mechanics-first reasoning.',
    promptInstruction:
      'PRIMARY OUTPUT STYLE FOR THIS RUN: Analytical-leaning. Even the philosophical and punchy drafts should lean harder into structural, mechanics-first reasoning than usual, while still keeping their own distinct angle from Rule 3.',
  },
  {
    id: 'punchy',
    label: 'Punchy Builder',
    description: 'Bias every draft toward short, aggressive, execution-focused language.',
    promptInstruction:
      'PRIMARY OUTPUT STYLE FOR THIS RUN: Punchy Builder-leaning. Even the analytical and philosophical drafts should read shorter and more aggressive than usual, while still keeping their own distinct angle from Rule 3.',
  },
  {
    id: 'short-x',
    label: 'Short X Post',
    description: 'Hard-cap every draft at 200 characters for guaranteed single-post fit.',
    promptInstruction:
      'PRIMARY OUTPUT STYLE FOR THIS RUN: Short X Post. Every draft must fit comfortably as a single X/Twitter post — hard cap each draft at 200 characters total, no exceptions, even if it means cutting supporting detail.',
    maxChars: 200,
  },
];

export function getOutputStyle(id) {
  return OUTPUT_STYLES.find((s) => s.id === id) || OUTPUT_STYLES[0];
}
