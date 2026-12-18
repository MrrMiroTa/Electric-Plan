// Shared helpers for the login system (files starting with "_" are NOT public endpoints on Vercel).
import crypto from 'node:crypto'

const COOKIE = 'session'
export const MAX_AGE = 8 * 60 * 60 // session length in seconds (8 hours)

function secret() {
  const s = process.env.SESSION_SECRET
  if (!s || s.length < 16) throw new Error('Missing SESSION_SECRET (at least 16 characters)')
  return s
}
const sign = v => crypto.createHmac('sha256', secret()).update(v).digest('base64url')

export function makeToken(user) {
  const payload = Buffer.from(JSON.stringify({ u: user, exp: Date.now() + MAX_AGE * 1000 })).toString('base64url')
  return `${payload}.${sign(payload)}`
}

// Returns the signed-in username, or null
export function readUser(req) {
  const raw = (req.headers.cookie || '').split(';').map(c => c.trim()).find(c => c.startsWith(COOKIE + '='))
  if (!raw) return null
  const [payload, sig] = decodeURIComponent(raw.slice(COOKIE.length + 1)).split('.')
  if (!payload || !sig) return null
  const a = Buffer.from(sig), b = Buffer.from(sign(payload))
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null
  try {
    const d = JSON.parse(Buffer.from(payload, 'base64url').toString())
    return d.exp > Date.now() ? d.u : null
  } catch { return null }
}

export function cookieHeader(req, value, maxAge) {
  const secure = String(req.headers['x-forwarded-proto'] || '').includes('https') ? '; Secure' : ''
  return `${COOKIE}=${value}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}${secure}`
}

// Constant-time string comparison (hashes first so lengths are equal)
export function safeEqual(a, b) {
  const h = x => crypto.createHash('sha256').update(String(x)).digest()
  return crypto.timingSafeEqual(h(a), h(b))
}

// Use at the top of protected endpoints: if (!requireAuth(req, res)) return
export function requireAuth(req, res) {
  try {
    if (readUser(req)) return true
    res.status(401).json({ error: 'Not signed in' })
  } catch (e) {
    res.status(500).json({ error: e.message })
  }
  return false
}
