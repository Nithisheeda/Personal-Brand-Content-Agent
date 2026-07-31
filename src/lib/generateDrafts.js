import { parseInput } from './contentParser.js';
import { generateMockDrafts } from './mockDrafts.js';
import { generateDraftsWithAI, isAiConfigured } from './aiClient.js';

// Orchestrates draft generation: tries the live Anthropic API when a key is
// configured, and falls back to local mock templates on missing config or
// any failure (network, refusal, parse error) so the app never dead-ends.
export async function generateDrafts(raw, persona, inputMode = 'auto') {
  const { segments } = parseInput(raw, inputMode);

  if (!isAiConfigured()) {
    return { drafts: generateMockDrafts(raw, persona), source: 'mock' };
  }

  try {
    const drafts = await generateDraftsWithAI(segments, persona);
    return { drafts, source: 'ai' };
  } catch (err) {
    console.warn('Live AI generation failed, falling back to mock templates:', err);
    return {
      drafts: generateMockDrafts(raw, persona),
      source: 'mock',
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
