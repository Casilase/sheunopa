import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import { supabase } from '../lib/supabase'
import { BADGE, dateCAT, effectivePlan } from '../lib/utils'
import { Err, Spin, useAsync } from '../components/ui.jsx'

const RANK = ['Normal', 'Small boost', 'Higher', 'Highest']
const COVER = { Free: 'Own city', Bronze: 'Whole city', Silver: 'City + 2 nearby cities', Gold: 'Nationwide' }
const COVER_NOTE = 'Free shops are matched by city (not suburb) in this version.'
const EXTRA = {
  Cover: { Free: 'Basic', Bronze: 'Cover photo', Silver: 'Cover + featured products', Gold: 'Custom banner, featured video, pinned reviews' },
  Stats: { Free: '—', Bronze: 'Views & orders', Silver: '+ best sellers, follower growth', Gold: '+ buyer locations, price tips' },
  Delivery: { Free: '—', Bronze: '—', Silver: '2 / month', Gold: '10 / month' },
  Support: { Free: '—', Bronze: '—', Silver: 'WhatsApp support', Gold: 'Priority + account helper' },
}

export default function Packages() {
  const { user, shop } = useAuth()
  const [period, setPeriod] = useState('m')
  const [method, setMethod] = useState('EcoCash')
  const [err, setErr] = useState(null)
  const [msg, setMsg] = useState('')
  const { data: plans, loading } = useAsync(async () => (await supabase.from('plan_limits').select('*').order('rank')).data || [], [])
  if (loading) return <Spin />
  const cur = shop ? effectivePlan(shop) : 'Free'
  const inf = (v, suf = '') => (v == null ? 'Unlimited' : v + suf)

  const rows = [
    ['Products listed', (p) => inf(p.max_products)],
    ['Status videos', (p) => inf(p.videos_per_day, ' / day')],
    ['Coverage', (p) => COVER[p.plan]],
    ['Promoted in Top Deals', (p) => (p.promo_slots ? p.promo_slots + ' products' : '—')],
    ['Profile badge', (p) => BADGE[p.plan] || '—'],
    ['Shop page', (p) => EXTRA.Cover[p.plan]],
    ['Search ranking', (p) => RANK[p.rank]],
    ['Shop stats', (p) => EXTRA.Stats[p.plan]],
    ['Free delivery promos', (p) => EXTRA.Delivery[p.plan]],
    ['Support', (p) => EXTRA.Support[p.plan]],
  ]

  const subscribe = async (p) => {
    setErr(null); setMsg('')
    if (!user) return alert('Sign in first')
    if (!shop) return alert('Create your shop first')
    const amount = p.price * (period === 'y' ? 10 : 1) // yearly = 2 months free
    const { error } = await supabase.from('payments').insert({ user_id: user.id, kind: 'plan', shop_id: shop.id, plan: p.plan, period, amount, method })
    if (error) setErr(error)
    else setMsg(`Request sent: ${p.plan} (${period === 'y' ? 'yearly' : 'monthly'}) $${amount} via ${method}. Pay as instructed by Musika Hub support; your package activates as soon as the payment is confirmed.`)
  }

  return (
    <>
      <h2>Shop packages</h2>
      <div className="card">Current plan: <b>{cur}</b>{shop?.plan_ends && ` · ${new Date(shop.plan_ends) > new Date() ? 'renews / ends' : 'expired'} ${dateCAT(shop.plan_ends)}`}
        {!shop && <> · <Link to="/post/shop">Create your shop</Link></>}</div>
      <div className="tablewrap">
        <table className="pl"><thead><tr><th />{plans.map((p) => <th key={p.plan}>{p.plan}<br />{p.price ? '$' + p.price + '/mo' : 'Free'}</th>)}</tr></thead>
          <tbody>
            {rows.map(([l, f]) => <tr key={l}><td><b>{l}</b></td>{plans.map((p) => <td key={p.plan} className={p.plan === cur ? 'cur' : ''}>{f(p)}</td>)}</tr>)}
            <tr><td />{plans.map((p) => <td key={p.plan}>{p.plan === cur ? <b>Current</b> : p.plan === 'Free' ? '' : <button className="btn sm" onClick={() => subscribe(p)}>Upgrade</button>}</td>)}</tr>
          </tbody></table>
      </div>
      <p className="mut">{COVER_NOTE}</p>
      <div className="card">
        <label>Billing</label><select value={period} onChange={(e) => setPeriod(e.target.value)}><option value="m">Monthly</option><option value="y">Yearly (2 months free)</option></select>
        <label>Pay with</label><select value={method} onChange={(e) => setMethod(e.target.value)}><option>EcoCash</option><option>OneMoney</option><option>InnBucks</option><option>Card</option></select>
        <p className="mut">Not renewed? You drop to Free; extra products are hidden, not deleted. New shops get a 14-day Silver trial. Boost any product for 7 days from Post → Product.</p>
        <Err e={err} />{msg && <div className="warn">{msg}</div>}
      </div>
    </>
  )
}
