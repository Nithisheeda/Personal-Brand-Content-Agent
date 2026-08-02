// Batch-export a list of history entries as Markdown, plain text, or CSV,
// and trigger a browser download. Pure client-side — no server involved.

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

export function toMarkdown(entries) {
  return entries
    .map((e) => {
      const date = new Date(e.timestamp).toLocaleString();
      const style = styleLabel(e);
      return [
        `## ${e.topicPreview || '(empty input)'}`,
        `_${date} · ${sourceLabel(e)}${style ? ` · ${style}` : ''}_`,
        '',
        '**Analytical Take**',
        '',
        e.drafts?.analytical || '',
        '',
        '**Philosophical Take**',
        '',
        e.drafts?.philosophical || '',
        '',
        '**Punchy Builder Take**',
        '',
        e.drafts?.punchy || '',
      ].join('\n');
    })
    .join('\n\n---\n\n');
}

export function toPlainText(entries) {
  return entries
    .map((e) => {
      const date = new Date(e.timestamp).toLocaleString();
      const style = styleLabel(e);
      return [
        e.topicPreview || '(empty input)',
        `${date} - ${sourceLabel(e)}${style ? ` - ${style}` : ''}`,
        '',
        'ANALYTICAL TAKE',
        e.drafts?.analytical || '',
        '',
        'PHILOSOPHICAL TAKE',
        e.drafts?.philosophical || '',
        '',
        'PUNCHY BUILDER TAKE',
        e.drafts?.punchy || '',
      ].join('\n');
    })
    .join(`\n\n${'='.repeat(40)}\n\n`);
}

export function toCsv(entries) {
  const header = ['Timestamp', 'Topic', 'Source', 'Output Style', 'Analytical', 'Philosophical', 'Punchy Builder'];
  const rows = entries.map((e) => [
    new Date(e.timestamp).toISOString(),
    e.topicPreview || '',
    sourceLabel(e),
    e.outputStyle || 'balanced',
    e.drafts?.analytical || '',
    e.drafts?.philosophical || '',
    e.drafts?.punchy || '',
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
