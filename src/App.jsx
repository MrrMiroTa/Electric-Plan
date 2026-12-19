import { useEffect, useMemo, useState } from 'react'
import Papa from 'papaparse'
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, LabelList, Cell, CartesianGrid,
} from 'recharts'
import LoginPage from './LoginPage.jsx'

// Fast option: Google "gviz" CSV (needs the sheet shared as "Anyone with the link can view").
// Fallback: the old "Publish to web" CSV link.
const SHEET_ID = import.meta.env.VITE_SHEET_ID
const SHEET_GID = import.meta.env.VITE_SHEET_GID || '0'
const PUBLISHED_CSV_URL = import.meta.env.VITE_CSV_URL

// With VITE_USE_API=true the data comes from /api/data and the app asks for a login.
// (A login only really protects the data when the data stays on the server.)
const USE_API = import.meta.env.VITE_USE_API === 'true'

function buildUrl() {
  const bust = `_=${Date.now()}`
  if (USE_API) return `/api/data?${bust}`
  if (SHEET_ID) {
    return `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:csv&gid=${SHEET_GID}&headers=1&${bust}`
  }
  if (PUBLISHED_CSV_URL) {
    return `${PUBLISHED_CSV_URL}${PUBLISHED_CSV_URL.includes('?') ? '&' : '?'}${bust}`
  }
  return ''
}

const CATS = [
  { key: 'N', label: 'New Install (Fuel)', color: '#f97316' },
  { key: 'OGPS', label: 'Only GPS', color: '#eab308' },
  { key: 'GPS', label: 'New GPS', color: '#38bdf8' },
  { key: 'SEN', label: 'New Sensor', color: '#ec4899' },
  { key: 'S', label: 'Maintenance', color: '#8b86f0' },
  { key: 'R', label: 'Reinstall', color: '#22c58b' },
]

const totalsOf = list =>
  CATS.map(c => ({ ...c, value: list.reduce((n, r) => n + r[c.key], 0) }))

// Electricians ranked by New Install (Fuel), then Only GPS, New GPS, New Sensor, Maintenance, Reinstall
// (the order of CATS), all from big to small. Equal on everything -> name A-Z.
const byRank = (a, b) => {
  for (let i = 0; i < CATS.length; i++) {
    const d = b.totals[i].value - a.totals[i].value
    if (d) return d
  }
  return a.name.localeCompare(b.name)
}

// Accepts 2026-11-04, 04-11-2026, 04/11/26
function toDate(s = '') {
  const t = s.trim()
  let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/)
  if (m) return new Date(+m[1], +m[2] - 1, +m[3])
  m = t.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/)
  if (m) return new Date(m[3].length === 2 ? 2000 + +m[3] : +m[3], +m[2] - 1, +m[1])
  return null
}

// Local date as YYYY-MM-DD (avoids toISOString(), which is UTC and can be off by one day)
const pad = n => String(n).padStart(2, '0')
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

// Default filter: 1st day of the current month -> today
function defaultRange() {
  const now = new Date()
  return { from: ymd(new Date(now.getFullYear(), now.getMonth(), 1)), to: ymd(now) }
}

const DAY = 86400000
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)

// CSV cell; a leading = + - @ is neutralised so Excel never runs it as a formula
const csvCell = v => {
  let s = v === null || v === undefined ? '' : String(v)
  if (/^[=+\-@]/.test(s) && Number.isNaN(Number(s))) s = "'" + s
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

function parse(text) {
  const { data } = Papa.parse(text.trim(), {
    header: true,
    skipEmptyLines: true,
    transformHeader: h => h.trim().toLowerCase(),
  })
  return data
    .filter(r => r.date && r.electrician)
    .map((r, i) => ({
      id: i + 1,
      date: r.date.trim(),
      d: toDate(r.date),
      electrician: r.electrician.trim(),
      user: (r.user || '').trim(),
      N: +(r['new install (fuel)'] ?? r['new install']) || 0, // sheet header: "New Install (Fuel)"
      OGPS: +r['only gps'] || 0,
      GPS: +r['new gps'] || 0,
      SEN: +r['new sensor'] || 0,
      S: +r.maintenance || 0,
      R: +r.reinstall || 0,
      province: (r.province || '').trim(),
      staff: (r.staff || '').trim(),
    }))
}

/* ---------- small pieces ---------- */

const Icon = ({ d }) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
       strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
)
const ICONS = {
  dash: 'M3 3h7v9H3zM14 3h7v5h-7zM14 12h7v9h-7zM3 16h7v5H3z',
  bolt: 'M13 2 4 14h7l-1 8 9-12h-7z',
  chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  users: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8',
  list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
  menu: 'M4 6h16M4 12h16M4 18h16',
  close: 'M6 6l12 12M18 6 6 18',
}

const cx = (...a) => a.filter(Boolean).join(' ')

// Reusable Tailwind class sets
const inputCls = 'w-full rounded-[10px] border border-line bg-soft px-3 py-2.5 text-sm text-ink sm:w-auto sm:min-w-[150px]'
const btnPrimary = 'rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50'
const btnGhost = 'rounded-xl border border-line px-4 py-2.5 text-sm font-medium text-muted transition hover:text-ink'
const thCls = 'whitespace-nowrap border-b border-line bg-soft px-3.5 py-3 text-left text-xs font-semibold text-muted'
const tdCls = 'border-b border-line px-3.5 py-3'
const tfCls = 'border-t border-line bg-soft px-3.5 py-3 font-bold'
const navCls = on => cx(
  'flex w-full items-center gap-2.5 whitespace-nowrap rounded-[10px] px-3 py-2.5 text-sm font-medium transition',
  on ? 'bg-accent-soft font-semibold text-accent' : 'text-muted hover:bg-soft hover:text-ink')
const segCls = on => cx('rounded-[9px] px-[18px] py-2 text-sm font-medium transition', on ? 'bg-accent text-white' : 'text-muted hover:text-ink')

