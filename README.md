# Personal Brand Content Agent (Engine 1) — V0.3 Studio

A dark-mode React + Vite + Tailwind app that turns dropped knowledge (links, raw
thoughts, quotes, case notes, voice notes) into three ready-to-publish, platform-
native drafts — Strategic Insight (LinkedIn long-form), Tactical Breakdown
(X/thread-scannable), and Story & Lesson (personal narrative) — through an
editable approval bench with per-variant character targets and copy-to-clipboard.

The UI is a single-screen "Studio" layout on desktop: Persona Presets + Drop
Zone on the left, the three draft cards stacked on the right, sized to fit a
normal desktop viewport without page scrolling. On phones and tablets it
reflows into a single touch-friendly column, and it installs as a Progressive
Web App (Add to Home Screen) with offline app-shell caching.

## Setup

```bash
npm install
cp .env.example .env   # optional — see below
npm run dev
```

## Live AI generation — secure proxy architecture

Every live-AI-backed action (`src/lib/generateDrafts.js`) always attempts a
real request first, walking a three-tier fallback hierarchy — every tier
below feeds into the same `createMessage()` chokepoint in
`src/lib/aiClient.js`, so every caller (draft generation, refine, hook/CTA
swap, thread unpack, image prompt, style analysis) gets the same behavior
for free:

1. **Your own key (Settings modal)** — click the gear icon, paste a key
   (`sk-ant-...`), Save. Written straight to this browser's `localStorage`,
   read fresh on every call, and used to call `api.anthropic.com` **directly**
   from the browser via the Anthropic SDK (`dangerouslyAllowBrowser: true`)
   — nothing else in the app touches it, isolated per browser/device, never
   bundled or sent anywhere else.
2. **`/api/claude` serverless proxy (default, no key needed)** — with no
   key saved in Settings, the exact same request body instead gets POSTed
   to this deployment's own `/api/claude` endpoint (`api/claude.ts`, a
   Vercel Edge Function). That function reads a **server-side master key**
   from `process.env.ANTHROPIC_API_KEY` — never bundled into client JS,
   never sent to the browser — and forwards the request to Anthropic
   server-to-server, streaming the response straight back. This is what
   makes it safe to deploy this app publicly without every visitor needing
   their own key.
3. **Local mock templates** — if both of the above fail for any reason
   (no key configured anywhere, network error, the proxy's origin check
   rejects the request, a live refusal, a malformed response), generation
   falls back to the local template engine automatically and flags the
   result as "Mock templates" in the UI. The app never dead-ends.

### The `/api/claude` proxy (`api/claude.ts`)

A Vercel Edge Function that does exactly one job: validate, then forward.

- Rejects anything that isn't `POST` (405) and validates the `Origin`
  header against an allowlist — `localhost`/`127.0.0.1` (any port, for
  local dev), any `*.vercel.app` subdomain, or a custom domain via the
  `ALLOWED_ORIGIN` env var — returning `403` otherwise. Handles the
  `OPTIONS` preflight case too.
- Reads `process.env.ANTHROPIC_API_KEY` on the server; returns `500` with a
  clear error if it's unset, so a misconfigured deployment fails loudly
  server-side (and gracefully client-side, via tier 3 above) rather than
  silently.
- Forwards the request body verbatim to `https://api.anthropic.com/v1/messages`
  with the real key attached server-to-server, and streams the upstream
  status/body/content-type straight back — the proxy never inspects or
  rewrites the payload beyond that.

**Local dev:** `npm run dev` mirrors `/api/claude` (and `/api/feed`) with
dev-only middleware in `vite.config.js`, so the server-key path works on
your own machine too: put `ANTHROPIC_API_KEY=sk-ant-...` in a local `.env`
and restart. The key stays in the Node dev process — it isn't `VITE_`-
prefixed, so it's never sent to the browser. No `vercel dev` needed.

### Is AI live? — the header status chip

