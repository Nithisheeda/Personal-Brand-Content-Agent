# Personal Brand Content Agent (Engine 1) — V0.3 Studio

A dark-mode React + Vite + Tailwind app that turns dropped knowledge (links, raw
thoughts, quotes, case notes, voice notes) into three distinct post drafts —
Analytical, Philosophical, and Punchy Builder — through an editable approval
bench with an X/Twitter character counter and copy-to-clipboard.

The UI is a single-screen "Studio" layout: Persona Presets + Drop Zone on the
left, the three draft cards stacked on the right, sized to fit a normal
desktop viewport without page scrolling.

## Setup

```bash
npm install
cp .env.example .env   # optional — see below
npm run dev
```

## Live AI generation (optional)

By default the app runs entirely on local mock templates — no network calls,
no API key required. To generate real drafts via Claude, set an API key:

```bash
# .env
VITE_ANTHROPIC_API_KEY=sk-ant-...
```

Optional overrides:

- `VITE_AI_MODEL` — defaults to `claude-opus-5`.
- `VITE_AI_BASE_URL` — point at an Anthropic-API-compatible endpoint (e.g. a
  self-hosted proxy) instead of `https://api.anthropic.com`.

If the key is missing, or a live request fails for any reason (network,
refusal, rate limit), the app falls back to the mock generator automatically
and flags the result as "Mock templates" in the UI.

**Note:** the API key is used client-side (`dangerouslyAllowBrowser: true`)
since this is a personal, single-user tool with no backend. Don't deploy this
build publicly with a real key embedded — anyone who can load the page can
read it from the bundle's environment.

## Persona & Interest Context

The Persona Presets panel (top-left, click to expand as an overlay) has four
free-form sections — type anything and hit Enter, no fixed checkbox list:

- **Core Interests & Topics** — what you write about
- **Voice & Tone Drivers** — how it should sound
- **Mental Models / Beliefs** — recurring lenses you reason through
- **Anti-Patterns / Negative Rules** — things drafts should never do (fed
  directly to the AI system prompt as hard constraints; the mock generator
  enforces the checkable ones like "no hashtags" / "no emoji")

All of it — plus the selected input mode — is saved to `localStorage` and
restored on refresh.

## Link handling

Pasting a URL (or switching to the "URL Link" tab) triggers a best-effort
client-side fetch (`src/lib/parseUrl.js`) that pulls the page title, meta
description, and a few paragraphs to ground the drafts in real content. Most
sites don't allow cross-origin reads from the browser, so this fails for a
large share of real links — that's expected, not a bug. On failure you'll see
a clear amber notice under the drop zone, and generation still proceeds using
the URL as reference-only context.

## Output sanitization

Generated text is run through `src/lib/sanitize.js` before it reaches the UI,
which decodes stray `\uXXXX` escape sequences and normalizes smart quotes/
dashes (`'`, `'`, `"`, `"`) to plain ASCII so drafts render and paste
predictably everywhere.

## Scripts

- `npm run dev` — start the dev server
- `npm run build` — production build
- `npm run lint` — oxlint
