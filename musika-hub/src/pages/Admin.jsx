import { useState } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import { supabase } from '../lib/supabase'
import { dateCAT } from '../lib/utils'
import { Err, Spin, useAsync } from '../components/ui.jsx'

export default function Admin() {
  const { profile } = useAuth()
  const [err, setErr] = useState(null)
  const { data, loading, reload } = useAsync(async () => {
    const [p, pay, pl, st, sh, pr] = await Promise.all([
      supabase.from('products').select('id,title,shop:shops(name)').order('created_at', { ascending: false }).limit(50),
      supabase.from('payments').select('*, shop:shops(name)').order('created_at', { ascending: false }).limit(50),
      supabase.from('plan_limits').select('*').order('rank'),
      supabase.from('app_settings').select('*').eq('key', 'zwg_rate').maybeSingle(),
      supabase.from('shops').select('id,plan,plan_ends'),
      supabase.from('profiles').select('id', { count: 'exact', head: true }),
    ])
    return { prods: p.data || [], pays: pay.data || [], plans: pl.data || [], rate: st.data?.value || '26', shops: sh.data || [], users: pr.count || 0 }
  }, [])
  if (!profile?.is_admin) return <Navigate to="/" replace />
  if (loading) return <Spin />

  const run = async (q) => { setErr(null); const { error } = await q; error ? setErr(error) : reload() }
  const paid = data.pays.filter((p) => p.status === 'paid')
  const subs = data.shops.filter((s) => s.plan !== 'Free' && s.plan_ends && new Date(s.plan_ends) > new Date()).length
  const revenue = paid.reduce((n, p) => n + Number(p.amount), 0)

  return (
    <>
      <h2>Admin dashboard</h2>
      <Err e={err} />
      <div className="grid">
        <div className="card"><b>{data.users}</b><div className="mut">Users</div></div>
        <div className="card"><b>{subs}</b><div className="mut">Active subscribers</div></div>
        <div className="card"><b>${revenue.toFixed(2)}</b><div className="mut">Revenue (paid)</div></div>
      </div>

      <h3>Exchange rate (ZWG per USD)</h3>
      <form className="card row" onSubmit={(e) => { e.preventDefault(); run(supabase.from('app_settings').upsert({ key: 'zwg_rate', value: e.target.r.value })) }}>
        <input name="r" type="number" step="0.01" defaultValue={data.rate} style={{ width: 120 }} /><button className="btn sm">Save</button>
      </form>

      <h3>Package prices &amp; limits</h3>
      {data.plans.map((p) => (
        <form key={p.plan} className="card row" onSubmit={(e) => { e.preventDefault(); const el = e.target.elements; run(supabase.from('plan_limits').update({ price: +el.price.value, max_products: el.mp.value === '' ? null : +el.mp.value, videos_per_day: el.vd.value === '' ? null : +el.vd.value, promo_slots: +el.ps.value }).eq('plan', p.plan)) }}>
          <b style={{ width: 60 }}>{p.plan}</b>
          <input name="price" type="number" defaultValue={p.price} title="Price" style={{ width: 70 }} />
          <input name="mp" type="number" defaultValue={p.max_products ?? ''} placeholder="∞ products" style={{ width: 90 }} />
          <input name="vd" type="number" defaultValue={p.videos_per_day ?? ''} placeholder="∞ videos" style={{ width: 90 }} />
          <input name="ps" type="number" defaultValue={p.promo_slots} title="Promo slots" style={{ width: 70 }} />
          <button className="btn sm">Save</button>
        </form>
      ))}

      <h3>Payments (confirm after you receive the money)</h3>
      {data.pays.map((p) => (
        <div className="card row sb" key={p.id}>
          <span>{p.kind} {p.plan || ''} · {p.shop?.name} · ${p.amount} · {p.method} · {dateCAT(p.created_at)} · <b>{p.status}</b></span>
          {p.status === 'pending' && <span className="row"><button className="btn sm" onClick={() => run(supabase.from('payments').update({ status: 'paid' }).eq('id', p.id))}>Mark paid</button><button className="btn sm r" onClick={() => run(supabase.from('payments').update({ status: 'failed' }).eq('id', p.id))}>Reject</button></span>}
        </div>
      ))}

      <h3>Latest listings</h3>
      {data.prods.map((p) => (
        <div className="card row sb" key={p.id}><span>{p.title} <span className="mut">· {p.shop?.name}</span></span>
          <button className="btn sm r" onClick={() => confirm('Remove this listing?') && run(supabase.from('products').delete().eq('id', p.id))}>Remove</button></div>
      ))}
    </>
  )
}
