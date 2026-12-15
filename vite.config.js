import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from 'tailwindcss'
import autoprefixer from 'autoprefixer'

// Runs the files in /api inside `npm run dev`, so you don't need `vercel dev` locally.
// (On Vercel, each file in /api is deployed as a serverless function by itself.)
const ROUTES = new Set(['data', 'login', 'logout', 'me'])

function localApi() {
  return {
    name: 'local-api',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/api', async (req, res, next) => {
        const name = (req.url || '').split('?')[0].replace(/^\//, '')
        if (!ROUTES.has(name)) return next()
        try {
          const handler = (await server.ssrLoadModule(`/api/${name}.js`)).default

          // Parse a JSON body (Vercel does this for us in production)
          if (req.method === 'POST') {
            let raw = ''
            for await (const chunk of req) raw += chunk
            try { req.body = raw ? JSON.parse(raw) : {} } catch { req.body = {} }
          }
          // Small Express-like helpers used by the handlers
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
  // Make server-only variables from .env available to the local API (never sent to the browser)
  const env = loadEnv(mode, process.cwd(), '')
  const loaded = []
  for (const [rawKey, value] of Object.entries(env)) {
    const k = rawKey.replace(/^\uFEFF/, '') // a UTF-8 BOM (Notepad) can glue itself to the first key
    if (/^(ONEDRIVE_|APP_|SESSION_|SHEET_)/.test(k) && value && !process.env[k]) {
      process.env[k] = value
      loaded.push(k)
    }
  }
  // Names only, never values
  console.log(`[local-api] server variables loaded from .env: ${loaded.length ? loaded.join(', ') : '(none)'}`)
  return {
    plugins: [react(), localApi()],
    // Tailwind CSS (v3) through PostCSS
    css: { postcss: { plugins: [tailwindcss('./tailwind.config.js'), autoprefixer()] } },
  }
})
