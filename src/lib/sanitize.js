// Cleans generated text before it hits the UI: decodes literal `\uXXXX`
// escape sequences that sometimes survive JSON round-tripping, and
// normalizes "smart" Unicode punctuation to plain ASCII equivalents so
// drafts render (and copy-paste) predictably everywhere.

const UNICODE_ESCAPE_RE = /\\u([0-9a-fA-F]{4})/g;

function decodeEscapedUnicode(str) {
  return str.replace(UNICODE_ESCAPE_RE, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
}

const SMART_CHAR_MAP = {
  '‘': "'", // left single quote
  '’': "'", // right single quote / apostrophe
  '‚': "'", // single low-9 quote
  '‛': "'", // single high-reversed-9 quote
  '“': '"', // left double quote
  '”': '"', // right double quote
  '„': '"', // double low-9 quote
  '‟': '"', // double high-reversed-9 quote
  '–': '-', // en dash
  '—': '--', // em dash
  '…': '...', // ellipsis
  ' ': ' ', // non-breaking space
};

const SMART_CHAR_RE = new RegExp(`[${Object.keys(SMART_CHAR_MAP).join('')}]`, 'g');

function normalizeSmartChars(str) {
  return str.replace(SMART_CHAR_RE, (char) => SMART_CHAR_MAP[char] ?? char);
}

export function sanitizeText(input) {
  if (typeof input !== 'string') return input;
  return normalizeSmartChars(decodeEscapedUnicode(input)).trim();
}

export function sanitizeDrafts(drafts) {
  const clean = {};
  for (const key of Object.keys(drafts)) {
    clean[key] = sanitizeText(drafts[key]);
  }
  return clean;
}
