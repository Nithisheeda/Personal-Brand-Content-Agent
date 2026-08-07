// Batch-export a list of history entries as Markdown, plain text, or CSV,
// and trigger a browser download. Pure client-side — no server involved.
//
// A history entry's `drafts` object is shaped differently depending on
// which mode produced it (see genModes.js) — a plain hardcoded set of
// column/section names would silently go blank for whichever mode isn't
// the one it was written for (an entry.genMode entries never even have
// those keys). Every format below resolves each entry's own mode first.

import { getGenMode } from './genModes.js';

function escapeCsvField(value) {
  const str = String(value ?? '');
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function styleLabel(entry) {
  return entry.outputStyle && entry.outputStyle !== 'balanced' ? entry.outputStyle : null;
}

function sourceLabel(entry) {
  return entry.source === 'ai' ? 'Live AI' : 'Mock';
}

// [{ label, text }, ...] for whichever mode actually produced this entry.
function draftSections(entry) {
  const mode = getGenMode(entry.genMode);
  return mode.keys.map((key) => ({ label: mode.labels[key], text: entry.drafts?.[key] || '' }));
}

export function toMarkdown(entries) {
  return entries
    .map((e) => {
      const date = new Date(e.timestamp).toLocaleString();
      const style = styleLabel(e);
      const header = [
        `## ${e.topicPreview || '(empty input)'}`,
        `_${date} · ${sourceLabel(e)}${style ? ` · ${style}` : ''}_`,
      ].join('\n');
      const sections = draftSections(e)
        .map((s) => `**${s.label}**\n\n${s.text}`)
        .join('\n\n');
      return `${header}\n\n${sections}`;
    })
    .join('\n\n---\n\n');
}

export function toPlainText(entries) {
  return entries
    .map((e) => {
      const date = new Date(e.timestamp).toLocaleString();
      const style = styleLabel(e);
      const header = [e.topicPreview || '(empty input)', `${date} - ${sourceLabel(e)}${style ? ` - ${style}` : ''}`].join('\n');
      const sections = draftSections(e)
        .map((s) => `${s.label.toUpperCase()}\n${s.text}`)
        .join('\n\n');
      return `${header}\n\n${sections}`;
    })
    .join(`\n\n${'='.repeat(40)}\n\n`);
}

// CSV needs one fixed header row across all entries, but different rows
// can come from different modes — so every possible draft column from
// both modes is included; whichever mode didn't produce a given row just
// leaves those cells blank, rather than losing data for one mode or the
// other in a mixed-history export.
export function toCsv(entries) {
  const header = [
    'Timestamp',
    'Topic',
    'Source',
    'Output Style',
    'Mode',
    'Strategic Insight',
    'Tactical Breakdown',
    'Story & Lesson',
    'Story-Driven',
    'Data/Analytical',
    'Contrarian/Bold',
  ];
  const rows = entries.map((e) => [
    new Date(e.timestamp).toISOString(),
    e.topicPreview || '',
    sourceLabel(e),
    e.outputStyle || 'balanced',
    e.genMode || 'standard',
    e.drafts?.strategicInsight || '',
    e.drafts?.tacticalBreakdown || '',
    e.drafts?.storyLesson || '',
    e.drafts?.storyDriven || '',
    e.drafts?.dataAnalytical || '',
    e.drafts?.contrarianBold || '',
  ]);
  return [header, ...rows].map((row) => row.map(escapeCsvField).join(',')).join('\r\n');
}

function downloadTextFile(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

const FORMATS = {
  md: { build: toMarkdown, ext: 'md', mime: 'text/markdown;charset=utf-8' },
  txt: { build: toPlainText, ext: 'txt', mime: 'text/plain;charset=utf-8' },
  csv: { build: toCsv, ext: 'csv', mime: 'text/csv;charset=utf-8' },
};

// format is one of 'md' | 'txt' | 'csv'. Returns false if there was
// nothing to export (caller should skip the download-triggered toast).
export function exportHistory(entries, format) {
  const spec = FORMATS[format];
  if (!spec || entries.length === 0) return false;

  const stamp = new Date().toISOString().slice(0, 10);
  downloadTextFile(`engine1-history-${stamp}.${spec.ext}`, spec.build(entries), spec.mime);
  return true;
}
