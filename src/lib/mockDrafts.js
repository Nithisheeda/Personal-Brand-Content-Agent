// Local template-based fallback generator.
// Used when no Anthropic API key is configured, or when the live API call
// fails — extracts a core idea from the dropped knowledge and re-composes it
// through three distinct voice templates, shaped by the persona context.
// No network calls, so the app still works end-to-end without a key.
//
// This is a regex/template engine, not a language model — it can't reason
// about the source the way the live AI can. It still applies the same
// house rules directionally: skip meta/definitional openers in favor of a
// hook-style line and keep each take's own analytical angle, so a fallback
// draft doesn't read like the exact "Wikipedia summary" pattern the live
// prompt explicitly forbids. (Banned-language stripping is applied once,
// uniformly for both the AI and mock paths, by generateDrafts.js.)
//
// The output-style quick-switcher (src/lib/outputStyles.js) can't really
// reweight this engine's *reasoning* the way it reweights the live AI's —
// there's no reasoning here to reweight. A mechanical constraint like
// "Short X Post"'s character cap is applied uniformly afterward by
// generateDrafts.js's finalizeDrafts(), not duplicated here.

const URL_RE = /https?:\/\/\S+/gi;

// Sentences that are pure meta-commentary about the source ("in this
// article...") or the source restating a source ("this piece explores...")
// carry zero information — never worth leading a draft with.
const FILLER_OPENER_RE =
  /^(in this (article|post|piece|video)|this (article|post|piece|video) (discusses|explores|explains|covers))/i;

// "X is a Y that/which does Z" — the canonical dictionary-style definition
// opener. Captures the subject and predicate so it can be reframed as a
// hook instead of echoed verbatim.
const DEFINITIONAL_RE = /^(.{2,60}?)\s+(?:is|are|was|were)\s+((?:a|an|the)\s+.{3,120}?)\.?$/i;

