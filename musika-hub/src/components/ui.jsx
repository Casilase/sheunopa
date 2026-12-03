import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useApp } from '../context/AppContext.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { BADGE, canRetail, canWholesale, catEmoji, effectivePlan, lowestPrice } from '../lib/utils'

export const Spin = () => <div className="spin">Loading…</div>
export const Err = ({ e }) => (e ? <div className="err">{e.message || String(e)}</div> : null)
export const Stars = ({ r }) => <span><span className="stars">★</span> {Number(r || 0).toFixed(1)}</span>

export function PlanBadge({ shop }) {
  const p = effectivePlan(shop)
  return BADGE[p] ? <span className={'badge b-' + p}>{BADGE[p]}</span> : null
}

/** run an async fn on mount/deps change */
export function useAsync(fn, deps) {
  const [state, set] = useState({ loading: true, data: null, error: null })
  const run = () => {
    set((s) => ({ ...s, loading: true }))
    return Promise.resolve(fn()).then((data) => set({ loading: false, data, error: null }))
      .catch((error) => set({ loading: false, data: null, error }))
  }
  useEffect(() => { run() }, deps) // eslint-disable-line
  return { ...state, reload: run }
}

/** open (or create) the chat with a shop */
export function useChatWith() {
  const nav = useNavigate()
  const { user } = useAuth()
  return (shopId) => (user ? nav('/chat/' + shopId) : nav('/auth'))
}

export function ProductCard({ p }) {
  const { money, km } = useApp()
  const chat = useChatWith()
  const s = p.shop
  const d = km(s)
  const boosted = p.boost_until && new Date(p.boost_until) > new Date()
  const both = canWholesale(p) && canRetail(p)
  return (
    <Link className="pc" to={'/product/' + p.id}>
      <div className="pic" style={{ background: '#eef3ee' }}>
        {p.images?.[0] ? <img className="pimg" loading="lazy" src={p.images[0]} alt="" /> : catEmoji(p.category)}
        {boosted && <span className="tag g" style={{ position: 'absolute', top: 6, left: 6 }}>Boosted</span>}
      </div>
      <div className="pb">
        <div className="t">{p.title}</div>
        <div className="price">{canWholesale(p) ? 'from ' + money(lowestPrice(p)) : money(p.retail_price)}</div>
        <div className="mut">MOQ: {canWholesale(p) ? p.moq + ' pcs' : '1 pc'}</div>
        <div>
          {both ? <><span className="tag w">Wholesale</span> <span className="tag">Retail</span></>
            : canWholesale(p) ? <span className="tag w">WHOLESALE</span> : <span className="tag">RETAIL</span>}
        </div>
        <div className="mut">{s.name}<PlanBadge shop={s} /></div>
        <div className="mut"><Stars r={s.rating} /> · 📍 {s.suburb || s.city}{s.lat != null ? `, ${d < 1 ? '<1' : d.toFixed(1)} km` : ''}</div>
        <button className="btn sm y" style={{ marginTop: 6 }} onClick={(e) => { e.preventDefault(); chat(s.id) }}>💬 Chat Now</button>
      </div>
    </Link>
  )
}

export function ShopCard({ s }) {
  const { km } = useApp()
  const chat = useChatWith()
  return (
    <div className="card"><div className="dr">
      {s.logo_url ? <img className="av" src={s.logo_url} alt="" /> : <div className="av">🏪</div>}
      <div style={{ flex: 1 }}>
        <b>{s.name}</b><PlanBadge shop={s} />
        <div className="mut">{s.type} · {Math.max(1, Math.floor((Date.now() - new Date(s.created_at)) / 31557600000))} yrs on app</div>
        <div className="mut"><Stars r={s.rating} /> · {s.followers} followers · 📍 {[s.street, s.suburb, s.city].filter(Boolean).join(', ')}{s.lat != null ? ` (${km(s).toFixed(1)} km away)` : ''}</div>
        <div className="row" style={{ marginTop: 8 }}>
          <Link className="btn sm o" to={'/shop/' + s.id}>Visit Shop</Link>
          <button className="btn sm y" onClick={() => chat(s.id)}>💬 Chat</button>
        </div>
      </div>
    </div></div>
  )
}
