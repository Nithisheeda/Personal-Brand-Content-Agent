// Local template-based fallback generator.
// Used when no Anthropic API key is configured, or when the live API call
// fails — extracts a core idea from the dropped knowledge and re-composes it
// through three distinct voice templates, shaped by the persona context.
// No network calls, so the app still works end-to-end without a key.

const URL_RE = /https?:\/\/\S+/gi;

function extractCoreIdea(raw) {
  const withoutUrls = raw.replace(URL_RE, '').trim();
  const sentences = withoutUrls
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const idea = sentences[0] || withoutUrls || raw.trim();
  const supporting = sentences.slice(1, 3);
  const hasLink = URL_RE.test(raw);

  return {
    idea: idea.replace(/\s+/g, ' ').trim(),
    supporting,
    hasLink,
  };
}

function truncate(str, max) {
  if (str.length <= max) return str;
  return str.slice(0, max - 1).trimEnd() + '…';
}

function titleCaseSnippet(str, max = 60) {
  const s = truncate(str, max);
  return s.charAt(0).toUpperCase() + s.slice(1);
}

// Best-effort local enforcement of a few common anti-pattern requests. The
// mock generator can't reason about arbitrary free-text rules the way the
// live AI can, but it can catch the couple of concrete, checkable ones.
function applyAntiPatterns(text, antiPatterns) {
  const rules = (antiPatterns || '').toLowerCase();
  let out = text;
  if (rules.includes('hashtag')) {
    out = out.replace(/\s?#\w+/g, '');
  }
  if (rules.includes('emoji')) {
    out = out.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '');
  }
  return out.trim();
}

export function generateAnalyticalTake(raw, persona) {
  const { idea, supporting } = extractCoreIdea(raw);
  const lines = [];
  lines.push(`Observation: ${titleCaseSnippet(idea, 140)}`);

  if (supporting.length) {
    lines.push('');
    lines.push('Why it matters:');
    supporting.slice(0, 2).forEach((s) => lines.push(`→ ${truncate(s, 100)}`));
  } else {
    lines.push('');
    lines.push('→ The pattern holds up under scrutiny — not a one-off.');
    lines.push('→ Second-order effect: it compounds faster than expected.');
  }

  lines.push('');
  lines.push(
    `Framework: isolate the variable, test the assumption, ship the finding.`
  );

  if (persona.interests.includes('AI/Technology')) {
    lines.push('Relevant to how we evaluate AI/tech bets right now.');
  }
  if (persona.interests.includes('Business Case Studies')) {
    lines.push('Worth a case-study writeup.');
  }
  if (persona.mentalModels?.length) {
    lines.push(`Lens: ${persona.mentalModels[0]}.`);
  }

  return lines.join('\n');
}

export function generatePhilosophicalTake(raw, persona) {
  const { idea, supporting } = extractCoreIdea(raw);
  const lines = [];

  lines.push(`${titleCaseSnippet(idea, 120)}`);
  lines.push('');
  lines.push(
    `There's a quieter truth underneath this: we optimize for what's measurable, and lose sight of what's meaningful.`
  );

  if (supporting.length) {
    lines.push('');
    lines.push(truncate(supporting[0], 150));
  }

  lines.push('');
  lines.push(
    `Maybe the real work isn't doing more — it's noticing what's already true.`
  );

  if (persona.interests.includes('Philosophy')) {
    lines.push('');
    lines.push('A small reframe. Sit with it.');
  }

  return lines.join('\n');
}

export function generatePunchyTake(raw, persona) {
  const { idea, supporting } = extractCoreIdea(raw);
  const lines = [];

  lines.push(`${titleCaseSnippet(idea, 90)}`);
  lines.push('');
  lines.push('Here\'s the move:');

  const points = supporting.length
    ? supporting.slice(0, 3)
    : ['Ship the smallest version today.', 'Get real feedback, not assumptions.', 'Iterate in public.'];

  points.forEach((p) => lines.push(`⚡ ${truncate(p, 80)}`));

  lines.push('');
  lines.push('Stop overthinking it. Build.');

  if (persona.interests.includes('AI/Technology')) {
    lines.push('#BuildInPublic #AI');
  }

  return lines.join('\n');
}

export function generateMockDrafts(raw, persona) {
  return {
    analytical: applyAntiPatterns(generateAnalyticalTake(raw, persona), persona.antiPatterns),
    philosophical: applyAntiPatterns(generatePhilosophicalTake(raw, persona), persona.antiPatterns),
    punchy: applyAntiPatterns(generatePunchyTake(raw, persona), persona.antiPatterns),
  };
}
