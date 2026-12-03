import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import { supabase } from '../lib/supabase'
import { effectivePlan } from '../lib/utils'
import { Err, ProductCard, Spin, useAsync } from '../components/ui.jsx'
import { Link } from 'react-router-dom'
import { PSEL } from './Home.jsx'

export function Saved() {
  const { user } = useAuth()
  const { data, loading } = useAsync(async () => {
    const { data: s } = await supabase.from('saved').select('product_id, price_at_save').eq('user_id', user.id)
    if (!s?.length) return { prods: [], drops: {} }
    const { data: p } = await supabase.from('products').select(PSEL).in('id', s.map((x) => x.product_id)).eq('hidden', false)
    const drops = {}
    for (const x of s) { const pr = p?.find((q) => q.id === x.product_id); if (pr && x.price_at_save && Number(pr.retail_price) < Number(x.price_at_save)) drops[pr.id] = x.price_at_save }
    return { prods: p || [], drops }
  }, [])
  if (loading) return <Spin />
  return (
    <>
      <h2>Saved items</h2>
      {Object.keys(data.drops).length > 0 && <div className="warn">💸 Price dropped on {Object.keys(data.drops).length} saved item(s)!</div>}
      <div className="grid">{data.prods.map((p) => <ProductCard key={p.id} p={p} />)}</div>
      {!data.prods.length && <div className="empty">Nothing saved. Tap ♡ on a product.</div>}
    </>
  )
}

/** Bulk quote: sends a chat message to the wholesaler with the request. */
export function Quote() {
  const { shopId } = useParams()
  const { user } = useAuth()
  const nav = useNavigate()
  const [err, setErr] = useState(null)
  const submit = async (e) => {
    e.preventDefault(); setErr(null)
    const el = e.target.elements
    const body = `📦 Bulk quote request (${el.q.value} pcs): ${el.t.value}`
    const { error } = await supabase.from('messages').insert({ shop_id: shopId, buyer_id: user.id, sender_id: user.id, body })
    error ? setErr(error) : nav('/chat/' + shopId)
  }
  return (
    <>
      <h2>Bulk quote request</h2>
      <form className="card" onSubmit={submit}>
        <label>What do you need?</label><textarea name="t" required placeholder="e.g. 200 bags of cement delivered to Chitungwiza" />
        <label>Quantity</label><input name="q" type="number" required />
        <Err e={err} /><button className="btn full" style={{ marginTop: 8 }}>Send to wholesaler</button>
      </form>
    </>
  )
}

export function Stats() {
  const { shop } = useAuth()
  const { data, loading, error } = useAsync(async () => {
    if (!shop) return null
    const { data, error } = await supabase.rpc('shop_stats', { p_shop: shop.id })
    if (error) throw error
    return data
  }, [shop?.id])
  if (!shop) return <div className="empty">Create a shop first.</div>
  if (effectivePlan(shop) === 'Free') return <div className="card"><b>Shop stats are for paid plans.</b><br /><Link className="btn sm" to="/packages">Upgrade</Link></div>
  if (loading) return <Spin />
  if (error) return <Err e={error} />
  return (
    <>
      <h2>📊 Shop stats (30 days)</h2>
      <div className="grid">
        <div className="card"><b>{data.views}</b><div className="mut">Product views</div></div>
        <div className="card"><b>{data.orders}</b><div className="mut">Orders</div></div>
        <div className="card"><b>{data.followers}</b><div className="mut">Followers</div></div>
      </div>
      <h3>Best sellers</h3>
      {data.best_sellers.map((b) => <div className="card row sb" key={b.title}><span>{b.title}</span><b>{b.qty}</b></div>)}
      {!data.best_sellers.length && <div className="empty">No sales yet.</div>}
    </>
  )
}
