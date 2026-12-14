import { useState } from 'react'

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
    <div className="login-wrap">
      <form className="login-card" onSubmit={submit}>
        <div className="login-brand">
          <span className="logo">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                 strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M13 2 4 14h7l-1 8 9-12h-7z" />
            </svg>
          </span>
          <b>ElectricHub</b>
        </div>
        <h1>Sign in</h1>
        <p className="login-sub">Enter your username and password to open the dashboard.</p>

        <label>Username
          <input type="text" autoComplete="username" value={username} autoFocus required
                 onChange={e => setUsername(e.target.value)} />
        </label>

        <label>Password
          <span className="pw">
            <input type={show ? 'text' : 'password'} autoComplete="current-password"
                   value={password} required onChange={e => setPassword(e.target.value)} />
            <button type="button" className="pw-toggle" onClick={() => setShow(v => !v)}
                    aria-label={show ? 'Hide password' : 'Show password'}>
              {show ? 'Hide' : 'Show'}
            </button>
          </span>
        </label>

        {error && <p className="login-error" role="alert">{error}</p>}

        <button className="apply login-btn" type="submit" disabled={busy}>
          {busy ? 'Signing in...' : 'Sign in'}
        </button>
      </form>
    </div>
  )
}