A chip in the header (`src/components/AiStatusChip.jsx`) shows the AI
connection as soon as the app loads, before you generate anything:

| Chip | Meaning |
|---|---|
| **AI ready · your key** | A key is saved in Settings. |
| **AI ready · server key** | No personal key, but the server (`ANTHROPIC_API_KEY` on Vercel, or in your local `.env`) has one. |
| **AI live** | Your last generation actually came back from Claude — confirmed working. |
| **AI error** | A key is set, but the last live call failed (wrong key, no credit, network) — drafts fell back to mock. Hover for the reason. |
| **AI off** | No key anywhere — drafts will be mock templates. Hover for how to fix it. |

"Ready" means a key is *configured*; only a real generation proves it
*works*, which is why it flips to "AI live" or "AI error" after one.
Clicking the chip opens Settings. The server check is a `{ "health": true }`
POST to `/api/claude`, answered with just `{ configured: true|false }` —
never the key, and without calling Anthropic, so it costs nothing.

### Configuration

```bash
# .env — see .env.example for the full annotated list
ANTHROPIC_API_KEY=sk-ant-...   # server-side only (api/claude.ts) — never VITE_-prefixed
ALLOWED_ORIGIN=example.com     # optional: your custom domain, if you attach one
VITE_AI_MODEL=claude-opus-5    # optional: override the model, both tiers
VITE_AI_BASE_URL=              # optional: alt base URL, tier 1 (direct SDK) only
```

Set `ANTHROPIC_API_KEY` in your Vercel project's Environment Variables (not
in a client-bundled `VITE_`-prefixed var) — that's the master key every
visitor without their own key rides on. `ALLOWED_ORIGIN` only matters if
you attach a custom domain (set the bare hostname, e.g. `focusedfool.com` —
the `www.` subdomain is accepted automatically); `*.vercel.app` and
localhost are always allowed. Both `/api/claude` and `/api/feed` use the
same rule.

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

### Persona Starter (don't know your persona yet?)

Most people can't name their own "mental models" or "anti-patterns" up
front. The **✦ Persona Starter** button on the Persona Presets bar (always
visible, no need to expand the panel; also repeated at the top of the
expanded panel) opens `src/components/PersonaStarterModal.jsx`, which offers
two ways in:

- **Start from a template** (`src/lib/personaTemplates.js`) — currently
  *Local AI tools for small businesses*, a ready-made persona for building
  practical, private AI tools for SMBs in public on X.
- **Answer 5 quick questions** in plain language (what you build, who it's
  for, what annoys you about how people talk about AI, one rule you live
  by, how a friend would describe the way you talk). Live AI turns the
  answers into the four persona fields (`generatePersonaFromAnswers()`); the
  offline fallback only splits your own words into tags — it never invents
  interests or rules you didn't state.

Either way you get a preview before anything is applied, and applying
replaces the current persona. Treat it as a first draft: every phrase you
delete from a generated post is an anti-pattern worth adding; every rewrite
that feels right is a tone worth keeping.

## Signal Feed & weekly Inbox

The radio-wave icon in the header opens a drawer
(`src/components/SignalFeedDrawer.jsx`) with two tabs, built around a
*capture during the week, draft once a week* rhythm.

**Signal Feed** — AI and small-business news from an allowlist of sources
(Hacker News · AI, TechCrunch AI, The Verge AI, VentureBeat AI, Simon
Willison, Hugging Face Blog, r/LocalLLaMA, r/smallbusiness — toggle them
under *Sources*):

- Fetched server-side by a new Edge Function, `api/feed.js` (same POST-only
  + Origin allowlist rules as `api/claude.ts`), using the dependency-free
  RSS/Atom parser in `api/_lib/feedCore.js`. The client only ever sends
  source *ids*, never URLs, so the endpoint can't be used as an open proxy.
  One failing source never fails the feed — the status line reports how
  many loaded and hovering it lists which didn't.
