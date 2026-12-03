import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useApp } from '../context/AppContext.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { supabase } from '../lib/supabase'
import { canRetail, canWholesale, effectivePlan } from '../lib/utils'
import { Err, PlanBadge, ProductCard, Spin, Stars, useAsync, useChatWith } from '../components/ui.jsx'
import { PSEL } from './Home.jsx'

const TABS = [['all', 'All Products'], ['wholesale', 'Wholesale Only'], ['retail', 'Retail Only'], ['videos', 'Videos'], ['reviews', 'Reviews']]

export default function Shop() {
  const { id: rawId, tab = 'all' } = useParams()
  const { shop: mine } = useAuth()
  const id = rawId === 'mine' ? mine?.id : rawId
  const { user } = useAuth()
  const { km } = useApp()
  const nav = useNavigate()
  const chat = useChatWith()
  const [err, setErr] = useState(null)

  const { data, loading, reload } = useAsync(async () => {
    if (!id) return null
    const [s, p, v, r, f] = await Promise.all([
      supabase.from('shops').select('*').eq('id', id).maybeSingle(),
      supabase.from('products').select(PSEL).eq('shop_id', id).order('created_at', { ascending: false }),
      supabase.from('statuses').select('*').eq('shop_id', id).order('created_at', { ascending: false }),
      supabase.from('reviews').select('*, user:profiles(name)').eq('shop_id', id).order('created_at', { ascending: false }),
      user ? supabase.from('follows').select('shop_id').eq('shop_id', id).eq('user_id', user.id).maybeSingle() : { data: null },
    ])
    return { s: s.data, prods: p.data || [], vids: v.data || [], reviews: r.data || [], following: !!f.data }
  }, [id, user?.id])

  if (loading) return <Spin />
  if (!data?.s) return <div className="empty">Shop not found.</div>
  const { s, prods, vids, reviews, following } = data
  const plan = effectivePlan(s)

  const follow = async () => {
    if (!user) return nav('/auth')
    if (following) await supabase.from('follows').delete().eq('shop_id', id).eq('user_id', user.id)
    else await supabase.from('follows').insert({ shop_id: id, user_id: user.id })
    reload()
  }
  const review = async (e) => {
    e.preventDefault(); setErr(null)
    if (!user) return nav('/auth')
    const f = new FormData(e.target)
    const { error } = await supabase.from('reviews').upsert({ shop_id: id, user_id: user.id, rating: +f.get('r'), body: f.get('t') }, { onConflict: 'shop_id,user_id' })
    if (error) setErr(error); else { e.target.reset(); reload() }
  }

  let list = prods
  if (tab === 'wholesale') list = prods.filter(canWholesale)
  if (tab === 'retail') list = prods.filter(canRetail)
  list = list.map((p) => ({ ...p, shop: s }))

  return (
    <>
      <div className="card" style={plan === 'Gold' ? { background: 'linear-gradient(120deg,#fff7c2,#fff)' } : plan !== 'Free' ? { borderTop: '4px solid var(--y)' } : {}}>
        {s.cover_url && plan !== 'Free' && <img src={s.cover_url} alt="" style={{ width: '100%', height: 120, objectFit: 'cover', borderRadius: 8, marginBottom: 8 }} />}
        <div className="dr">
          {s.logo_url ? <img className="av" style={{ width: 64, height: 64 }} src={s.logo_url} alt="" /> : <div className="av" style={{ width: 64, height: 64, fontSize: 30 }}>🏪</div>}
          <div style={{ flex: 1 }}>
            <h3 style={{ fontSize: 19, margin: 0 }}>{s.name}<PlanBadge shop={s} /></h3>
            <div className="mut">{s.type} · 📍 {[s.street, s.suburb, s.city].filter(Boolean).join(', ')} ({km(s).toFixed(1)} km)</div>
            <div className="mut"><Stars r={s.rating} /> · {Math.max(1, Math.floor((Date.now() - new Date(s.created_at)) / 31557600000))} yrs on app · {s.followers} followers</div>
            <div className="row" style={{ marginTop: 8 }}>
              <button className={'btn sm ' + (following ? 'o' : '')} onClick={follow}>{following ? 'Following ✓' : '+ Follow'}</button>
              <button className="btn sm y" onClick={() => chat(s.id)}>💬 Chat</button>
              <Link className="btn sm o" to={'/quote/' + s.id}>Bulk quote</Link>
            </div>
          </div>
        </div>
      </div>
      <div className="tabs">{TABS.map(([k, n]) => <Link key={k} to={`/shop/${rawId}/${k}`} className={tab === k ? 'on' : ''}>{n}</Link>)}</div>
      <Err e={err} />
      {tab === 'videos' && (vids.length ? vids.map((v) => (
        <div className="card" key={v.id}>
          {v.video_url && <video src={v.video_url} controls playsInline style={{ width: '100%', borderRadius: 8 }} />}
          <b>{v.title}</b> <span className="price">{v.price_text}</span>
          {v.product_id && <div><Link className="btn sm" to={'/product/' + v.product_id}>Buy Now</Link></div>}
        </div>)) : <div className="empty">No videos yet.</div>)}
      {tab === 'reviews' && (
        <>
          <form className="card" onSubmit={review}>
            <b>Leave a review</b>
            <select name="r" defaultValue="5">{[5, 4, 3, 2, 1].map((n) => <option key={n}>{n}</option>)}</select>
            <textarea name="t" placeholder="Your experience…" required />
            <button className="btn sm" style={{ marginTop: 6 }}>Post review</button>
          </form>
          {reviews.map((r) => <div className="card" key={r.id}><span className="stars">{'★'.repeat(r.rating)}</span> <b>{r.user?.name || 'Buyer'}</b><p>{r.body}</p></div>)}
          {!reviews.length && <div className="empty">No reviews yet.</div>}
        </>
      )}
      {!['videos', 'reviews'].includes(tab) && (list.length ? <div className="grid">{list.map((p) => <ProductCard key={p.id} p={p} />)}</div> : <div className="empty">No products.</div>)}
    </>
  )
}
