import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useApp } from '../context/AppContext.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { supabase } from '../lib/supabase'
import { CATS, CITIES } from '../lib/utils'

function useCounts() {
  const { user } = useAuth()
  const [c, setC] = useState({ alerts: 0, msgs: 0 })
  useEffect(() => {
    if (!user) { setC({ alerts: 0, msgs: 0 }); return }
    const load = async () => {
      const [a, m] = await Promise.all([
        supabase.from('alerts').select('id', { count: 'exact', head: true }).eq('read', false),
        supabase.from('messages').select('id', { count: 'exact', head: true }).eq('read', false).neq('sender_id', user.id),
      ])
      setC({ alerts: a.count || 0, msgs: m.count || 0 })
    }
    load()
    const ch = supabase.channel('counts-' + user.id)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'alerts' }, load)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, load)
      .subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [user])
  return c
}

export default function Layout() {
  const { city, setCity, cartCount, t } = useApp()
  const nav = useNavigate()
  const loc = useLocation()
  const [sp] = useSearchParams()
  const [q, setQ] = useState(sp.get('q') || '')
  const counts = useCounts()
  useEffect(() => { window.scrollTo(0, 0) }, [loc.pathname])

  const Badge = ({ n }) => (n ? <i>{n}</i> : null)
  const items = [['/', '🏠', t('home')], ['/status', '🎬', t('status')], ['/map', '🗺️', t('map')],
    ['/post', '➕', t('post')], ['/orders', '📦', t('orders')], ['/messages', '💬', t('messages')]]

  return (
    <>
      <header>
        <div className="hr">
          <Link className="logo" to="/">Musika<b>Hub</b></Link>
          <select value={city} onChange={(e) => setCity(e.target.value)} aria-label="Your city">
            {Object.keys(CITIES).map((c) => <option key={c}>{c}</option>)}
          </select>
          <span className="sp" />
          <Link className="ic" to="/messages" title="Messages">💬<Badge n={counts.msgs} /></Link>
          <Link className="ic" to="/alerts" title="Alerts">🔔<Badge n={counts.alerts} /></Link>
          <Link className="ic" to="/cart" title="Cart">🛒<Badge n={cartCount} /></Link>
          <Link className="ic" to="/profile" title="Profile">👤</Link>
        </div>
        <form className="sf" onSubmit={(e) => { e.preventDefault(); nav('/search?q=' + encodeURIComponent(q)) }}>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('search')} />
          <button>{t('searchBtn')}</button>
        </form>
      </header>
      <div className="cats">
        {CATS.map(([c, e]) => (
          <NavLink key={c} to={'/cat/' + encodeURIComponent(c)} className={({ isActive }) => (isActive ? 'on' : '')}>{e} {c}</NavLink>
        ))}
      </div>
      <main><Outlet /></main>
      <nav className="bn">
        {items.map(([to, ic, label]) => (
          <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => (isActive ? 'on' : '')}>
            <span>{ic}</span>{label}
            {to === '/messages' && <Badge n={counts.msgs} />}
          </NavLink>
        ))}
      </nav>
    </>
  )
}
