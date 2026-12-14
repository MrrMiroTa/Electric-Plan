// POST /api/login  { username, password }  ->  sets an HttpOnly session cookie
import { makeToken, cookieHeader, safeEqual, MAX_AGE } from '../api/_auth.js'

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })
  try {
    const U = process.env.APP_USERNAME
    const P = process.env.APP_PASSWORD
    if (!U || !P) {
      const missing = [!U && 'APP_USERNAME', !P && 'APP_PASSWORD'].filter(Boolean).join(' and ')
      throw new Error(`Server cannot see ${missing}. Check the .env file name/location and restart npm run dev (on Vercel: add it in Environment Variables and redeploy).`)
    }

    let body = req.body || {}
    if (typeof body === 'string') { try { body = JSON.parse(body) } catch { body = {} } }
    const okUser = safeEqual(body.username ?? '', U)
    const okPass = safeEqual(body.password ?? '', P)

    if (!(okUser && okPass)) {
      await new Promise(r => setTimeout(r, 700)) // slows down password guessing a little
      return res.status(401).json({ error: 'Wrong username or password' })
    }
    res.setHeader('Set-Cookie', cookieHeader(req, encodeURIComponent(makeToken(U)), MAX_AGE))
    res.status(200).json({ ok: true })
  } catch (e) {
    res.status(500).json({ error: e.message })
  }
}