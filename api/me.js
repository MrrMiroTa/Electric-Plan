// GET /api/me -> 200 if signed in, 401 if not
import { requireAuth } from './_auth.js'

export default function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (!requireAuth(req, res)) return
  res.status(200).json({ ok: true })
}
