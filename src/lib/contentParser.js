// Classifies dropped input into typed segments so the UI and the prompt
// builder can tell links, raw notes, and voice-transcribed notes apart
// instead of treating everything as one undifferentiated blob.

const URL_RE = /^https?:\/\/\S+$/i;

// Voice-to-text engines rarely emit punctuation/casing, so a chunk that's
// long, lowercase-only, and punctuation-free is a reasonable heuristic for
// "this came from dictation" when the user hasn't tagged it explicitly.
function looksLikeVoiceTranscript(chunk) {
  if (chunk.length < 40) return false;
  const hasSentencePunctuation = /[.!?]/.test(chunk);
  const hasUppercase = /[A-Z]/.test(chunk);
  return !hasSentencePunctuation && !hasUppercase;
}

export function classifyChunk(chunk, explicitMode) {
  const trimmed = chunk.trim();
  if (explicitMode === 'link' || URL_RE.test(trimmed)) return 'link';
  if (explicitMode === 'voice') return 'voice';
  if (explicitMode === 'text') return 'text';
  return looksLikeVoiceTranscript(trimmed) ? 'voice' : 'text';
}

export function parseInput(raw, explicitMode = 'auto') {
  const chunks = raw
    .split(/\n{2,}|\n(?=https?:\/\/)/)
    .map((c) => c.trim())
    .filter(Boolean);

  const segments = chunks.map((chunk) => ({
    type: classifyChunk(chunk, explicitMode === 'auto' ? undefined : explicitMode),
    value: chunk,
  }));

  const counts = segments.reduce(
    (acc, s) => {
      acc[s.type] += 1;
      return acc;
    },
    { text: 0, link: 0, voice: 0 }
  );

  return { segments, counts };
}

export function summarizeCounts(counts) {
  const parts = [];
  if (counts.link) parts.push(`${counts.link} link${counts.link > 1 ? 's' : ''}`);
  if (counts.voice) parts.push(`${counts.voice} voice note${counts.voice > 1 ? 's' : ''}`);
  if (counts.text) parts.push(`${counts.text} note${counts.text > 1 ? 's' : ''}`);
  return parts.join(' · ');
}
