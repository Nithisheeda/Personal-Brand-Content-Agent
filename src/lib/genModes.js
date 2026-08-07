// Shared definition of the two generation modes' draft-object shapes.
// Each mode produces a differently-keyed drafts object — `keys` drives
// which DraftCards render (App.jsx) and which columns/sections a history
// entry needs (exportHistory.js); `labels` is the human-readable name for
// each key, used anywhere a mode's drafts get formatted for a person
// (HistoryDrawer "Copy", Markdown/plain-text export).
export const GEN_MODES = {
  standard: {
    keys: ['strategicInsight', 'tacticalBreakdown', 'storyLesson'],
    labels: { strategicInsight: 'Strategic Insight', tacticalBreakdown: 'Tactical Breakdown', storyLesson: 'Story & Lesson' },
  },
  angleMatrix: {
    keys: ['storyDriven', 'dataAnalytical', 'contrarianBold'],
    labels: { storyDriven: 'Story-Driven', dataAnalytical: 'Data/Analytical', contrarianBold: 'Contrarian/Bold' },
  },
};

export function getGenMode(mode) {
  return GEN_MODES[mode] || GEN_MODES.standard;
}

export function emptyDraftsFor(mode) {
  return Object.fromEntries(getGenMode(mode).keys.map((k) => [k, '']));
}
