import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useApp } from '../context/AppContext.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { supabase } from '../lib/supabase'
import { canRetail, canWholesale, catEmoji, unitPrice } from '../lib/utils'
import { ProductCard, ShopCard, Spin, useAsync, useChatWith } from '../components/ui.jsx'
import MapView from '../components/MapView.jsx'
import { PSEL } from './Home.jsx'

export default function Product() {
  const { id } = useParams()
  const { money, km, here, addToCart } = useApp()
  const { user } = useAuth()
  const nav = useNavigate()
  const chat = useChatWith()
  const [mode, setMode] = useState('retail')
  const [qty, setQty] = useState(1)
  const [opts, setOpts] = useState({})
  const [img, setImg] = useState(0)
  const [saved, setSaved] = useState(false)

  const { data, loading } = useAsync(async () => {
    const { data: p } = await supabase.from('products').select(PSEL).eq('id', id).maybeSingle()
    if (!p) return null
    const [more, similar] = await Promise.all([
      supabase.from('products').select(PSEL).eq('shop_id', p.shop_id).eq('hidden', false).neq('id', id).limit(4),
      supabase.from('products').select(PSEL).eq('category', p.category).eq('hidden', false).neq('id', id).limit(4),
    ])
    supabase.from('product_views').insert({ product_id: id, shop_id: p.shop_id, viewer_id: user?.id || null }).then(() => {})
    return { p, more: more.data || [], similar: similar.data || [] }
  }, [id])

  useEffect(() => {
    if (!data) return
    const m = canRetail(data.p) ? 'retail' : 'wholesale'
    setMode(m); setQty(m === 'wholesale' ? data.p.moq : 1); setOpts({}); setImg(0)
    if (user) supabase.from('saved').select('product_id').eq('product_id', id).eq('user_id', user.id).maybeSingle().then(({ data: s }) => setSaved(!!s))
    // recently viewed (offline-friendly list)
    try {
      const rv = JSON.parse(localStorage.getItem('mh_recent') || '[]').filter((x) => x.id !== id)
      localStorage.setItem('mh_recent', JSON.stringify([{ id, title: data.p.title }, ...rv].slice(0, 20)))
    } catch { /* ignore */ }
  }, [data?.p?.id]) // eslint-disable-line

  if (loading) return <Spin />
  if (!data) return <div className="empty">Product not found.</div>
  const { p, more, similar } = data
  const s = p.shop
  const isW = mode === 'wholesale'
  const price = unitPrice(p, mode, qty)
  const dist = km(s)

  const switchMode = (m) => { setMode(m); setQty(m === 'wholesale' ? p.moq : 1) }
  const item = () => ({
    product_id: p.id, shop_id: s.id, shop_name: s.name, shop_city: s.city, title: p.title, image: p.images?.[0] || null,
    mode, qty, options: opts, moq: p.moq, tiers: p.tiers, retail_price: p.retail_price,
  })
  const check = () => {
    for (const k of Object.keys(p.options || {})) if (!opts[k]) { alert('Choose ' + k); return false }
    if (isW && qty < p.moq) { alert('Minimum order is ' + p.moq + ' pcs'); return false }
    return true
  }
  const toggleSave = async () => {
    if (!user) return nav('/auth')
    if (saved) await supabase.from('saved').delete().eq('product_id', id).eq('user_id', user.id)
    else await supabase.from('saved').insert({ user_id: user.id, product_id: id, price_at_save: p.retail_price })
    setSaved(!saved)
  }

  return (
    <>
      <div className="two">
        <div>
          <div className="main-pic" style={{ background: '#eef3ee', overflow: 'hidden' }}>
            {p.images?.[img] ? <img className="pimg" src={p.images[img]} alt="" /> : catEmoji(p.category)}
          </div>
          {p.images?.length > 1 && (
            <div className="gal">{p.images.map((u, i) => <div key={i} className={img === i ? 'on' : ''} onClick={() => setImg(i)}><img className="pimg" src={u} alt="" /></div>)}</div>
          )}
        </div>
        <div className="card">
          <h3 style={{ fontSize: 18 }}>{p.title}</h3>
          {canRetail(p) && canWholesale(p) ? (
            <div className="tog">
              <button className={!isW ? 'on' : ''} onClick={() => switchMode('retail')}>RETAIL</button>
              <button className={isW ? 'on' : ''} onClick={() => switchMode('wholesale')}>WHOLESALE</button>
            </div>
          ) : <span className={'tag ' + (isW ? 'w' : '')}>{isW ? 'WHOLESALE ONLY' : 'RETAIL ONLY'}</span>}
          <div className="price" style={{ fontSize: 26, margin: '6px 0' }}>{money(price)} <small className="mut">{isW ? 'per piece' : 'each'}</small></div>
          {isW ? (
            <>
              <table className="tiers"><tbody>
                <tr><th>Quantity</th><th>Price / pc</th></tr>
                {p.tiers.map((t, i) => {
                  const nx = p.tiers[i + 1]
                  const on = qty >= t.min && (!nx || qty < nx.min)
                  return <tr key={i} className={on ? 'on' : ''}><td>{nx ? `${t.min}–${nx.min - 1} pcs` : `${t.min}+ pcs`}</td><td>{money(t.price)}</td></tr>
                })}
              </tbody></table>
              <div className="warn">Minimum Order Quantity: <b>{p.moq} pcs</b></div>
            </>
          ) : <div className="mut">Flat price for 1 piece. MOQ: 1</div>}
          {Object.entries(p.options || {}).map(([k, v]) => (
            <div key={k}><label>{k}</label>
              <div className="opts">{v.map((o) => <button key={o} className={opts[k] === o ? 'on' : ''} onClick={() => setOpts({ ...opts, [k]: o })}>{o}</button>)}</div></div>
          ))}
          <label>Quantity</label>
          <div className="qty">
            <button onClick={() => setQty(Math.max(isW ? p.moq : 1, qty - 1))}>−</button>
            <input type="number" value={qty} onChange={(e) => setQty(Math.max(isW ? p.moq : 1, Math.floor(+e.target.value) || 1))} />
            <button onClick={() => setQty(qty + 1)}>+</button>
          </div>
          <div style={{ margin: '10px 0' }}><b>Total: {money(price * qty)}</b></div>
          <div className="row">
            <button className="btn y" onClick={() => chat(s.id)}>💬 Chat Now</button>
            <button className="btn o" onClick={() => { if (check()) { addToCart(item()); alert('Added to cart') } }}>Add to Cart</button>
            <button className="btn" onClick={() => { if (check()) { addToCart(item()); nav('/checkout') } }}>Order Now</button>
            <button className="btn sm o" onClick={toggleSave}>{saved ? '♥ Saved' : '♡ Save'}</button>
          </div>
        </div>
      </div>

      <ShopCard s={s} />
      <div className="card"><h3>Description</h3><p>{p.description}</p></div>

      <div className="card">
        <h3>📍 Shop location</h3>
        {s.lat != null && <MapView markers={[{ pos: [s.lat, s.lng], emoji: '📍', popup: s.name }, { pos: here, emoji: '🧍', popup: 'You' }]} line={[here, [s.lat, s.lng]]} />}
        <p style={{ marginTop: 6 }}><b>{dist.toFixed(1)} km away</b> · {[s.street, s.suburb, s.city].filter(Boolean).join(', ')}</p>
        <p className="mut">Suburb: {s.suburb} · City: {s.city}</p>
        <div className="row" style={{ marginTop: 8 }}>
          <a className="btn sm" target="_blank" rel="noreferrer" href={`https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lng}`}>🧭 Get Directions</a>
          <Link className="btn sm o" to={'/map/' + s.id}>View Shop on Map</Link>
          <a className="btn sm y" href={'tel:' + (s.phone || '')}>📞 Call Shop</a>
        </div>
      </div>

      <h2>More from this shop</h2>
      <div className="grid">{more.map((x) => <ProductCard key={x.id} p={x} />)}</div>
      <h2>Similar products</h2>
      <div className="grid">{similar.map((x) => <ProductCard key={x.id} p={x} />)}</div>
    </>
  )
}