function extractCoreIdea(raw) {
  const withoutUrls = raw.replace(URL_RE, '').trim();
  const sentences = withoutUrls
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .filter((s) => !FILLER_OPENER_RE.test(s));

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

// If the idea is a flat definition ("Bitchat is a messaging app that..."),
// reframe it as a hook per the take's analytical angle instead of echoing
// the definition — that exact pattern is banned as an opener. Non-
// definitional ideas (already a thesis, a stat, a quote) pass through
// untouched, since the user's own phrasing is usually already the hook.
function hookifyForTake(idea, take) {
  const match = idea.match(DEFINITIONAL_RE);
  if (!match) return truncate(idea, 150);

  const subject = match[1].trim();
  const predicate = truncate(match[2].trim().replace(/\.$/, ''), 70).toLowerCase();

  if (take === 'strategicInsight') {
    return `${subject} being ${predicate} is the least interesting fact here — the structure underneath it is what forces the outcome.`;
  }
  if (take === 'storyLesson') {
    return `Picture the moment ${subject} stopped being just "${predicate}" and became the decision that actually cost me something.`;
  }
  if (take === 'tacticalBreakdown') {
    return `Forget that ${subject} is ${predicate}. The only question that matters: can you ship with it today.`;
  }
  if (take === 'story') {
    return `Picture the moment ${subject} stopped being just "${predicate}" and started being the reason everything downstream changed.`;
  }
  if (take === 'data') {
    return `Strip the framing: ${subject} being ${predicate} is a data point, not a verdict. Here's what the evidence underneath it actually supports.`;
  }
  if (take === 'contrarian') {
    return `Everyone's calling ${subject} "${predicate}." That consensus is exactly why it's worth betting against.`;
  }
  return `${subject} being ${predicate} is not the interesting part — what it forces downstream is.`;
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

// Primary mode: three platform-native formats (not three analytical
// lenses — that's Angle Matrix mode, below). Target lengths are
// approximate, best-effort — this is a template engine, not a model that
// can reliably hit an exact character count, but the structure/point
// count per variant is tuned to land roughly in each format's range:
// Strategic Insight ~800-1,500 chars, Tactical Breakdown ~200-400,
// Story & Lesson ~400-700.

export function generateStrategicInsightTake(raw, persona) {
  const { idea, supporting } = extractCoreIdea(raw);
  const lines = [];

  lines.push(hookifyForTake(idea, 'strategicInsight'));
  lines.push('');
  lines.push("Here's the problem underneath it, and why the obvious fix doesn't hold:");

  if (supporting.length) {
    supporting.slice(0, 3).forEach((s) => lines.push(`→ ${truncate(s, 140)}`));
  } else {
    lines.push('→ The incentive structure holds up under scrutiny — not a one-off.');
    lines.push('→ Second-order effect: it compounds faster than the headline suggests.');
    lines.push('→ Most teams optimize for the wrong layer of the problem first.');
  }

  lines.push('');
  lines.push(
    'The unit economics decide who this actually works for — and most of the discourse around it skips straight past that to the headline.'
  );

  if (persona.interests.includes('Business Case Studies')) {
    lines.push('');
    lines.push('Worth tracking as a case study, not a headline.');
  }
  if (persona.mentalModels?.length) {
    lines.push('');
    lines.push(
      `Running this through ${persona.mentalModels[0].toLowerCase()}, the same pattern shows up every time this kind of shift happens.`
    );
  }

  lines.push('');
  lines.push('How is your team actually handling this trade-off in production?');

  return lines.join('\n');
}

export function generateTacticalBreakdownTake(raw, persona) {
  const { idea, supporting } = extractCoreIdea(raw);
  const lines = [];

  lines.push(hookifyForTake(idea, 'tacticalBreakdown'));
  lines.push('');
  lines.push("What this means if you're building:");

  const points = supporting.length
    ? supporting.slice(0, 3).map((s) => truncate(s, 60))
    : ['Utility beats hype every time reality shows up.', 'Ship the smallest working version today.', 'Get real usage data, not opinions.'];

  points.forEach((p) => lines.push(`→ ${p}`));

  lines.push('');
  lines.push('Ship it. Let the market argue back.');

  if (persona.interests.includes('AI/Technology')) {
    lines.push('#BuildInPublic');
  }

  return lines.join('\n');
}

export function generateStoryLessonTake(raw, persona) {
  const { idea, supporting } = extractCoreIdea(raw);
  const lines = [];

  lines.push(hookifyForTake(idea, 'storyLesson'));
  lines.push('');
  lines.push("I didn't expect that going in — the plan looked clean on paper, and then reality asked a different question.");

  if (supporting.length) {
    lines.push('');
    lines.push(truncate(supporting[0], 180));
  }

  lines.push('');
  lines.push("The lesson wasn't the technical fix. It was noticing how long I'd been solving the wrong layer of the problem.");

  if (persona.interests.includes('Philosophy')) {
    lines.push('');
    lines.push('Every project has one of these moments hiding in it. This was ours.');
  }

  return lines.join('\n');
}

// Angle Matrix mode: the same core idea filtered through three
// psychological approaches to persuasion instead of three analytical
// lenses — narrative, evidence, and contrarian stance.
export function generateStoryDrivenTake(raw, persona) {
  const { idea, supporting } = extractCoreIdea(raw);
  const lines = [];

  lines.push(hookifyForTake(idea, 'story'));
  lines.push('');
  lines.push("Zoom out for a second — this is the kind of moment that only looks obvious in hindsight.");

  if (supporting.length) {
    lines.push('');
    lines.push(truncate(supporting[0], 150));
  }

  lines.push('');
  lines.push("The people living through it rarely called it a turning point at the time. That part only shows up later.");

  if (persona.interests.includes('Philosophy')) {
    lines.push('');
    lines.push('Every era has a version of this story. This is ours.');
  }

  return lines.join('\n');
}

export function generateDataAnalyticalTake(raw, persona) {
  const { idea, supporting } = extractCoreIdea(raw);
  const lines = [];

  lines.push(hookifyForTake(idea, 'data'));
  lines.push('');
  lines.push('What the evidence actually supports:');

  if (supporting.length) {
    supporting.slice(0, 2).forEach((s) => lines.push(`→ ${truncate(s, 100)}`));
  } else {
    lines.push('→ The base rate here matters more than the headline number.');
    lines.push('→ Correlation and causation are doing very different jobs in this story.');
  }

  lines.push('');
  lines.push("Until there's a controlled comparison, treat the conclusion as provisional.");

  if (persona.mentalModels?.length) {
    lines.push(`Running this through ${persona.mentalModels[0].toLowerCase()}.`);
  }

  return lines.join('\n');
}

export function generateContrarianBoldTake(raw, persona) {
  const { idea, supporting } = extractCoreIdea(raw);
  const lines = [];

  lines.push(hookifyForTake(idea, 'contrarian'));
  lines.push('');
  lines.push('Say the unpopular version out loud:');

  const points = supporting.length
    ? supporting.slice(0, 2).map((s) => truncate(s, 90))
    : ['The consensus take optimizes for being agreeable, not for being right.', 'Being early and being wrong look identical for the first six months.'];

  points.forEach((p) => lines.push(`⚡ ${p}`));

  lines.push('');
  lines.push('Bet against the room. Check back in a year.');

  if (persona.interests.includes('AI/Technology')) {
    lines.push('#BuildInPublic');
  }

  return lines.join('\n');
}

// Output-style character caps are applied once, uniformly, by
// generateDrafts.js's finalizeDrafts() (which is exemption-aware — see
// CAP_EXEMPT_KEYS there) — no need to duplicate that logic here, this
// only handles what the mock engine alone is responsible for.
export function generateAngleMatrixMock(raw, persona) {
  const finalize = (text) => applyAntiPatterns(text, persona.antiPatterns);

  return {
    storyDriven: finalize(generateStoryDrivenTake(raw, persona)),
    dataAnalytical: finalize(generateDataAnalyticalTake(raw, persona)),
    contrarianBold: finalize(generateContrarianBoldTake(raw, persona)),
  };
}

export function generateMockDrafts(raw, persona) {
  const finalize = (text) => applyAntiPatterns(text, persona.antiPatterns);

  return {
    strategicInsight: finalize(generateStrategicInsightTake(raw, persona)),
    tacticalBreakdown: finalize(generateTacticalBreakdownTake(raw, persona)),
    storyLesson: finalize(generateStoryLessonTake(raw, persona)),
  };
}

// Fallback for the inline fine-tuner chips when there's no reasoning
// engine behind them — mechanical heuristics standing in for what the
// live AI does with actual understanding of the text.
export function refineDraftMock(text, modifierId) {
  if (modifierId === 'shorter') {
    const target = Math.max(60, Math.round(text.length * 0.6));
    return truncate(text, target);
  }

  if (modifierId === 'punchier') {
    // Keep only the first sentence of each paragraph — a crude proxy for
    // "cut the hedging," the one thing a template engine can do reliably.
    return text
      .split('\n\n')
      .map((para) => (para.split(/(?<=[.!?])\s/)[0] || para).trim())
      .filter(Boolean)
      .join('\n\n');
  }

  if (modifierId === 'data-point') {
    // Can't fabricate a real stat responsibly without reasoning over the
    // source — say so plainly rather than inventing one.
    return `${text}\n\n(Add a real stat here — mock mode can't infer one from the source.)`;
  }

  return text;
}

// Fallback for the Hook & CTA Alternative Matrix when there's no reasoning
// engine behind it — three generic, template-shaped rewrites of the
// opening or closing block, distinct from each other and from the
// original, without inventing any facts.
export function generateAlternativesMock(text, kind) {
  const blocks = text.split(/\n\n+/);
  const block = (kind === 'hook' ? blocks[0] : blocks[blocks.length - 1]) || text;
  const compact = block.replace(/\s+/g, ' ').trim();
  const short = truncate(compact, 90);
  const shortLower = short.replace(/[.?!]$/, '').toLowerCase();

  if (kind === 'hook') {
    return [
      `Here's the part most people skip past: ${short}`,
      `${short} That's the headline. It's not the interesting part.`,
      `What if ${shortLower} isn't the story — what it forces next is?`,
    ];
  }

  return [
    'The teams that move first on this set the terms for everyone else.',
    "Worth watching where this goes over the next two quarters, not just this news cycle.",
    "This is the kind of shift that looks small right up until it isn't.",
  ];
}

// Fallback for the Smart Repurposing Engine ("Unpack into Thread") when
// there's no reasoning engine behind it — mechanically atomizes the draft
// into 3-5 tweet-length posts by packing sentences up to a soft budget,
// then merging/splitting to land in the required range. Not as coherent as
// a live rewrite (no per-post hooks), but every post stays under the hard
// cap and the original draft is never touched.
export function generateThreadMock(text) {
  const sentences = text
    .split(/\n+/)
    .flatMap((line) => line.split(/(?<=[.!?])\s+/))
    .map((s) => s.trim())
    .filter(Boolean);

  const posts = [];
  let current = '';
  for (const sentence of sentences) {
    const candidate = current ? `${current} ${sentence}` : sentence;
    if (candidate.length > 250 && current) {
      posts.push(current);
      current = sentence;
    } else {
      current = candidate;
    }
  }
  if (current) posts.push(current);
  if (!posts.length) posts.push(text);

  // Too many posts: merge the tail into the last one, truncating if needed.
  while (posts.length > 5) {
    const last = posts.pop();
    posts[posts.length - 1] = truncate(`${posts[posts.length - 1]} ${last}`, 270);
  }

  // Too few posts: split the longest one in two. Prefer splitting at a
  // sentence boundary near its midpoint — cutting mid-sentence (a raw word
  // split) reads broken, so that's only a last resort for a post that's
  // genuinely one long sentence.
  while (posts.length < 3 && posts.some((p) => p.split(' ').length > 6)) {
    const idx = posts.reduce((maxI, p, i) => (p.length > posts[maxI].length ? i : maxI), 0);
    const target = posts[idx];
    const innerSentences = target.split(/(?<=[.!?])\s+/).filter(Boolean);

    if (innerSentences.length > 1) {
      let bestCut = 1;
      let bestDiff = Infinity;
      let acc = 0;
      for (let i = 0; i < innerSentences.length - 1; i++) {
        acc += innerSentences[i].length;
        const diff = Math.abs(acc - target.length / 2);
        if (diff < bestDiff) {
          bestDiff = diff;
          bestCut = i + 1;
        }
      }
      const first = innerSentences.slice(0, bestCut).join(' ');
      const second = innerSentences.slice(bestCut).join(' ');
      posts.splice(idx, 1, first, second);
    } else {
      const words = target.split(' ');
      const mid = Math.ceil(words.length / 2);
      const first = words.slice(0, mid).join(' ');
      const second = words.slice(mid).join(' ');
      posts.splice(idx, 1, first, second);
    }
  }

  return posts;
}

// Fallback for the Visual Asset & Graphic Prompt Generator when there's no
// reasoning engine behind it — a templated, high-concept visual prompt
// built around the draft's opening hook, generic enough to still be usable
// in Midjourney/DALL-E/Canva without hallucinating specifics the mock
// engine can't reason about.
export function generateImagePromptMock(text) {
  const firstBlock = (text.split(/\n\n+/)[0] || text).replace(/\s+/g, ' ').trim();
  const short = truncate(firstBlock, 140);

  return `A high-concept editorial illustration visualizing this idea: "${short}" — minimalist composition, single bold focal metaphor, generous negative space, muted indigo-and-charcoal palette, soft studio lighting, no text or logos in frame. Style reference: modern tech-editorial cover art, in the spirit of a Bloomberg Businessweek or MIT Technology Review illustration. Square or 16:9 crop, clean enough to work as a LinkedIn/X header graphic or Canva template background.`;
}

// Fallback for the Persona Starter when there's no reasoning engine —
// splits the user's own answers into tags. It only reuses their words, it
// never invents interests or rules they didn't state.
function splitPhrases(text) {
  return (text || '')
    .split(/,|;|\n|\band\b|\bor\b/i)
    .map((s) => s.trim().replace(/^(e\.g\.|eg|like)\s+/i, '').replace(/[."']+$/g, ''))
    .filter((s) => s.length > 2)
    .map((s) => truncate(s, 40));
}

export function generatePersonaMock(answers) {
  const interests = [...new Set([...splitPhrases(answers.build), ...splitPhrases(answers.audience)])].slice(0, 6);
  const tones = answers.tones?.length ? answers.tones : ['Plain-spoken'];
  const mentalModels = answers.rule?.trim() ? [truncate(answers.rule.trim().replace(/[.]+$/, ''), 60)] : [];
  const antiPatterns = splitPhrases(answers.annoyances)
    .map((p) => (/^no\b/i.test(p) ? p : `no ${p.charAt(0).toLowerCase()}${p.slice(1)}`))
    .join(', ');
  return { interests, tones, mentalModels, antiPatterns };
}