- **For my niche** (`src/lib/signalFeed.js`) matches *concepts*, not raw
  words — spelling variants ("agent"/"agents", "open source"/"open-source")
  count once. Concepts come in two tiers: **strong** ones specific to the
  niche (small businesses and their owners, bookkeeping/invoicing,
  scheduling/booking, CRMs, no-code tools, self-hosted/local models,
  SMB industries like clinics, salons, retail, Shopify) and **weak** generic
  AI-news ones ("agents", "cost", "automation", "open source") plus your
  Persona interests. An item is niche only with **at least one strong
  concept plus a second signal**. On real TechCrunch/Verge headlines, two
  generic words were enough to make general AI news look niche; this rule
  hides those while keeping e.g. "Shopify ships AI agents that answer
  customer emails for merchants". Expect a short niche list on days when
  the big outlets only run general AI news — the small-business sources
  carry most of it. **Everything** shows the unfiltered feed.
- **Add SMB angles** asks live AI for one plain sentence per visible item:
  *so what does this mean for a small business owner?* It's allowed to say
  "Low relevance". There's deliberately **no mock fallback** here — a
  template can't know what a news item means for a business, and a fake
  note is worse than none.
- **Contemplate** on any item asks for **your own take** first (the save
  buttons stay disabled until you write one). *Save to Inbox* keeps it for
  later; *Draft now* sends it straight to the Drop Zone.
- Results are cached in `localStorage` for 30 minutes per source selection,
  so reopening the drawer doesn't refetch.

**Inbox** (`src/lib/inbox.js`, key `engine1.inbox`) — everything you saved
from the feed plus quick thoughts captured directly, grouped into *This
week* and *Earlier*. **Draft** loads the entry into the Drop Zone — your
take first, then the news item as context, with its link on its own line
so it gets enriched like any pasted URL — and marks it *Drafted*. The
header icon shows a badge with the number of undrafted ideas.

**Local dev:** plain `npm run dev` serves `/api/feed` too, through a small
dev-only middleware in `vite.config.js` that runs the same feed code — no
`vercel dev` needed for the feed (unlike `/api/claude`).

## Link handling

Pasting a URL (or switching to the "URL Link" tab) triggers a best-effort
client-side fetch (`src/lib/parseUrl.js`) that pulls the page title, meta
description, and a few paragraphs to ground the drafts in real content.

