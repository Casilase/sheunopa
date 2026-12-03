import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import { supabase } from '../lib/supabase'
import { Err } from '../components/ui.jsx'

export default function Auth() {
  const { user } = useAuth()
  const nav = useNavigate()
  const [mode, setMode] = useState('in')
  const [f, setF] = useState({ name: '', phone: '', email: '', password: '' })
  const [err, setErr] = useState(null)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  if (user) return <Navigate to="/" replace />
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })

  const submit = async (e) => {
    e.preventDefault(); setErr(null); setMsg(''); setBusy(true)
    try {
      if (mode === 'up') {
        const { data, error } = await supabase.auth.signUp({ email: f.email, password: f.password, options: { data: { name: f.name, phone: f.phone } } })
        if (error) throw error
        if (!data.session) setMsg('Check your email to confirm your account, then sign in.')
        else nav('/')
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: f.email, password: f.password })
        if (error) throw error
        nav('/')
      }
    } catch (ex) { setErr(ex) } finally { setBusy(false) }
  }
  const google = async () => {
    const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin } })
    if (error) setErr(error)
  }

  return (
    <>
      <h2>{mode === 'in' ? 'Sign in' : 'Create account'}</h2>
      <div className="card">
        <div className="tabs">
          <button className={mode === 'in' ? 'on' : ''} onClick={() => setMode('in')}>Sign in</button>
          <button className={mode === 'up' ? 'on' : ''} onClick={() => setMode('up')}>Sign up</button>
        </div>
        <form onSubmit={submit}>
          {mode === 'up' && <><label>Full name</label><input value={f.name} onChange={set('name')} required />
            <label>Phone (WhatsApp)</label><input type="tel" value={f.phone} onChange={set('phone')} required /></>}
          <label>Email</label><input type="email" value={f.email} onChange={set('email')} required />
          <label>Password</label><input type="password" minLength={6} value={f.password} onChange={set('password')} required />
          <Err e={err} />{msg && <div className="warn">{msg}</div>}
          <button className="btn full" style={{ marginTop: 10 }} disabled={busy}>{busy ? 'Please wait…' : 'Continue'}</button>
        </form>
        <p className="mut" style={{ margin: '12px 0 6px' }}>or continue with</p>
        <button className="btn o" onClick={google}>Google</button>
        <p className="mut" style={{ marginTop: 10 }}>You can be both a buyer and a shop owner with one account.</p>
      </div>
    </>
  )
}
