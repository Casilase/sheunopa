import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useApp } from '../context/AppContext.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { supabase } from '../lib/supabase'
import { LANGS } from '../lib/i18n'
import { dateCAT, effectivePlan } from '../lib/utils'
import { PlanBadge, Err } from '../components/ui.jsx'

export default function Profile() {
  const { user, profile, shop, signOut, refresh } = useAuth()
  const { cur, setCur, lang, setLang, rate } = useApp()
  const nav = useNavigate()
  const [err, setErr] = useState(null)
  const [f, setF] = useState({ name: profile?.name || '', phone: profile?.phone || '', sms_opt_in: !!profile?.sms_opt_in })
  if (!profile) return null
  const save = async (e) => {
    e.preventDefault(); setErr(null)
    const { error } = await supabase.from('profiles').update({ ...f, lang }).eq('id', user.id)
    error ? setErr(error) : (refresh(), alert('Saved'))
  }
  const plan = shop ? effectivePlan(shop) : null
  return (
    <>
      <h2>Profile</h2>
      <form className="card" onSubmit={save}>
        <div className="dr"><div className="av">🧑</div><div><b>{profile.name}</b><div className="mut">{user.email}</div>
          <div className="mut">Roles: Buyer{shop ? ', Shop owner' : ''}{profile.is_admin ? ', Admin' : ''}</div></div></div>
        <label>Name</label><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        <label>Phone (WhatsApp)</label><input type="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
        <label style={{ color: '#000' }}><input type="checkbox" checked={f.sms_opt_in} onChange={(e) => setF({ ...f, sms_opt_in: e.target.checked })} /> SMS alerts for orders (low data)</label>
        <Err e={err} /><button className="btn sm" style={{ marginTop: 8 }}>Save details</button>
      </form>
      <div className="card"><b>🏪 Your shop</b>
        {shop ? <><div>{shop.name} <PlanBadge shop={shop} /></div>
          <div className="row" style={{ marginTop: 6 }}><Link className="btn sm" to="/shop/mine">View</Link><Link className="btn sm o" to="/post/shop">Edit</Link><Link className="btn sm y" to="/stats">📊 Stats</Link></div></>
          : <><p className="mut">Sell on Musika Hub — new shops get a 14-day Silver trial.</p><Link className="btn sm" to="/post/shop">Create shop</Link></>}
      </div>
      {shop && <div className="card"><b>📦 Package: {plan}</b>
        {shop.plan_ends && <div className="mut">{new Date(shop.plan_ends) > new Date() ? 'Renews / ends' : 'Expired'} {dateCAT(shop.plan_ends)}</div>}
        <Link className="btn sm" to="/packages" style={{ marginTop: 6 }}>Manage package</Link></div>}
      <div className="card"><b>⚙️ Settings</b>
        <label>Currency (1 USD = {rate} ZWG)</label><select value={cur} onChange={(e) => setCur(e.target.value)}><option value="USD">USD ($)</option><option value="ZWG">ZWG</option></select>
        <label>Language</label><select value={lang} onChange={(e) => setLang(e.target.value)}>{Object.entries(LANGS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <div className="row" style={{ marginTop: 8 }}><Link className="btn sm o" to="/saved">♥ Saved items</Link>{profile.is_admin && <Link className="btn sm o" to="/admin">Admin</Link>}</div>
      </div>
      <button className="btn r full" onClick={async () => { await signOut(); nav('/') }}>Sign out</button>
    </>
  )
}