// true on phones (< 640px); used to make charts fit small screens
function useIsMobile() {
  const q = '(max-width: 639px)'
  const [m, setM] = useState(() => window.matchMedia(q).matches)
  useEffect(() => {
    const mq = window.matchMedia(q)
    const on = e => setM(e.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return m
}

function Card({ icon, title, sub, right, fill, children }) {
  return (
    <section className={cx('min-w-0 overflow-hidden rounded-[18px] border border-line bg-panel shadow-card', fill && 'flex flex-col')}>
      <header className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3.5 sm:px-[18px]">
        <span className="grid h-9 w-9 flex-none place-items-center rounded-[10px] bg-soft text-muted">
          <Icon d={ICONS[icon]} />
        </span>
        <div className="min-w-0 flex-1 basis-40">
          <h2 className="text-[0.98rem] font-semibold">{title}</h2>
          {sub && <p className="mt-0.5 text-[0.8rem] text-muted">{sub}</p>}
        </div>
        {right}
      </header>
      <div className={cx('p-3 sm:p-[18px]', fill && 'flex flex-1 flex-col')}>{children}</div>
    </section>
  )
}

function DarkTip({ active, payload, label, unit = '' }) {
  if (!active || !payload?.length) return null
  const p = payload[0].payload
  return (
    <div className="rounded-[10px] bg-[#16171b] px-3 py-2 text-[0.82rem] text-white shadow-lg">
      <div className="flex items-center gap-2">
        <i className="h-2 w-2 rounded-sm" style={{ background: p.color || 'var(--accent)' }} />
        <b>{payload[0].value}{unit}</b>
        {p.pct !== undefined && <b>{p.pct}%</b>}
        <span className="text-[#b6bac3]">{p.label || label}</span>
      </div>
    </div>
  )
}

function ProvinceBadge({ value }) {
  return (
    <span className={cx('inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold',
      value === 'Yes' ? 'bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300' : 'bg-soft text-muted')}>
      {value}
    </span>
  )
}

// Phone layout for the record tables: one card per record instead of a wide table
function RecordCards({ rows, empty }) {
  if (!rows.length) return <p className="py-6 text-center text-sm text-muted md:hidden">{empty}</p>
  return (
    <ul className="grid gap-2 md:hidden">
      {rows.map((r, i) => (
        <li key={r.id} className="rounded-xl border border-line bg-soft p-3">
          <div className="flex items-start justify-between gap-2">
            <b className="text-sm">{i + 1}. {r.electrician}</b>
            <span className="text-xs text-muted">{r.date}</span>
          </div>
          <p className="mt-1 text-sm text-muted">{r.user}{r.staff ? ` · ${r.staff}` : ''}</p>
          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
            {CATS.filter(c => r[c.key] > 0).map(c => (
              <span key={c.key} className="inline-flex items-center gap-1.5 rounded-full bg-panel px-2.5 py-1 font-medium">
                <i className="h-2 w-2 rounded-sm" style={{ background: c.color }} />{c.label} {r[c.key]}
              </span>
            ))}
            {r.province && <><span className="text-muted">Province</span><ProvinceBadge value={r.province} /></>}
          </div>
        </li>
      ))}
    </ul>
  )
}

export default function App() {
  const [rows, setRows] = useState([])
  const isMobile = useIsMobile()
  const [menuOpen, setMenuOpen] = useState(false) // phone drawer menu
  const [toast, setToast] = useState(null)          // detail card for a clicked "Plans by type" bar: { tech, key }

  // Toast: close with Escape
  useEffect(() => {
    if (!toast) return
    const onKey = e => { if (e.key === 'Escape') setToast(null) }
    window.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = '' }
  }, [toast])

  // Drawer: close with Escape, lock page scroll while open, close when the screen becomes wide
  useEffect(() => {
    if (!menuOpen) return
    const onKey = e => { if (e.key === 'Escape') setMenuOpen(false) }
    window.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = '' }
  }, [menuOpen])
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)')
    const on = e => { if (e.matches) setMenuOpen(false) }
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  const [error, setError] = useState('')
  const [updatedAt, setUpdatedAt] = useState(null)
  const [auth, setAuth] = useState(USE_API ? 'checking' : 'in') // 'checking' | 'out' | 'in'
  const [initial] = useState(defaultRange)
  const [from, setFrom] = useState(initial.from)
  const [to, setTo] = useState(initial.to)
  const [range, setRange] = useState(initial)
  const [tech, setTech] = useState(null)      // null = All electricians
  const [picked, setPicked] = useState(null)  // { tech, key?, date?, src }
  const [mode, setMode] = useState(null)      // 'view' | 'detail'
  const [page, setPage] = useState('dashboard') // 'dashboard' | 'detail' (Plan Detail page)
  const [dFrom, setDFrom] = useState('')
  const [dTo, setDTo] = useState('')
  const [dType, setDType] = useState('')        // '' | 'N' | 'S' | 'R'
  const [dTech, setDTech] = useState('')
  const [dStaff, setDStaff] = useState('')
  const [dSearch, setDSearch] = useState('')
  const [dSort, setDSort] = useState({ key: 'date', dir: 'desc' })
  const [sSort, setSSort] = useState({ key: 'plans', dir: 'desc' }) // Electrician summary sort

  useEffect(() => {
    if (!USE_API) return
    fetch('/api/me', { cache: 'no-store' })
      .then(r => setAuth(r.ok ? 'in' : 'out'))
      .catch(() => setAuth('out'))
  }, [])

  const logout = async () => {
    try { await fetch('/api/logout', { method: 'POST' }) } catch { /* ignore */ }
    setRows([]); setUpdatedAt(null); setPicked(null); setMode(null)
    setAuth('out')
  }

  useEffect(() => {
    if (auth !== 'in') return
    const load = async () => {
      try {
        const url = buildUrl()
        if (!url) throw new Error('Missing VITE_USE_API, VITE_SHEET_ID or VITE_CSV_URL in .env')
        const res = await fetch(url, { cache: 'no-store' })
        if (res.status === 401 && USE_API) { setAuth('out'); return } // session expired
        if (!res.ok) {
          let msg = 'HTTP ' + res.status
          try { const j = await res.json(); if (j.error) msg += ' - ' + j.error } catch { /* not JSON */ }
          throw new Error(msg)
        }
        setRows(parse(await res.text()))
        setUpdatedAt(new Date())
        setError('')
      } catch (e) {
        setError('Could not load the sheet: ' + e.message)
      }
    }
    load()
    const id = setInterval(load, 15000) // every 15 seconds
    const onFocus = () => load()        // also refresh when you return to the tab
    window.addEventListener('focus', onFocus)
    return () => { clearInterval(id); window.removeEventListener('focus', onFocus) }
  }, [auth])

  const techs = useMemo(
    () => [...new Set(rows.map(r => r.electrician).filter(Boolean))], [rows])
  const staffs = useMemo(
    () => [...new Set(rows.map(r => r.staff).filter(Boolean))].sort((a, b) => a.localeCompare(b)), [rows])

  const filtered = useMemo(() => {
    const f = range.from ? toDate(range.from) : null
    const t = range.to ? toDate(range.to) : null
    return rows.filter(r =>
      (!tech || r.electrician === tech) &&
      (!f || (r.d && r.d >= f)) &&
      (!t || (r.d && r.d <= t)))
  }, [rows, tech, range])

  // Top 3 electricians by New Install.
  // Tie on New Install -> more Maintenance ranks higher. Still tied -> more Reinstall ranks higher.
  // Still tied -> name A-Z.
  const top3 = useMemo(() => {
    const f = range.from ? toDate(range.from) : null
    const t = range.to ? toDate(range.to) : null
    const sums = new Map()
    rows.forEach(r => {
      if ((f && !(r.d && r.d >= f)) || (t && !(r.d && r.d <= t))) return
      const e = sums.get(r.electrician) || { name: r.electrician, value: 0, S: 0, R: 0 }
      e.value += r.N
      e.S += r.S
      e.R += r.R
      sums.set(r.electrician, e)
    })
    return [...sums.values()]
      .sort((a, b) => b.value - a.value || b.S - a.S || b.R - a.R || a.name.localeCompare(b.name))
      .slice(0, 3)
  }, [rows, range])

  // Totals for EACH electrician: plans (rows), New Install, Maintenance, Reinstall.
  // Uses the date range only, so every electrician stays visible when one is selected.
  const summary = useMemo(() => {
    const f = range.from ? toDate(range.from) : null
    const t = range.to ? toDate(range.to) : null
    const map = new Map(techs.map(n => [n, { name: n, plans: 0, ...Object.fromEntries(CATS.map(c => [c.key, 0])) }]))
    rows.forEach(r => {
      if ((f && !(r.d && r.d >= f)) || (t && !(r.d && r.d <= t))) return
      const e = map.get(r.electrician)
      if (!e) return
      e.plans += 1
      CATS.forEach(c => { e[c.key] += r[c.key] })
    })
    return [...map.values()].sort((a, b) => {
      const x = a[sSort.key], y = b[sSort.key]
      const c = typeof x === 'string' ? x.localeCompare(y) : x - y
      return (sSort.dir === 'asc' ? c : -c) || a.name.localeCompare(b.name)
    })
  }, [rows, techs, range, sSort])
  const summaryTotal = summary.reduce(
    (a, e) => {
      const o = { plans: a.plans + e.plans }
      CATS.forEach(c => { o[c.key] = a[c.key] + e[c.key] })
      return o
    },
    { plans: 0, ...Object.fromEntries(CATS.map(c => [c.key, 0])) })
  const sortSummary = key =>
    setSSort(s => (s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: key === 'name' ? 'asc' : 'desc' }))

  // Jobs by type: All selected -> one chart per electrician. One selected -> one chart.
  const groups = useMemo(
    () => (tech ? [tech] : techs).map(name => ({
      name,
      totals: totalsOf(filtered.filter(r => r.electrician === name)),
    })).sort(byRank),
    [filtered, tech, techs])

  // Plan chart: Quantity = number of "No" rows.
  // All -> one bar per electrician. One electrician -> one bar per date.
  const planRaw = useMemo(() => {
    if (!tech) {
      return techs.map(name => ({
        label: name, tech: name,
        value: filtered.filter(r => r.electrician === name).length,
      })).sort((a, b) => b.value - a.value || a.label.localeCompare(b.label))
    }
    const byDate = new Map()
    filtered.forEach(r => {
      const e = byDate.get(r.date) || { label: r.date, date: r.date, tech, value: 0, d: r.d }
      e.value += 1
      byDate.set(r.date, e)
    })
    return [...byDate.values()].sort((a, b) => (a.d || 0) - (b.d || 0))
  }, [filtered, tech, techs])

  // Compare with the previous period of the same length (same electrician filter)
  const compare = useMemo(() => {
    const f = range.from ? toDate(range.from) : null
    const t = range.to ? toDate(range.to) : null
    if (!f || !t || t < f) return null
    const days = Math.round((t - f) / DAY) + 1
    const pf = addDays(f, -days), pt = addDays(f, -1)
    const prev = rows.filter(r =>
      (!tech || r.electrician === tech) && r.d && r.d >= pf && r.d <= pt).length
    const pct = prev ? Math.round(((filtered.length - prev) / prev) * 1000) / 10 : null
    return { prev, pct }
  }, [rows, range, tech, filtered])

  // Plans per day inside the selected range (days without plans = 0)
  const daily = useMemo(() => {
    const f = range.from ? toDate(range.from) : null
    const t = range.to ? toDate(range.to) : null
    const counts = new Map()
    filtered.forEach(r => { if (r.d) counts.set(ymd(r.d), (counts.get(ymd(r.d)) || 0) + 1) })
    const out = []
    if (f && t && t >= f && (t - f) / DAY <= 62) {
      for (let d = f; d <= t; d = addDays(d, 1)) {
        out.push({ label: `${d.getDate()}/${d.getMonth() + 1}`, value: counts.get(ymd(d)) || 0 })
      }
    } else {
      [...counts.keys()].sort().forEach(k => {
        const [, m, dd] = k.split('-')
        out.push({ label: `${+dd}/${+m}`, value: counts.get(k) })
      })
    }
    return out
  }, [filtered, range])

  // Percentage = bar quantity / total Plan quantity x 100 (1 decimal)
  const planData = useMemo(() => {
    const total = planRaw.reduce((n, d) => n + d.value, 0)
    return planRaw.map(d => {
      const pct = total ? Math.round((d.value / total) * 1000) / 10 : 0
      return { ...d, pct, pctText: `${pct}%` }
    })
  }, [planRaw])

  // Plan Detail page: ALL electricians, own filters (date, type, electrician)
  const detailAll = useMemo(() => {
    const f = dFrom ? toDate(dFrom) : null
    const t = dTo ? toDate(dTo) : null
    const q = dSearch.trim().toLowerCase()
    const val = (r, k) => (k === 'date' ? (r.d ? r.d.getTime() : 0) : r[k])
    return rows
      .filter(r =>
        (!dTech || r.electrician === dTech) &&
        (!dStaff || r.staff === dStaff) &&
        (!dType || r[dType] > 0) &&
        (!q || r.user.toLowerCase().includes(q)) &&
        (!f || (r.d && r.d >= f)) &&
        (!t || (r.d && r.d <= t)))
      .sort((a, b) => {
        const x = val(a, dSort.key), y = val(b, dSort.key)
        const c = typeof x === 'string' ? x.localeCompare(y) : x - y
        return (dSort.dir === 'asc' ? c : -c) || a.id - b.id
      })
  }, [rows, dFrom, dTo, dType, dTech, dStaff, dSearch, dSort])
  const detailTotals = totalsOf(detailAll)
  const resetDetail = () => {
    setDFrom(''); setDTo(''); setDType(''); setDTech(''); setDStaff(''); setDSearch('')
    setDSort({ key: 'date', dir: 'desc' })
  }
  const sortBy = key =>
    setDSort(s => (s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'asc' }))

  // Export exactly what the table shows (filters + sort) as CSV; BOM keeps Khmer correct in Excel
  const exportCsv = () => {
    const head = ['No', 'Date', 'Electrician', 'User', ...CATS.map(c => c.label), 'Province', 'Staff']
    const lines = [head, ...detailAll.map((r, i) => [i + 1, r.date, r.electrician, r.user, ...CATS.map(c => r[c.key]), r.province, r.staff])]
    const blob = new Blob(['\uFEFF' + lines.map(l => l.map(csvCell).join(',')).join('\r\n')],
      { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `plan-detail-${ymd(new Date())}.csv`
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
  }

  const chooseTech = name => { setPage('dashboard'); setTech(name); setPicked(null); setMode(null); setToast(null) }
  const pickType = (name, key) => { setPicked({ src: 'type', tech: name, key }); setMode(null); setToast({ tech: name, key }) }
  const pickPlan = d => { setPicked({ src: 'plan', tech: d.tech, date: d.date }); setMode(null) }

  const cat = picked?.key && CATS.find(c => c.key === picked.key)

  // Toast detail: records of this electrician that have this plan type, newest first
  const toastCat = toast && CATS.find(c => c.key === toast.key)
  const toastRows = toast
    ? filtered.filter(r => r.electrician === toast.tech && r[toast.key] > 0)
        .sort((a, b) => (b.d || 0) - (a.d || 0) || a.id - b.id)
    : []
  const toastQty = toast ? toastRows.reduce((n, r) => n + r[toast.key], 0) : 0
  const toastAll = toast
    ? filtered.filter(r => r.electrician === toast.tech)
        .reduce((n, r) => n + CATS.reduce((m, c) => m + r[c.key], 0), 0)
    : 0
  const toastShare = toastAll ? Math.round((toastQty / toastAll) * 1000) / 10 : 0

  // Detail = same table as before
  const detailRows = picked
    ? filtered.filter(r =>
        r.electrician === picked.tech &&
        (!picked.key || r[picked.key] > 0) &&
        (!picked.date || r.date === picked.date))
    : []

  // View = bar chart Plan: how much New install / Maintenance / Reinstall
  const viewData = picked
    ? totalsOf(filtered.filter(r =>
        r.electrician === picked.tech && (!picked.date || r.date === picked.date)))
    : []

  const overview = totalsOf(filtered)
  const overviewSum = overview.reduce((n, c) => n + c.value, 0)

  if (auth === 'checking') return <div className="grid min-h-svh place-items-center text-sm text-muted">Loading...</div>
  if (auth === 'out') return <LoginPage onSuccess={() => setAuth('in')} />

  const go = fn => () => { fn(); setMenuOpen(false) } // run the action and close the drawer

  // 5 category labels are long: tilt them so they never overlap
  // padding.left keeps the first tilted label (e.g. "New Install (Fuel)") from being cut off
  const tiltAxis = { angle: -30, textAnchor: 'end', height: 56, interval: 0, padding: { left: 24 } }

  const axisProps = isMobile
    ? { angle: -40, textAnchor: 'end', height: 58, interval: 0 }
    : { interval: 0 }

  return (
    <div className="mx-auto min-h-svh max-w-[1320px] bg-soft lg:my-4 lg:grid lg:min-h-[calc(100svh-2rem)] lg:grid-cols-[232px_1fr] lg:overflow-hidden lg:rounded-3xl lg:shadow-card">
      {/* Phone: top bar with a hamburger button */}
      <div className="sticky top-0 z-20 flex items-center gap-3 border-b border-line bg-panel px-3 py-2.5 lg:hidden">
        <button onClick={() => setMenuOpen(true)} aria-label="Open menu" aria-expanded={menuOpen} aria-controls="sidebar"
                className="grid h-10 w-10 flex-none place-items-center rounded-xl border border-line text-ink transition hover:bg-soft">
          <Icon d={ICONS.menu} />
        </button>
        <a href="/" className="grid h-8 w-8 flex-none place-items-center rounded-[10px] bg-ink text-panel" aria-label="Home">
          <Icon d={ICONS.bolt} />
        </a>
        <b className="text-[1.02rem]">ElectricHub</b>
        <span className="ml-auto truncate text-xs text-muted">{page === 'detail' ? 'Plan Detail' : page === 'summary' ? 'Electrician Summary' : tech || 'Dashboard'}</span>
      </div>

      {/* Dark overlay behind the drawer (phone only) */}
      {menuOpen && <div className="fixed inset-0 z-30 bg-black/50 lg:hidden" onClick={() => setMenuOpen(false)} aria-hidden="true" />}

      {/* Sidebar: slide-in drawer on phones, fixed column on desktop */}
      <aside id="sidebar"
             className={cx(
               'fixed inset-y-0 left-0 z-40 flex w-72 max-w-[85vw] flex-col overflow-y-auto border-r border-line bg-panel p-5 shadow-xl transition-[transform,visibility] duration-200',
               'lg:visible lg:static lg:z-auto lg:w-auto lg:max-w-none lg:translate-x-0 lg:overflow-visible lg:shadow-none',
               menuOpen ? 'visible translate-x-0' : 'invisible -translate-x-full')}>
        <div className="flex items-center justify-between px-2 pb-4">
          <div className="flex items-center gap-2.5">
            <a href="/" className="grid h-[34px] w-[34px] place-items-center rounded-[10px] bg-ink text-panel" aria-label="Home">
              <Icon d={ICONS.bolt} />
            </a>
            <b className="text-[1.05rem]">ElectricHub</b>
          </div>
          <button onClick={() => setMenuOpen(false)} aria-label="Close menu"
                  className="grid h-9 w-9 place-items-center rounded-xl text-muted transition hover:bg-soft hover:text-ink lg:hidden">
            <Icon d={ICONS.close} />
          </button>
        </div>

        <p className="mx-2.5 mb-1.5 mt-2 text-xs text-muted">Management</p>
        <nav className="flex flex-col gap-0.5">
          <button className={navCls(page === 'dashboard' && !tech)} onClick={go(() => chooseTech(null))}>
            <Icon d={ICONS.dash} /> Dashboard
          </button>
          <button className={navCls(page === 'summary')} onClick={go(() => setPage('summary'))}>
            <Icon d={ICONS.chart} /> Electrician Summary
          </button>
          <button className={navCls(page === 'detail')} onClick={go(() => setPage('detail'))}>
            <Icon d={ICONS.list} /> Plan Detail
          </button>

          <p className="mx-2.5 mb-1.5 mt-3.5 text-xs text-muted">Electricians</p>
          {techs.map(t => (
            <button key={t} className={navCls(page === 'dashboard' && tech === t)} onClick={go(() => chooseTech(t))}>
              <Icon d={ICONS.users} /> {t}
            </button>
          ))}
        </nav>

        <div className="mt-auto pt-4">
          <div className="flex items-center gap-2.5 border-t border-line p-2.5">
            <a href="/" className="grid h-7 w-7 place-items-center rounded-lg bg-accent text-white" aria-label="Home">
              <Icon d={ICONS.bolt} />
            </a>
            <div className="grid"><small className="text-[0.7rem] text-muted">Workspace</small><b className="text-[0.85rem]">Electric Plan</b></div>
          </div>
          {USE_API && <button className={navCls(false)} onClick={logout}>Sign out</button>}
        </div>
      </aside>

      <main className="flex min-w-0 flex-col gap-4 p-3 sm:p-4 lg:p-5">
        <header className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[14px] border border-line bg-panel px-4 py-3 shadow-card">
            <span className={cx('h-[9px] w-[9px] rounded-full',
              error ? 'bg-red-500 shadow-[0_0_0_4px_rgba(239,68,68,.18)]' : 'bg-[#22c58b] shadow-[0_0_0_4px_rgba(34,197,139,.18)]')} />
            <b>Installations</b>
            <span className="text-sm text-muted">{page === 'detail' ? 'Plan Detail' : page === 'summary' ? 'Electrician Summary' : tech || 'All electricians'}</span>
            <span className="border-l border-line pl-3 text-xs text-muted">
              Last updated {updatedAt ? updatedAt.toLocaleTimeString() : '...'}
            </span>
          </div>

          {(page === 'dashboard' || page === 'summary') && (
            <div className="grid grid-cols-2 items-end gap-2 rounded-[14px] border border-line bg-panel p-2.5 shadow-card sm:flex sm:items-center sm:p-1.5 sm:pl-3.5">
              <label className="grid gap-1 text-xs text-muted sm:flex sm:items-center sm:gap-2 sm:text-sm">From
                <input type="date" value={from} onChange={e => setFrom(e.target.value)}
                       className="w-full rounded-lg bg-soft px-2.5 py-2 text-sm text-ink sm:w-auto" />
              </label>
              <label className="grid gap-1 text-xs text-muted sm:flex sm:items-center sm:gap-2 sm:text-sm">To
                <input type="date" value={to} onChange={e => setTo(e.target.value)}
                       className="w-full rounded-lg bg-soft px-2.5 py-2 text-sm text-ink sm:w-auto" />
              </label>
              <button className={cx(btnPrimary, 'col-span-2 sm:col-auto')} onClick={() => setRange({ from, to })}>Apply</button>
            </div>
          )}
        </header>

        {error && <p className="rounded-xl bg-red-50 px-3.5 py-2.5 text-red-600 dark:bg-red-950 dark:text-red-300" role="alert">{error}</p>}

        {page === 'dashboard' && (
          <>
            <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(260px,1fr)]">
              <Card fill icon="chart" title="Plan" sub="Quantity by No. Select a bar for View or Detail."
                    right={
                      <div className="grid justify-items-end gap-0.5">
                        <div className="flex items-baseline gap-1.5">
                          <b className="text-[1.7rem] leading-none tracking-tight">{filtered.length}</b>
                          <span className="text-sm text-muted">plans</span>
                        </div>
                        {compare && (
                          <small className={cx('text-[0.78rem] font-semibold',
                            compare.pct === null ? 'text-muted' : compare.pct >= 0 ? 'text-green-600' : 'text-red-600')}>
                            {compare.pct === null
                              ? `Previous period: ${compare.prev}`
                              : `${compare.pct > 0 ? '↑' : compare.pct < 0 ? '↓' : '→'} ${Math.abs(compare.pct)}% vs previous period (${compare.prev})`}
                          </small>
                        )}
                      </div>}>
                {planData.length ? (
                  <div className="relative min-h-[270px] flex-1 sm:min-h-[300px]">
                    <div className="absolute inset-0">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={planData} margin={{ top: 22, right: 8, left: -18, bottom: 0 }}>
                          <CartesianGrid vertical={false} strokeDasharray="3 4" stroke="var(--line)" />
                          <XAxis dataKey="label" tickLine={false} axisLine={false} {...axisProps} />
                          <YAxis allowDecimals={false} tickLine={false} axisLine={false} />
                          <Tooltip content={<DarkTip unit=" plans" />} cursor={false} />
                          <Bar dataKey="value" radius={[8, 8, 0, 0]} cursor="pointer" maxBarSize={56} onClick={pickPlan}>
                            <LabelList dataKey="value" position="top" />
                            <LabelList dataKey="pctText" content={({ x, y, width, height, value }) =>
                              Number(height) >= 20 && Number(width) >= 30 ? (
                                <text x={Number(x) + Number(width) / 2} y={Number(y) + Number(height) / 2}
                                      textAnchor="middle" dominantBaseline="central"
                                      className="pointer-events-none fill-ink text-[11px] font-semibold sm:text-[13px]">
                                  {value}
                                </text>
                              ) : null} />
                            {planData.map(d => {
                              const on = picked?.src === 'plan' && picked.tech === d.tech && picked.date === d.date
                              return <Cell key={d.label} className={on ? 'fill-accent' : 'fill-bar transition-colors hover:fill-accent'} />
                            })}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                ) : <p className="text-sm text-muted">No data yet.</p>}
              </Card>

              <div className="flex min-w-0 flex-col gap-4">
                <Card icon="list" title="Plan overview" sub="Spread across all plan types">
                  <p className="mb-3 font-semibold">Plans <span className="font-medium text-muted">({overviewSum})</span></p>
                  <div className="mb-[18px] flex h-2.5 gap-1.5">
                    {overview.map(c => (
                      <i key={c.key} className="min-w-1.5 rounded-full" style={{ flexGrow: c.value || 0.001, background: c.color }} />
                    ))}
                  </div>
                  <ul className="grid gap-3">
                    {overview.map(c => (
                      <li key={c.key} className="flex items-center justify-between text-[0.92rem]">
                        <span className="flex items-center gap-2.5 text-muted">
                          <i className="inline-block h-2.5 w-2.5 rounded-[3px]" style={{ background: c.color }} />{c.label}
                        </span>
                        <b>{c.value}</b>
                      </li>
                    ))}
                  </ul>
                </Card>

                <Card icon="users" title="Top 3 New Install (Fuel)" sub="Electricians with the most new installs (Fuel)">
                  {top3.length ? (
                    <ol className="grid gap-1.5">
                      {top3.map((e, i) => {
                        const tip = `${e.name}: ${e.value} new install${e.value === 1 ? '' : 's'} (Fuel)`
                        return (
                          <li key={e.name}>
                            <button onClick={() => chooseTech(e.name)} aria-label={`${tip}. Open dashboard`}
                                    className="group relative flex w-full items-center gap-3 rounded-xl p-2 text-left transition hover:bg-soft">
                              <span className={cx('grid h-[30px] w-[30px] flex-none place-items-center rounded-full text-[0.85rem] font-bold text-white',
                                ['bg-amber-500', 'bg-slate-400', 'bg-orange-700'][i])}>{i + 1}</span>
                              <span className="grid min-w-0 flex-1 gap-1.5">
                                <b className="truncate text-[0.92rem]">{e.name}</b>
                                <span className="block h-1.5 overflow-hidden rounded-full bg-line">
                                  <i className="block h-full rounded-full bg-accent"
                                     style={{ width: `${top3[0].value ? (e.value / top3[0].value) * 100 : 0}%` }} />
                                </span>
                              </span>
                              <span role="tooltip"
                                    className="pointer-events-none absolute bottom-[calc(100%-4px)] left-12 z-10 hidden whitespace-nowrap rounded-lg bg-[#16171b] px-2.5 py-1.5 text-[0.8rem] font-semibold text-white shadow-lg group-hover:block group-focus-visible:block">
                                {tip}
                              </span>
                            </button>
                          </li>
                        )
                      })}
                    </ol>
                  ) : <p className="text-sm text-muted">No data yet.</p>}
                </Card>
              </div>
            </div>

            <Card icon="chart" title="Daily trend" sub="Plans per day in the selected range">
              {daily.length ? (
                <ResponsiveContainer width="100%" height={isMobile ? 190 : 220}>
                  <BarChart data={daily} margin={{ top: 20, right: 8, left: -18, bottom: 0 }}>
                    <CartesianGrid vertical={false} strokeDasharray="3 4" stroke="var(--line)" />
                    <XAxis dataKey="label" tickLine={false} axisLine={false} interval="preserveStartEnd" />
                    <YAxis allowDecimals={false} tickLine={false} axisLine={false} />
                    <Tooltip content={<DarkTip unit=" plans" />} cursor={false} />
                    <Bar dataKey="value" radius={[6, 6, 0, 0]} maxBarSize={28}>
                      <LabelList dataKey="value" position="top" formatter={v => (v ? v : '')} />
                      {daily.map((d, i) => <Cell key={i} className="fill-bar" />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              ) : <p className="text-sm text-muted">No data in this range.</p>}
            </Card>

            <Card icon="bolt" title="Plans by type" sub="Select a bar to see the plan or the job list.">
              <div className={groups.length > 1 ? 'grid gap-3.5 sm:grid-cols-2 xl:grid-cols-3' : ''}>
                {groups.map(g => (
                  <div key={g.name} className={groups.length > 1 ? 'rounded-[14px] border border-line px-3 pb-1.5 pt-3.5 sm:px-3.5' : ''}>
                    {groups.length > 1 && <h3 className="mb-1 text-[0.92rem] font-semibold">{g.name}</h3>}
                    <ResponsiveContainer width="100%" height={groups.length > 1 ? 240 : 300}>
                      <BarChart data={g.totals} margin={{ top: 20, right: 8, left: -18, bottom: 0 }}>
                        <CartesianGrid vertical={false} strokeDasharray="3 4" stroke="var(--line)" />
                        <XAxis dataKey="label" tickLine={false} axisLine={false} {...tiltAxis} />
                        <YAxis allowDecimals={false} tickLine={false} axisLine={false} />
                        <Tooltip content={<DarkTip />} cursor={false} />
                        <Bar dataKey="value" radius={[8, 8, 0, 0]} cursor="pointer" maxBarSize={56}
                             onClick={d => pickType(g.name, d.key)}>
                          <LabelList dataKey="value" position="top" />
                          {g.totals.map(c => (
                            <Cell key={c.key} fill={c.color}
                              fillOpacity={picked?.src !== 'type' || (picked.tech === g.name && picked.key === c.key) ? 1 : 0.35} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                ))}
                {!groups.length && <p className="text-sm text-muted">No data yet.</p>}
              </div>
            </Card>

            {picked && (
              <div className="inline-flex max-w-full flex-wrap items-center gap-1 self-start rounded-xl border border-line bg-panel p-1 text-sm text-muted shadow-card"
                   role="group" aria-label="Options">
                <span className="px-3 font-semibold text-ink">
                  {picked.tech}{cat ? `: ${cat.label}` : ''}{picked.date ? `: ${picked.date}` : ''}
                </span>
                {/* <button className={segCls(mode === 'view')} onClick={() => setMode('view')}>View</button> */}
                <button className={segCls(mode === 'detail')} onClick={() => setMode('detail')}>Detail</button>
              </div>
            )}

            {mode === 'view' && (
              <Card icon="chart" title={`Plan: ${picked.tech}`}
                    sub={picked.date ? `Date ${picked.date}` : CATS.map(c => c.label).join(', ')}>
                <ResponsiveContainer width="100%" height={isMobile ? 240 : 300}>
                  <BarChart data={viewData} margin={{ top: 22, right: 8, left: -18, bottom: 0 }}>
                    <CartesianGrid vertical={false} strokeDasharray="3 4" stroke="var(--line)" />
                    <XAxis dataKey="label" tickLine={false} axisLine={false} {...(isMobile ? tiltAxis : { interval: 0 })} />
                    <YAxis allowDecimals={false} tickLine={false} axisLine={false} />
                    <Tooltip content={<DarkTip />} cursor={false} />
                    <Bar dataKey="value" radius={[8, 8, 0, 0]} maxBarSize={72}>
                      <LabelList dataKey="value" position="top" />
                      {viewData.map(c => <Cell key={c.key} fill={c.color} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </Card>
            )}

            {mode === 'detail' && (
              <Card icon="list" title={`${picked.tech}${cat ? ': ' + cat.label : ''} plans`}
                    sub={`${detailRows.length} records`}>
                <RecordCards rows={detailRows} empty="No plans match these filters." />
                <div className="hidden overflow-x-auto rounded-xl border border-line md:block">
                  <table className="w-full min-w-[1100px] border-collapse text-sm">
                    <thead>
                      <tr>
                        {['No', 'Date', 'Electrician', 'User', ...CATS.map(c => c.label), 'Province', 'Staff'].map(h => (
                          <th key={h} className={thCls}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {detailRows.map((r, i) => (
                        <tr key={r.id} className="hover:bg-soft">
                          <td className={tdCls}>{i + 1}</td><td className={tdCls}>{r.date}</td>
                          <td className={tdCls}>{r.electrician}</td><td className={tdCls}>{r.user}</td>
                          {CATS.map(c => <td key={c.key} className={tdCls}>{r[c.key]}</td>)}
                          <td className={tdCls}><ProvinceBadge value={r.province} /></td>
                          <td className={tdCls}>{r.staff || '-'}</td>
                        </tr>
                      ))}
                      {!detailRows.length && <tr><td className={tdCls} colSpan={6 + CATS.length}>No plans match these filters.</td></tr>}
                    </tbody>
                  </table>
                </div>
              </Card>
            )}
          </>
        )}

        {page === 'summary' && (
          <Card icon="users" title="Electrician summary"
                sub="Total plans and every plan type for each electrician">
            {summary.length ? (
              <>
                {/* Phone: one card per electrician */}
                <ul className="grid gap-2 md:hidden">
                  {summary.map(e => (
                    <li key={e.name}>
                      <button onClick={() => chooseTech(e.name)}
                              className="w-full rounded-xl border border-line bg-soft p-3 text-left transition hover:border-accent">
                        <div className="flex items-center justify-between gap-2">
                          <b className="text-sm">{e.name}</b>
                          <span className="text-sm"><b>{e.plans}</b> <span className="text-muted">plans</span></span>
                        </div>
                        <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
                          {CATS.map(c => (
                            <span key={c.key} className="inline-flex items-center gap-1.5 rounded-full bg-panel px-2.5 py-1 font-medium">
                              <i className="h-2 w-2 rounded-sm" style={{ background: c.color }} />{c.label} {e[c.key]}
                            </span>
                          ))}
                        </div>
                      </button>
                    </li>
                  ))}
                  <li className="rounded-xl border border-line bg-panel p-3">
                    <div className="flex items-center justify-between"><b className="text-sm">Total</b>
                      <span className="text-sm"><b>{summaryTotal.plans}</b> <span className="text-muted">plans</span></span></div>
                    <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
                      {CATS.map(c => (
                        <span key={c.key} className="inline-flex items-center gap-1.5 rounded-full bg-soft px-2.5 py-1 font-medium">
                          <i className="h-2 w-2 rounded-sm" style={{ background: c.color }} />{c.label} {summaryTotal[c.key]}
                        </span>
                      ))}
                    </div>
                  </li>
                </ul>

                {/* Tablet / desktop: table */}
                <div className="hidden overflow-x-auto rounded-xl border border-line md:block">
                  <table className="w-full min-w-[800px] border-collapse text-sm">
                    <thead>
                      <tr>
                        {[['name', 'Electrician'], ['plans', 'Plans'], ...CATS.map(c => [c.key, c.label])].map(([key, label]) => (
                          <th key={key} className={cx(thCls, key !== 'name' && 'text-right')}
                              aria-sort={sSort.key === key ? (sSort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
                            <button className="whitespace-nowrap font-semibold hover:text-ink" onClick={() => sortSummary(key)}>
                              {label}<span>{sSort.key === key ? (sSort.dir === 'asc' ? ' ▲' : ' ▼') : ''}</span>
                            </button>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {summary.map(e => (
                        <tr key={e.name} className="hover:bg-soft">
                          <td className={tdCls}>
                            <button className="font-medium hover:text-accent" onClick={() => chooseTech(e.name)}>{e.name}</button>
                          </td>
                          <td className={cx(tdCls, 'text-right font-semibold tabular-nums')}>{e.plans}</td>
                          {CATS.map(c => <td key={c.key} className={cx(tdCls, 'text-right tabular-nums')}>{e[c.key]}</td>)}
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr>
                        <td className={tfCls}>Total</td>
                        <td className={cx(tfCls, 'text-right tabular-nums')}>{summaryTotal.plans}</td>
                        {CATS.map(c => <td key={c.key} className={cx(tfCls, 'text-right tabular-nums')}>{summaryTotal[c.key]}</td>)}
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </>
            ) : <p className="text-sm text-muted">No data yet.</p>}
          </Card>
        )}

        {page === 'detail' && (
          <Card icon="list" title="Plan Detail" sub="All electricians. Filter by date, type and electrician."
                right={
                  <div className="flex items-baseline gap-1.5">
                    <b className="text-[1.7rem] leading-none tracking-tight">{detailAll.length}</b>
                    <span className="text-sm text-muted">records</span>
                  </div>}>
            <div className="mb-3.5 grid grid-cols-2 items-end gap-3 sm:flex sm:flex-wrap">
              <label className="grid gap-1.5 text-xs font-medium text-muted">From
                <input type="date" className={inputCls} value={dFrom} onChange={e => setDFrom(e.target.value)} />
              </label>
              <label className="grid gap-1.5 text-xs font-medium text-muted">To
                <input type="date" className={inputCls} value={dTo} onChange={e => setDTo(e.target.value)} />
              </label>
              <label className="grid gap-1.5 text-xs font-medium text-muted">Type
                <select className={inputCls} value={dType} onChange={e => setDType(e.target.value)}>
                  <option value="">All types</option>
                  {CATS.map(c => <option key={c.key} value={c.key}>{c.label}</option>)}
                </select>
              </label>
              <label className="grid gap-1.5 text-xs font-medium text-muted">Electrician
                <select className={inputCls} value={dTech} onChange={e => setDTech(e.target.value)}>
                  <option value="">All electricians</option>
                  {techs.map(t => <option key={t} value={t}>{t}</option>)}
                </select>
              </label>
              {staffs.length > 0 && (
                <label className="grid gap-1.5 text-xs font-medium text-muted">Staff
                  <select className={inputCls} value={dStaff} onChange={e => setDStaff(e.target.value)}>
                    <option value="">All staff</option>
                    {staffs.map(t => <option key={t} value={t}>{t}</option>)}
                  </select>
                </label>
              )}
              <label className="col-span-2 grid gap-1.5 text-xs font-medium text-muted sm:col-auto">Search user
                <input type="search" className={inputCls} placeholder="Type a name..." value={dSearch}
                       onChange={e => setDSearch(e.target.value)} />
              </label>
              <button className={cx(btnGhost, 'w-full sm:w-auto')} onClick={resetDetail}>Reset</button>
              <button className={cx(btnPrimary, 'w-full sm:w-auto')} onClick={exportCsv} disabled={!detailAll.length}>Export CSV</button>
            </div>

            <div className="mb-3.5 flex flex-wrap gap-2">
              {detailTotals.map(c => (
                <span key={c.key} className="inline-flex items-center gap-2 rounded-full bg-soft px-3.5 py-1.5 text-[0.85rem] text-muted">
                  <i className="h-2 w-2 rounded-sm" style={{ background: c.color }} />{c.label} <b className="text-ink">{c.value}</b>
                </span>
              ))}
            </div>

            <RecordCards rows={detailAll} empty="No records match these filters." />

            <div className="hidden overflow-x-auto rounded-xl border border-line md:block">
              <table className="w-full min-w-[1100px] border-collapse text-sm">
                <thead>
                  <tr>
                    <th className={thCls}>No</th>
                    {[['date', 'Date'], ['electrician', 'Electrician'], ['user', 'User'],
                      ...CATS.map(c => [c.key, c.label]), ['province', 'Province'], ['staff', 'Staff']].map(([key, label]) => (
                      <th key={key} className={thCls}
                          aria-sort={dSort.key === key ? (dSort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
                        <button className="whitespace-nowrap font-semibold hover:text-ink" onClick={() => sortBy(key)}>
                          {label}<span>{dSort.key === key ? (dSort.dir === 'asc' ? ' ▲' : ' ▼') : ''}</span>
                        </button>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {detailAll.map((r, i) => (
                    <tr key={r.id} className="hover:bg-soft">
                      <td className={tdCls}>{i + 1}</td><td className={tdCls}>{r.date}</td>
                      <td className={tdCls}>{r.electrician}</td><td className={tdCls}>{r.user}</td>
                      {CATS.map(c => <td key={c.key} className={tdCls}>{r[c.key]}</td>)}
                      <td className={tdCls}><ProvinceBadge value={r.province} /></td>
                      <td className={tdCls}>{r.staff || '-'}</td>
                    </tr>
                  ))}
                  {!detailAll.length && <tr><td className={tdCls} colSpan={6 + CATS.length}>No records match these filters.</td></tr>}
                </tbody>
                {detailAll.length > 0 && (
                  <tfoot>
                    <tr>
                      <td className={tfCls} colSpan="4">Total</td>
                      {detailTotals.map(c => <td key={c.key} className={tfCls}>{c.value}</td>)}
                      <td className={tfCls}></td><td className={tfCls}></td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </Card>
        )}

        <footer className="mt-auto flex flex-col gap-1 border-t border-line px-1 pt-3.5 text-[0.8rem] text-muted sm:flex-row sm:flex-wrap sm:justify-between">
          <span>© {new Date().getFullYear()} ElectricHub · Electric Plan Dashboard</span>
          <span>
            Data from Google Sheets · refreshes every 15 s
            {updatedAt ? ` · Last updated ${updatedAt.toLocaleTimeString()}` : ''}
          </span>
        </footer>
      </main>

      {/* Detail dialog (centered) for a clicked "Plans by type" bar */}
      {toast && toastCat && (
        <div className="fixed inset-0 z-50 grid place-items-center p-4">
          <div className="absolute inset-0 bg-black/55" onClick={() => setToast(null)} aria-hidden="true" />
          <div role="dialog" aria-modal="true" aria-label={`${toast.tech}: ${toastCat.label} detail`}
               className="toast-in relative flex max-h-[85svh] w-full max-w-[800px] flex-col overflow-hidden rounded-2xl border border-line bg-panel shadow-2xl">
            <div className="flex flex-none items-start gap-3 border-b border-line px-5 py-4">
              <i className="mt-1.5 h-3.5 w-3.5 flex-none rounded" style={{ background: toastCat.color }} />
              <div className="min-w-0 flex-1">
                <h3 className="truncate text-lg font-semibold">{toast.tech}</h3>
                <p className="text-sm text-muted">{toastCat.label}</p>
              </div>
              <button onClick={() => setToast(null)} aria-label="Close" autoFocus
                      className="grid h-9 w-9 flex-none place-items-center rounded-xl border border-line text-muted transition hover:bg-soft hover:text-ink">
                <Icon d={ICONS.close} />
              </button>
            </div>

            <div className="grid flex-none grid-cols-3 gap-3 px-5 py-4 text-center">
              {[['Total', toastQty], ['Plans', toastRows.length], ['Share', `${toastShare}%`]].map(([label, value]) => (
                <div key={label} className="rounded-xl bg-soft px-2 py-3">
                  <b className="block text-2xl leading-tight tracking-tight">{value}</b>
                  <span className="text-xs text-muted">{label}</span>
                </div>
              ))}
            </div>

            {toastRows.length ? (
              <div className="min-h-0 flex-1 overflow-auto border-t border-line">
                {/* Phone: compact list */}
                <ul className="sm:hidden">
                  {toastRows.map(r => (
                    <li key={r.id} className="border-b border-line px-4 py-3 last:border-b-0">
                      <div className="flex items-center justify-between gap-2">
                        <b className="min-w-0 truncate text-sm">{r.user}</b>
                        <b className="flex-none text-sm">{r[toast.key]}</b>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                        <span>{r.date}</span>
                        {r.staff && <span>· {r.staff}</span>}
                        {r.province && <><span>· Province</span><ProvinceBadge value={r.province} /></>}
                      </div>
                    </li>
                  ))}
                </ul>

                {/* Tablet / desktop: clean table with a sticky header */}
                <table className="hidden w-full border-collapse text-sm sm:table">
                  <thead>
                    <tr>
                      {['No', 'Date', 'User', 'Staff', toastCat.label, 'Province'].map((h, i) => (
                        <th key={h} className={cx('sticky top-0 whitespace-nowrap border-b border-line bg-soft px-4 py-2.5 text-xs font-semibold text-muted',
                          i === 4 ? 'text-right' : 'text-left')}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {toastRows.map((r, i) => (
                      <tr key={r.id} className="hover:bg-soft">
                        <td className="border-b border-line px-4 py-2.5 text-muted">{i + 1}</td>
                        <td className="whitespace-nowrap border-b border-line px-4 py-2.5">{r.date}</td>
                        <td className="border-b border-line px-4 py-2.5 font-medium">{r.user}</td>
                        <td className="border-b border-line px-4 py-2.5">{r.staff || '-'}</td>
                        <td className="border-b border-line px-4 py-2.5 text-right font-semibold tabular-nums">{r[toast.key]}</td>
                        <td className="border-b border-line px-4 py-2.5">{r.province ? <ProvinceBadge value={r.province} /> : '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td colSpan="4" className="sticky bottom-0 bg-soft px-4 py-2.5 font-bold">Total</td>
                      <td className="sticky bottom-0 bg-soft px-4 py-2.5 text-right font-bold tabular-nums">{toastQty}</td>
                      <td className="sticky bottom-0 bg-soft px-4 py-2.5"></td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            ) : (
              <p className="border-t border-line px-5 py-8 text-center text-sm text-muted">No records in this date range.</p>
            )}

            <p className="flex-none border-t border-line px-5 py-2.5 text-xs text-muted">
              Total = sum of this plan type. Share = of this electrician's units in the selected date range.
            </p>
          </div>
        </div>
      )}
    </div>
  )
}
