// POST /api/logout -> clears the session cookie
import { cookieHeader } from './_auth.js'

export default function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })
  res.setHeader('Set-Cookie', cookieHeader(req, '', 0))
  res.status(200).json({ ok: true })
}
