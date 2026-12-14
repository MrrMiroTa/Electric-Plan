// Vercel serverless function: GET /api/data
// Downloads the shared Excel file from OneDrive (server side, so no CORS problem),
// reads the first sheet and returns it as CSV for the dashboard.
//
// Env (Vercel -> Settings -> Environment Variables, NO "VITE_" prefix, so it stays on the server):
//   SHEET_CSV_URL   Google Sheet CSV link (kept on the server, never sent to the browser)
//   ONEDRIVE_URL    the "Anyone with the link can view" link (https://1drv.ms/...)
//   ONEDRIVE_SHEET  optional sheet/tab name (default: first sheet)
import * as XLSX from 'xlsx'
import { requireAuth } from './_auth.js'

// OneDrive "shares" API: u! + base64url(sharing link)
const shareToken = link =>
  'u!' + Buffer.from(link).toString('base64')
    .replace(/=+$/, '').replace(/\//g, '_').replace(/\+/g, '-')

async function download(url) {
  const r = await fetch(url, {
    redirect: 'follow',
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
      Accept: '*/*',
    },
  })
  if (!r.ok) throw new Error('OneDrive HTTP ' + r.status)
  const buf = Buffer.from(await r.arrayBuffer())
  // .xlsx is a zip file and starts with "PK"
  if (buf[0] !== 0x50 || buf[1] !== 0x4b) throw new Error('Not an Excel file (is the link public?)')
  return buf
}

async function getWorkbookBuffer(link) {
  const tried = []
  const attempt = async (label, url) => {
    try { return await download(url) } catch (e) { tried.push(`${label}: ${e.message}`); return null }
  }

  // 1) OneDrive "shares" API with the link as given
  let buf = await attempt('shares', `https://api.onedrive.com/v1.0/shares/${shareToken(link)}/root/content`)
  if (buf) return buf

  // 2) Resolve the short link and try again with the real address
  let finalUrl = link
  try { finalUrl = (await fetch(link, { redirect: 'follow' })).url } catch (e) { tried.push('resolve: ' + e.message) }
  const u = new URL(finalUrl)
  if (finalUrl !== link) {
    buf = await attempt('shares(resolved)', `https://api.onedrive.com/v1.0/shares/${shareToken(finalUrl)}/root/content`)
    if (buf) return buf
  }

  // 3) Direct download addresses
  const candidates = []
  const q = n => u.searchParams.get(n)
  if (u.hostname.endsWith('onedrive.live.com')) {
    const resid = q('resid') || q('id')
    const authkey = q('authkey')
    const cid = q('cid') || (resid && resid.includes('!') ? resid.split('!')[0] : null)
    const ak = authkey ? `authkey=${encodeURIComponent(authkey)}` : ''
    if (resid && cid) {
      candidates.push(`https://api.onedrive.com/v1.0/drives/${cid}/items/${encodeURIComponent(resid)}/content?${ak}`)
      candidates.push(`https://onedrive.live.com/download?cid=${cid}&resid=${encodeURIComponent(resid)}&${ak}`)
    }
    if (resid) candidates.push(`https://onedrive.live.com/download?resid=${encodeURIComponent(resid)}&${ak}`)
  }
  u.searchParams.set('download', '1')
  candidates.push(u.toString())
  for (const c of candidates) {
    buf = await attempt('direct', c)
    if (buf) return buf
  }

  // Safe description of the link shape (parameter NAMES only, long ids hidden) to help debugging
  const shape = u.pathname.split('/').map(x => (x.length > 12 ? ':id' : x)).join('/') +
    ' params=[' + [...u.searchParams.keys()].filter(k => k !== 'download').join(',') + ']'

  throw new Error(
    `Cannot read the OneDrive file (${tried.join(' | ')}). The link opens at ${u.hostname}${shape ? ' ' + shape : ''}. ` +
    'If the link opens in a private window without sign-in, this link type is not downloadable from a server.')
}

// Excel dates come back as Date objects; +12h then UTC parts avoids off-by-one-day from timezones
const pad = n => String(n).padStart(2, '0')
const ymd = d => {
  const x = new Date(d.getTime() + 12 * 3600 * 1000)
  return `${x.getUTCFullYear()}-${pad(x.getUTCMonth() + 1)}-${pad(x.getUTCDate())}`
}
const cell = v => {
  if (v === null || v === undefined) return ''
  const s = v instanceof Date ? ymd(v) : String(v)
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export default async function handler(req, res) {
  if (!requireAuth(req, res)) return // only signed-in users can read the data
  try {
    // Google Sheet CSV (server side): returns the CSV as is
    const sheetUrl = process.env.SHEET_CSV_URL
    if (sheetUrl) {
      const r = await fetch(sheetUrl + (sheetUrl.includes('?') ? '&' : '?') + '_=' + Date.now(), { cache: 'no-store' })
      if (!r.ok) throw new Error('Google Sheet HTTP ' + r.status)
      res.setHeader('Content-Type', 'text/csv; charset=utf-8')
      res.setHeader('Cache-Control', 'no-store')
      return res.status(200).send(await r.text())
    }

    const link = process.env.ONEDRIVE_URL
    if (!link) throw new Error('Missing SHEET_CSV_URL (or ONEDRIVE_URL) environment variable')

    const wb = XLSX.read(await getWorkbookBuffer(link), { type: 'buffer', cellDates: true })
    const name = process.env.ONEDRIVE_SHEET || wb.SheetNames[0]
    const sheet = wb.Sheets[name]
    if (!sheet) throw new Error(`Sheet "${name}" not found`)

    const table = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: true, defval: '' })
    const csv = table
      .filter(row => row.some(v => v !== '' && v !== null))
      .map(row => row.map(cell).join(','))
      .join('\n')

    res.setHeader('Content-Type', 'text/csv; charset=utf-8')
    res.setHeader('Cache-Control', 'no-store')
    res.status(200).send(csv)
  } catch (e) {
    res.status(500).json({ error: e.message })
  }
}
