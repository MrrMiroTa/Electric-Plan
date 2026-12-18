import { useState } from 'react'

const field = 'grid gap-1.5 text-[0.82rem] font-medium text-muted'
const input = 'w-full rounded-[10px] border border-line bg-soft px-3 py-3 text-base text-ink sm:text-[0.95rem]'

export default function LoginPage({ onSuccess }) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const submit = async e => {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      })
      if (res.ok) { setPassword(''); onSuccess(); return }
      let msg = 'Sign in failed (HTTP ' + res.status + ')'
      try { const j = await res.json(); if (j.error) msg = j.error } catch { /* not JSON */ }
      setError(msg)
    } catch {
      setError('Cannot reach the server. Check your connection.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid min-h-svh place-items-center p-4">
      <form onSubmit={submit}
            className="grid w-full max-w-[400px] gap-3.5 rounded-[22px] border border-line bg-panel p-5 shadow-card sm:p-7">
        <div className="flex items-center gap-2.5 text-[1.05rem]">
          <span className="grid h-[34px] w-[34px] place-items-center rounded-[10px] bg-ink text-panel">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                 strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M13 2 4 14h7l-1 8 9-12h-7z" />
            </svg>
          </span>
          <b>ElectricHub</b>
        </div>
        <h1 className="mt-1.5 text-2xl font-semibold tracking-tight">Sign in</h1>
        <p className="-mt-1.5 text-sm text-muted">Enter your username and password to open the dashboard.</p>

        <label className={field}>Username
          <input type="text" className={input} autoComplete="username" value={username} autoFocus required
                 onChange={e => setUsername(e.target.value)} />
        </label>

        <label className={field}>Password
          <span className="relative block">
            <input type={show ? 'text' : 'password'} className={input + ' pr-16'} autoComplete="current-password"
                   value={password} required onChange={e => setPassword(e.target.value)} />
            <button type="button" onClick={() => setShow(v => !v)}
                    aria-label={show ? 'Hide password' : 'Show password'}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg px-2 py-1.5 text-[0.82rem] font-semibold text-accent">
              {show ? 'Hide' : 'Show'}
            </button>
          </span>
        </label>

        {error && (
          <p role="alert" className="rounded-[10px] bg-red-50 px-3 py-2.5 text-sm text-red-600 dark:bg-red-950 dark:text-red-300">{error}</p>
        )}

        <button type="submit" disabled={busy}
                className="mt-1 w-full rounded-xl bg-accent px-5 py-3 text-sm font-semibold text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50">
          {busy ? 'Signing in...' : 'Sign in'}
        </button>
      </form>
    </div>
  )
}
