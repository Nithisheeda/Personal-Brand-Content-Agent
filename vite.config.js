import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fetchFeeds } from './api/_lib/feedCore.js'

// Plain `vite dev` doesn't run anything under api/ — those are Vercel
// functions. These dev-only middlewares mirror them locally so `npm run
// dev` behaves like the deployed app:
//   POST /api/feed   — same feed code the Edge Function uses.
//   POST /api/claude — same contract as api/claude.ts (health check +
//                      forwarding), using ANTHROPIC_API_KEY from your local
//                      .env. The key stays in this Node process; it's never
//                      sent to the browser (it isn't VITE_-prefixed).

async function readBody(req) {
  let raw = ''
  for await (const chunk of req) raw += chunk
  return raw
}

function sendJson(res, status, body) {
  res.statusCode = status
  res.setHeader('content-type', 'application/json')
  res.end(JSON.stringify(body))
}

function devApi(env) {
  return {
    name: 'dev-api',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/api/feed', async (req, res) => {
        if (req.method !== 'POST') return sendJson(res, 405, { error: 'Method not allowed — use POST.' })
        let sources
        try {
          const body = JSON.parse((await readBody(req)) || '{}')
          sources = Array.isArray(body.sources) ? body.sources : undefined
        } catch {
          sources = undefined
        }
        sendJson(res, 200, await fetchFeeds(sources, fetch))
      })

      server.middlewares.use('/api/claude', async (req, res) => {
        if (req.method !== 'POST') return sendJson(res, 405, { error: 'Method not allowed — use POST.' })
        const apiKey = env.ANTHROPIC_API_KEY
        const payload = await readBody(req)

        let parsed
        try {
          parsed = JSON.parse(payload)
        } catch {
          return sendJson(res, 400, { error: 'Request body must be JSON matching the Anthropic Messages API.' })
        }
        if (parsed?.health === true) return sendJson(res, 200, { ok: true, configured: Boolean(apiKey) })
        if (!apiKey) {
          return sendJson(res, 500, { error: 'No ANTHROPIC_API_KEY in your local .env — add it and restart npm run dev.' })
        }

        try {
          const upstream = await fetch('https://api.anthropic.com/v1/messages', {
            method: 'POST',
            headers: { 'content-type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
            body: payload,
          })
          res.statusCode = upstream.status
          res.setHeader('content-type', upstream.headers.get('content-type') || 'application/json')
          res.end(await upstream.text())
        } catch {
          sendJson(res, 502, { error: 'Could not reach the Anthropic API.' })
        }
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // '' prefix = load every variable from .env, not just VITE_ ones. Only
  // used by the dev middleware above; nothing here reaches client code.
  const env = loadEnv(mode, process.cwd(), '')
  return {
    plugins: [react(), tailwindcss(), devApi(env)],
  }
})
