import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

// Runs api/data.js inside `npm run dev`, so you don't need `vercel dev` locally.
// (On Vercel, the file in /api is deployed as a serverless function by itself.)
function localApi() {
  return {
    name: 'local-api',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/api/data', async (req, res) => {
        try {
          const { handler } = { handler: (await server.ssrLoadModule('/api/data.js')).default }
          // Small Express-like helpers used by the handler
          res.status = code => { res.statusCode = code; return res }
          res.send = body => res.end(body)
          res.json = obj => {
            res.setHeader('Content-Type', 'application/json')
            res.end(JSON.stringify(obj))
          }
          await handler(req, res)
        } catch (e) {
          res.statusCode = 500
          res.setHeader('Content-Type', 'application/json')
          res.end(JSON.stringify({ error: e.message }))
        }
      })
    },
  }
}

export default defineConfig(({ mode }) => {
  // Make ONEDRIVE_URL / ONEDRIVE_SHEET from .env available to the local API (server side only)
  const env = loadEnv(mode, process.cwd(), '')
  for (const k of ['ONEDRIVE_URL', 'ONEDRIVE_SHEET']) {
    if (env[k] && !process.env[k]) process.env[k] = env[k]
  }
  return { plugins: [react(), localApi()] }
})
