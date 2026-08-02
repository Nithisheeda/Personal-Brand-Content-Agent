// One-tap inline modifiers for the fine-tuner chip bar on each draft card.
// Each sends a single-draft iteration request (not a full regeneration) —
// see refineDraft() in generateDrafts.js.

export const DRAFT_MODIFIERS = [
  {
    id: 'shorter',
    label: 'Make Shorter',
    instruction:
      'Cut this down significantly — aim for roughly 60% of the current length. Remove the least essential sentence(s) first. Keep the opening hook and the core insight fully intact.',
  },
  {
    id: 'punchier',
    label: 'Punchier',
    instruction:
      'Rewrite with shorter, more aggressive sentences and stronger verbs. Sharpen the hook. Keep the same core claim and roughly the same length — this is a tone rewrite, not a cut.',
  },
  {
    id: 'data-point',
    label: 'Add Data Point',
    instruction:
      'Strengthen this draft by adding one concrete, plausible data point, statistic, or specific example that supports the core claim — it must be clearly inferable from the original source context, never wildly fabricated. If no reasonable data point can be added without fabricating specifics, instead sharpen the existing claim with more precision.',
  },
];

export function getDraftModifier(id) {
  return DRAFT_MODIFIERS.find((m) => m.id === id);
}
