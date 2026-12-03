import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fetchFeeds } from './api/_lib/feedCore.js'

// Plain `vite dev` doesn't run anything under api/ — those are Vercel
// functions. This tiny dev-only middleware serves POST /api/feed from the
// same feed code the Edge Function uses, so the Signal Feed works locally
// without `vercel dev`. (/api/claude is intentionally not mirrored here:
// locally, use your own key in Settings.)
function devFeedApi() {
  return {
    name: 'dev-feed-api',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/api/feed', async (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405
          res.end()
          return
        }
        let raw = ''
        for await (const chunk of req) raw += chunk
        let sources
        try {
          const body = JSON.parse(raw || '{}')
          sources = Array.isArray(body.sources) ? body.sources : undefined
        } catch {
          sources = undefined
        }
        const result = await fetchFeeds(sources, fetch)
        res.setHeader('content-type', 'application/json')
        res.end(JSON.stringify(result))
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), devFeedApi()],
})
