# Personal Brand Content Agent (Engine 1)

A dark-mode React + Vite + Tailwind app that turns dropped knowledge (links, raw
thoughts, quotes, case notes, voice notes) into three distinct post drafts —
Analytical, Philosophical, and Punchy Builder — through an editable approval
bench with an X/Twitter character counter and copy-to-clipboard.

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

## Persistence

Persona voice, tone tags, interest tags, and the selected input mode are
saved to `localStorage` and restored on refresh.

## Scripts

- `npm run dev` — start the dev server
- `npm run build` — production build
- `npm run lint` — oxlint
