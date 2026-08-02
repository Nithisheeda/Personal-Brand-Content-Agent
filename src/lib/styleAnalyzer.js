// Local heuristic fallback for the Writing Style Analyzer (PresetCreator.jsx)
// when there's no API key, or a live analysis call fails — measures cadence,
// sentence-length variance, and a couple of cheap vocabulary signals across
// the pasted samples, then composes them into a style-directive string the
// same shape a live analysis would produce (ready to drop straight into the
// preset's "Style directive" field).

function splitSentences(text) {
  return text
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function wordCount(str) {
  return str.trim() ? str.trim().split(/\s+/).length : 0;
}

function mean(nums) {
  return nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : 0;
}

function stddev(nums) {
  if (nums.length < 2) return 0;
  const m = mean(nums);
  return Math.sqrt(mean(nums.map((n) => (n - m) ** 2)));
}

export function analyzeWritingStyleMock(samples) {
  const clean = samples.map((s) => s.trim()).filter(Boolean);
  const combined = clean.join(' ');
  const sentences = clean.flatMap(splitSentences);
  const lengths = sentences.map(wordCount).filter((n) => n > 0);

  const avgLen = mean(lengths);
  const variance = stddev(lengths);

  const cadence =
    variance >= 6
      ? 'Mix short, punchy sentences (3-6 words) with longer explanatory ones — deliberate rhythm, not uniform length.'
      : avgLen <= 10
        ? 'Keep sentences short and direct throughout — most run under 10 words.'
        : 'Favor longer, fuller sentences that build an idea across several clauses before landing the point.';

  const questionRate = sentences.filter((s) => s.trim().endsWith('?')).length / (sentences.length || 1);
  const exclaimRate = sentences.filter((s) => s.trim().endsWith('!')).length / (sentences.length || 1);
  const firstPerson = /\b(I|I'm|I've|my|me)\b/i.test(combined);
  const contractions = /\b\w+'(t|re|ve|ll|d|s)\b/i.test(combined);

  const vocabBits = [];
  if (firstPerson) vocabBits.push('writes in first person');
  if (contractions) vocabBits.push('uses contractions freely (not formal)');
  else vocabBits.push('avoids contractions — reads more formal');
  if (questionRate > 0.15) vocabBits.push('opens or punctuates with rhetorical questions often');
  if (exclaimRate > 0.15) vocabBits.push('uses exclamation points for emphasis');

  const avgWordLen = mean(combined.split(/\s+/).filter(Boolean).map((w) => w.length));
  vocabBits.push(avgWordLen <= 4.6 ? 'sticks to plain, short words' : 'comfortable with denser, longer vocabulary');

  const directive = [
    `Match this writer's voice, extracted from ${clean.length} sample post${clean.length === 1 ? '' : 's'}:`,
    `Cadence: ${cadence}`,
    `Average sentence length: ~${Math.round(avgLen) || 0} words, variance ${variance >= 6 ? 'high' : variance >= 3 ? 'moderate' : 'low'}.`,
    `Vocabulary: ${vocabBits.join('; ')}.`,
  ].join(' ');

  return directive;
}