Most sites don't send CORS headers permitting a direct cross-origin read from
a browser — this hits mobile browsers especially hard, since there's no
dev-tools workaround. When the direct fetch fails, `parseUrl.js` retries once
through a public CORS proxy (`api.allorigins.win`) before giving up. Even
with the proxy this can still fail — X/Twitter, paywalled sites, proxy rate
limits, sites that block known proxy IPs, JS-rendered content — that's
expected, not a bug. On failure you'll see a dismissible amber alert badge
under the drop zone ("URL content restricted — draft generated from
provided text snippet."), and generation still proceeds using the URL as
reference-only context — it never blocks the run. There's no app-owned
backend, so the public proxy is the ceiling of what's possible from the
browser alone.

## Mobile & PWA

- **Responsive layout** — the two-column Studio layout collapses to a single
  stacked column below the `lg` breakpoint (Persona + Drop Zone, then the
  three draft cards), with larger tap targets on tabs, tag chips, and copy
  buttons on mobile than on desktop.
- **Install to home screen** — `public/manifest.json` declares standalone
  display, theme color, and icon set (`public/icons/`); `index.html` carries
  the iOS `apple-mobile-web-app-*` meta tags. Add to Home Screen from
  Safari/Chrome to launch it full-screen, no browser chrome.
- **Offline app shell** — `public/sw.js` is a small hand-written service
  worker (registered in `src/main.jsx`) that caches the app shell
  (HTML/CSS/JS/icons) cache-first and serves it if you're offline. It never
  caches the Anthropic API or link-fetch/proxy requests — those always hit
  the network, since a cached AI response would be stale by definition.

## Writing quality rules

The system prompt (`src/lib/aiClient.js`) and the mock fallback
(`src/lib/mockDrafts.js`) both follow the same house rules, so quality
doesn't fall off a cliff when there's no API key:

- **No summarization opens.** Drafts are banned from opening with a
  dictionary-style definition ("X is a Y that...") or a meta-summary ("In
  this article, the author discusses..."). Every draft must open with a
  sharp line naming a specific problem, shift, or claim — never a generic
  setup like "In today's fast-paced world."
- **Preserve substance, elevate delivery.** The model is explicitly told to
  extract the core insight from raw, low-effort input (a voice-note
  transcript, a quick project update) and filter out fluff — but never
  alter the underlying facts or invent a detail not present in or
  reasonably inferable from the source.
- **Three platform formats, not three tones on the same shape.** See
  "Platform Formats mode" below — each variant targets a different length
  and structure, not just a different voice on the same post.
- **Banned language** (`src/lib/writingRules.js`) — a shared list of AI
  transitions/corporate buzzwords ("furthermore," "delve," "testament,"
  "transformative," ...) and closing engagement bait ("thoughts?", "agree?",
  "drop a comment") is both baked into the system prompt *and* stripped by a
  regex safety net (`stripBannedLanguage`) applied to every draft — AI or
  mock — as the last step in `generateDrafts.js`, on top of whatever the
  user adds in their own Anti-Patterns box. That list is an exact-phrase
  match, not "strip any sentence ending in '?'" — Strategic Insight's
  required topic-specific closing question survives it untouched; only the
  generic filler phrases get removed.

The live AI path also runs with adaptive thinking at `effort: "high"`
(up from a fast, thinking-disabled pass) — worth the extra latency for the
depth this is meant to produce.

## Platform Formats mode (default)

The default generation mode produces three platform-native formats for the
same underlying input, not three angles of analysis on it:

- **Strategic Insight** (LinkedIn long-form, 800–1,500 chars) — a sharp
  hook naming a specific problem, a thorough body developing the reasoning,
  and a mandatory closing CTA that's a sharp, topic-specific question tied
  to the subject matter ("How does your team handle edge-case validation in
  production?") — generic engagement bait ("Thoughts?", "Agree?") is
  explicitly banned for this variant specifically, on top of the general
  banned-language list.
- **Tactical Breakdown** (X/thread-scannable, 200–400 chars) — punchy
  bullet points, a "Before vs. After," or a numbered list of concrete steps.
  Immediate utility, zero throat-clearing.
- **Story & Lesson** (personal narrative, 400–700 chars) — the human side:
  behind-the-scenes decision-making, an unexpected challenge, a personal
  reflection. Understated — earn the insight, don't announce it.

Because Strategic Insight and Story & Lesson are long-form by design, they
don't get the X/280 "Over limit" badge every card used to show — see
"Platform character & word counts" below for how that's handled per
variant. A **Mode** toggle in the Drop Zone (`src/components/DropZone.jsx`,
persisted as `engine1.genMode`) switches to **Angle Matrix** instead when
psychological-angle variation (rather than platform-format variation) is
what's wanted:

- **Angle Matrix** — the same source material filtered through three
  distinct *psychological approaches to persuasion*: **Story-Driven**
  (a concrete scene, a narrative arc, emotional stakes), **Data/Analytical**
  (evidence, base rates, structural rigor, no anecdotes standing in for
  data), and **Contrarian/Bold** (the unhedged, substantively minority
  reading of the material). Each card carries a colored "Angle" badge in its
  header so the mode is visually unmistakable from Platform Formats.

Switching modes resets the current drafts (the two modes produce
differently-shaped draft objects — see `src/lib/genModes.js`, the shared
source of truth both `App.jsx` and `exportHistory.js` read from) and
re-generating calls `generateAngleMatrix()` in `generateDrafts.js` — same
live-AI-with-mock-fallback pipeline, sanitization, and banned-language
stripping as everything else. History entries record which mode produced
them (`genMode`) so **View**, **Copy**, and every export format from the
History Drawer restore/format the correct mode and labels.

## Generation history

Every completed run — AI or mock — is auto-saved to `localStorage`
(`src/lib/history.js`, key `engine1.history`, capped at 50 entries) with a
timestamp and a short topic preview. Open it from the clock icon in the
header: a slide-over drawer (`src/components/HistoryDrawer.jsx`) lists past
runs newest-first, searchable by topic, each with **View** (restores the
input, drafts, and output style into the main screen), **Copy** (all three
drafts at once, labeled), and **Delete**.

### Content pipeline & status tagging

Every history entry also carries a pipeline **status** —`Draft`,
`Scheduled`, or `Published` — defaulting to `Draft` on save, plus an
optional scheduled date once marked `Scheduled`. Both live entirely in
`localStorage` alongside the rest of the entry (`updateHistoryEntry()` in
`history.js`); there's no server-side pipeline to sync. Each entry has
inline "Mark Draft / Scheduled / Published" buttons, and marking
`Scheduled` reveals a date picker. Filter chips at the top of the drawer
(**All / Drafts / Scheduled / Published**) narrow the list — and the
search box and status filter combine, so you can search *and* filter by
pipeline stage at once.

**Export** — three buttons next to the search box (`src/lib/exportHistory.js`)
download the currently-filtered list (so a search narrows the export too) as
Markdown, plain text, or CSV, each triggered as a real browser download via
an object URL — no server round-trip.

## Output style quick-switcher & custom presets

The segmented control under the header title (`src/components/StyleSwitcher.jsx`,
persisted as `engine1.outputStyle`) picks a "primary output style" —
Balanced (default), Analytical, Punchy Builder, or Short X Post — that takes
effect on the *next* generation, no trip to Settings required. It doesn't
change which three variants get generated, it re-weights how they're
written: the live AI path gets an extra system-prompt instruction block
(`src/lib/outputStyles.js`), and "Short X Post" additionally applies a hard
200-character cap enforced as the very last step in `generateDrafts.js` —
after sanitization, so a "…"-to-"..." expansion can't push a draft back over
the cap — on both the AI and mock paths, since asking the model to self-
limit isn't itself a guarantee. That cap skips Strategic Insight and
Story & Lesson specifically (`CAP_EXEMPT_KEYS` in `generateDrafts.js`) —
forcing an 800-1,500-char LinkedIn post down to 200 chars would gut it, not
shorten it; only Tactical Breakdown (and both Angle Matrix takes) actually
get capped by this style.

**+ New Preset** opens a small form (`src/components/PresetCreator.jsx`) to
save your own: a name, a style directive (injected into the prompt exactly
like a built-in's instruction), and an optional character cap. Saved to
`localStorage` (`engine1.customOutputStyles`) and merged into the same
switcher row as the built-ins — selectable, and deletable via the `×` on
its chip, everywhere else in the app treating it identically to a built-in
style (history entries, the mock-path cap, etc.).

## Platform character & word counts

The badge is variant-aware (`VARIANT_LIMITS` in `src/components/DraftCard.jsx`),
since only Tactical Breakdown and both Angle Matrix takes are meant to fit a
single X post — Strategic Insight (800–1,500 chars) and Story & Lesson
(400–700 chars) are long-form by design and would show a permanently
meaningless "Over limit" if held to the same 280-char yardstick:

- **Tactical Breakdown, Story-Driven, Data/Analytical, Contrarian/Bold** —
  a live `chars / 280 · Nw` counter plus a platform readiness badge: green
  **X-ready** (≤240 chars), amber **Near limit** (241–280), or red
  **Over limit** (>280).
- **Strategic Insight, Story & Lesson** — a plain `N chars · Nw` counter
  plus a neutral target-range chip: green **In target range**, amber
  **Under target** or **Over target** relative to that variant's own
  800–1,500 / 400–700 range — informational, never an alarm.

Both recalculate on every keystroke while editing a draft inline.

## Mobile output actions

Every draft card has two actions, sized as full touch targets on mobile:

- **Copy Draft** — `navigator.clipboard.writeText`, with a `document.execCommand('copy')`
  fallback for browsers/contexts without Clipboard API permission. Confirms
  with an inline "Copied" state on the button *and* a toast
  (`src/hooks/useToast.js` + `src/components/ToastStack.jsx`).
- **Share** — only rendered when `navigator.share` exists (mobile Safari/
  Chrome; absent on most desktop browsers, so the button disappears there
  rather than doing nothing). Opens the native share sheet with the draft
  text; if the user cancels, nothing happens; if the call itself fails, it
  falls back to Copy and toasts "Share unavailable — copied instead."

## Inline draft fine-tuner

Each draft card has a chip bar (`src/lib/draftModifiers.js`) — **Make
Shorter**, **Punchier**, **Add Data Point** — that sends a focused,
single-draft iteration request (`refineDraft()` in `generateDrafts.js`,
`refineDraftWithAI()` in `aiClient.js`) rather than regenerating all three
takes. Only the card whose chip you tapped changes; the other two are
completely untouched (verified: refining one card left the other two at
their exact original length). Same graceful degradation as full
generation — no key or a failed live call falls back to a mechanical
heuristic in `mockDrafts.js` (`refineDraftMock`) instead of leaving the
chip a no-op, and the result still passes through the same sanitize/
banned-language/character-cap pipeline as everything else.

## Multi-platform feed preview

Every draft card has a **Preview** button next to Copy/Share that opens a
modal (`src/components/FeedPreviewModal.jsx`) rendering the draft the way it
would actually look dropped into a feed, not just as raw text in a textarea:

- **LinkedIn Feed** — a mobile post card that visibly truncates the draft
  at ~140 characters behind a real "...see more" toggle, with an amber note
  showing exactly how many of the draft's characters survive before the
  fold. That's the part a plain editor can't show you.
- **X Thread** — splits the draft into numbered tweets (280-char aware,
  breaking on paragraph and word boundaries) the way it'd actually thread,
  with a live per-tweet character count.
- **Markdown** — a clean monospace read of the raw draft, for dropping into
  a blog post or newsletter.

The modal opens to whichever tab actually matters for that card's format
(`defaultTabFor()` in `FeedPreviewModal.jsx`): **LinkedIn Feed** for
Strategic Insight — where the 140-char fold is realistically going to bite,
since its whole point is a long-form body — and every other variant
including Story & Lesson, and **X Thread** for Tactical Breakdown.

## Hook & CTA alternative matrix

Alongside the fine-tuner chips, every draft card has **Swap Hook** and
**Swap CTA** buttons. Tapping either sends a focused request for 3 distinct
alternative versions of just that draft's opening hook or closing line
(`generateAlternatives()` in `generateDrafts.js`, `generateAlternativesWithAI()`
in `aiClient.js`) — the rest of the draft is never touched. Pick one from the
inline list to swap it in, or Cancel to keep the original; the swap itself
happens client-side (`src/lib/hookCta.js`) by replacing just the first or
last paragraph block. Same mock fallback pattern as the rest of the app —
`generateAlternativesMock()` in `mockDrafts.js` stands in when there's no
key or a live call fails.

## Smart Repurposing Engine (Unpack into Thread)

Every draft card has an **Unpack Thread** button that atomizes just that
draft into a structured, numbered 3-5 post X/Twitter thread — a
decomposition, not a naive character-count split, so each post carries one
distinct point and the thread builds on itself (`generateThread()` in
`generateDrafts.js`, `generateThreadWithAI()` in `aiClient.js`, structured
JSON output). Opens in a separate modal (`src/components/ThreadUnpackModal.jsx`)
with a live char count per post (280-char hard cap enforced on every post,
independent of the source draft's own output-style cap) and **Copy post** /
**Copy Full Thread** actions — the original draft card is never modified.
Mock fallback (`generateThreadMock()` in `mockDrafts.js`) packs sentences
into a 3-5 post range using sentence-boundary splits (never mid-sentence)
when there's no key or a live call fails.

## Writing Style Analyzer (voice matching)

Inside **+ New Preset**, an "Analyze My Writing Style" toggle reveals a
textarea for pasting 3–5 of your own past posts (one per paragraph, blank
line between each). Running the analysis (`analyzeWritingStyle()` in
`generateDrafts.js`) extracts writing cadence, sentence-length variance, and
vocabulary preferences, then appends the result directly into the preset's
style directive field — ready to save as-is or edit further. Falls back to a
local heuristic (`src/lib/styleAnalyzer.js`, measuring sentence-length mean/
variance, contraction and question-mark usage, average word length) when
there's no key or the live call fails, so the feature never dead-ends.

## Webhook direct publish & scheduling integration

Settings has an optional **Publish Webhook URL** field (`src/lib/webhook.js`,
`localStorage` key `engine1.webhookUrl`) — same isolation pattern as the API
key: written straight to this browser's storage, read fresh on every send,
never bundled or sent anywhere but the endpoint you configure. Point it at a
Zapier/Make/n8n catch-hook or your own publishing pipeline.

Every draft card and every History Drawer entry has a **Webhook** button.
Tapping it `POST`s a JSON payload —

```json
{ "draftText": "...", "persona": { ... }, "status": "draft", "platform": "x-twitter" }
```

— to the configured URL, with a success/failure toast. A card send uses
just that card's text and `status: "draft"`; a History entry send combines
all three of its drafts (labeled, like the "Copy" action) and uses that
entry's actual pipeline `status` (Draft/Scheduled/Published). With no URL
configured, the button surfaces a clear "add one in Settings" toast instead
of failing silently.

## Algorithmic engagement & hook scorecard

Every draft card shows a live, purely client-side **Score** badge (0-100,
`src/lib/engagementScore.js`) recalculated on every keystroke — no AI call,
no network round-trip. It's a weighted sum of four components:

- **Hook Clarity** (30 pts) — rewards a first sentence in a roughly 20-110
  character sweet spot; too short to carry a claim or too long to read in
  one breath both cost points.
- **Readability** (30 pts) — a simplified Flesch Reading Ease pass over
  sentence length and syllable density.
- **Spacing** (20 pts) — rewards scannable paragraph breaks on longer
  drafts; a wall of text or excessive fragmentation both lose points.
- **Buzzword Penalty** (20 pts, starts full) — subtracts per hit against
  the same banned-phrase/engagement-bait lists (`writingRules.js`) the
  generators are already prompted to avoid.

Tapping the badge opens an inline breakdown panel (points and a one-line
note per component) between the textarea and the action row — the same
push-the-layout pattern used by Swap Hook/CTA's alternative picker, so it
never floats over other UI regardless of which row the card is in.

## Visual asset & graphic prompt generator

Every draft card has a **Image Prompt** button that generates one tailored,
high-concept visual prompt matching that draft's core hook —
`generateImagePrompt()` in `generateDrafts.js`, `generateImagePromptWithAI()`
in `aiClient.js` (structured JSON output). Ready to paste directly into
Midjourney or DALL-E, or read as a Canva design brief: subject, composition,
mood, and color palette, no AI-art technical flags and no readable text/
logos described in-frame. Shown in `src/components/ImagePromptModal.jsx`
with a Copy button. Mock fallback (`generateImagePromptMock()` in
`mockDrafts.js`) builds a templated prompt from the draft's opening hook
when there's no key or a live call fails.

## Output sanitization

Generated text is run through `src/lib/sanitize.js` before it reaches the UI,
which decodes stray `\uXXXX` escape sequences and normalizes smart quotes/
dashes (`'`, `'`, `"`, `"`) to plain ASCII so drafts render and paste
predictably everywhere.

## Scripts

- `npm run dev` — start the dev server
- `npm run build` — production build
- `npm run lint` — oxlint
