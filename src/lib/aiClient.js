import Anthropic from '@anthropic-ai/sdk';

const API_KEY = import.meta.env.VITE_ANTHROPIC_API_KEY;
const BASE_URL = import.meta.env.VITE_AI_BASE_URL || undefined;
const MODEL = import.meta.env.VITE_AI_MODEL || 'claude-opus-5';

export function isAiConfigured() {
  return Boolean(API_KEY);
}

let client = null;
function getClient() {
  if (!client) {
    client = new Anthropic({
      apiKey: API_KEY,
      baseURL: BASE_URL,
      dangerouslyAllowBrowser: true,
    });
  }
  return client;
}

const DRAFT_SCHEMA = {
  type: 'object',
  properties: {
    analytical: { type: 'string' },
    philosophical: { type: 'string' },
    punchy: { type: 'string' },
  },
  required: ['analytical', 'philosophical', 'punchy'],
  additionalProperties: false,
};

function buildSystemPrompt(persona) {
  const antiPatterns = persona.antiPatterns?.trim();

  return `You are a ghostwriter for one specific person's personal brand on X/LinkedIn. Never break character, never mention that you are an AI.

PERSONA (write as this person, in first person):
- Emotional intelligence: high — notices the human stakes behind facts, never condescending, never preachy.
- Core interests & topics: ${persona.interests.join(', ') || 'none declared — infer from the source material'}
- Voice & tone drivers: ${persona.tones.join(', ') || 'none declared — default to concise and analytical'}
- Mental models / beliefs this person reasons through: ${persona.mentalModels.join(', ') || 'none declared'}

TASK: Given a piece of dropped knowledge (a link, a raw thought, a quote, or case notes), produce THREE distinct posts from the same source material. Each must sound like a different facet of the same person's voice, not three different people:

1. "analytical" — The Analytical Take: factual, structured, case-study perspective. State the observation, then the mechanism or evidence, then the implication. No hedging, no throat-clearing. Reads like a sharp LinkedIn post from someone who thinks in frameworks.
2. "philosophical" — The Philosophical Take: deep, reflective, human-centric. Slow down, name the tension or irony underneath the surface-level fact, connect it to how people actually live or think. Understated, not preachy — earn the insight, don't announce it.
3. "punchy" — The Punchy Builder Take: direct, bold, action-oriented. Short lines. Tech/builder energy. Ends with a concrete takeaway or call to action, not a platitude.

RULES:
- Each draft must be able to stand alone as a finished post — no placeholders, no "[insert X here]".
- Target roughly 200–500 characters each so they fit comfortably within X's 280-character-aware editing flow (the user will trim further) — err toward shorter and punchier rather than longer.
- Do not repeat the same opening line or sentence structure across all three drafts — they should feel like different people would never confuse them for each other, even though they share a source.
- No hashtag spam — at most one or two hashtags, only in the punchy take, only if they add real discoverability.
- No emoji unless the source material is itself playful.
- Never fabricate facts, statistics, or quotes that are not present in or reasonably inferable from the dropped knowledge.
- Use plain straight quotes (' and ") and standard ASCII punctuation — no smart/curly quotes.
${antiPatterns ? `- HARD CONSTRAINTS from the user, never violate these: ${antiPatterns}` : ''}

Respond only with the three drafts in the required structured format.`;
}

function buildUserPrompt(segments) {
  const lines = segments.map((s) => {
    const label = s.type === 'link' ? 'LINK' : s.type === 'voice' ? 'VOICE NOTE (transcribed)' : 'NOTE';
    return `[${label}]\n${s.value}`;
  });
  return `Dropped knowledge:\n\n${lines.join('\n\n')}`;
}

// Calls the live Anthropic API and returns { analytical, philosophical, punchy }.
// Throws on any failure — callers are expected to fall back to mock templates.
export async function generateDraftsWithAI(segments, persona) {
  const anthropic = getClient();

  const response = await anthropic.messages.create({
    model: MODEL,
    max_tokens: 2048,
    thinking: { type: 'disabled' },
    output_config: {
      effort: 'medium',
      format: { type: 'json_schema', schema: DRAFT_SCHEMA },
    },
    system: buildSystemPrompt(persona),
    messages: [{ role: 'user', content: buildUserPrompt(segments) }],
  });

  if (response.stop_reason === 'refusal') {
    throw new Error('The model declined to generate drafts for this input.');
  }

  const textBlock = response.content.find((b) => b.type === 'text');
  if (!textBlock) throw new Error('No text content returned from the model.');

  const parsed = JSON.parse(textBlock.text);
  if (!parsed.analytical || !parsed.philosophical || !parsed.punchy) {
    throw new Error('Model response was missing one or more drafts.');
  }
  return parsed;
}
