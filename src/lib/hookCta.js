// Splits a draft into paragraph blocks so a hook/CTA swap can replace just
// the opening or closing block in place, leaving the body untouched — the
// same "opening hook line" / "closing line" concept the system prompt
// (aiClient.js RULE 1) already writes every draft around.

function splitBlocks(text) {
  return text.split(/\n\n+/);
}

export function getHookBlock(text) {
  return splitBlocks(text)[0] || '';
}

export function getCtaBlock(text) {
  const blocks = splitBlocks(text);
  return blocks[blocks.length - 1] || '';
}

export function replaceHook(text, newHook) {
  const blocks = splitBlocks(text);
  blocks[0] = newHook;
  return blocks.join('\n\n');
}

export function replaceCta(text, newCta) {
  const blocks = splitBlocks(text);
  blocks[blocks.length - 1] = newCta;
  return blocks.join('\n\n');
}
