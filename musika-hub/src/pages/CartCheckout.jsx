import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useApp } from '../context/AppContext.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { supabase } from '../lib/supabase'
import { catEmoji, unitPrice } from '../lib/utils'
import { Err } from '../components/ui.jsx'

const groupByShop = (cart) => cart.reduce((g, c, i) => { (g[c.shop_id] = g[c.shop_id] || { name: c.shop_name, city: c.shop_city, items: [] }).items.push({ ...c, i }); return g }, {})

export function Cart() {
  const { cart, money, setQty, removeItem } = useApp()
  if (!cart.length) return <div className="empty">🛒<br />Your cart is empty.<br /><br /><Link className="btn" to="/">Browse products</Link></div>
  const g = groupByShop(cart)
  let total = 0
  return (
    <>
      <h2>Your cart</h2>
      {Object.entries(g).map(([sid, grp]) => (
        <div className="card" key={sid}>
          <b>🏪 {grp.name}</b>
          {grp.items.map((c) => {
            const pr = unitPrice(c, c.mode, c.qty); total += pr * c.qty
            return (
              <div className="row sb" style={{ marginTop: 8 }} key={c.i}>
                <div>{catEmoji('')} {c.title}<div className="mut">{c.mode} · {Object.values(c.options).join(', ') || '—'} · {money(pr)} ea</div></div>
                <div className="row">
                  <div className="qty"><button onClick={() => setQty(c.i, c.qty - 1)}>−</button><input value={c.qty} readOnly /><button onClick={() => setQty(c.i, c.qty + 1)}>+</button></div>
                  <button className="btn sm r" onClick={() => removeItem(c.i)}>✕</button>
                </div>
              </div>
            )
          })}
        </div>
      ))}
      <div className="card row sb"><b>Total: {money(total)}</b><Link className="btn" to="/checkout">Checkout</Link></div>
    </>
  )
}

export function Checkout() {
  const { cart, money, clearShop } = useApp()
  const { profile } = useAuth()
  const nav = useNavigate()
  const [pay, setPay] = useState('Cash')
  const [phone, setPhone] = useState(profile?.phone || '')
  const [err, setErr] = useState(null)
  const [busy, setBusy] = useState(false)
  const g = groupByShop(cart)

  if (!cart.length) return <div className="empty">Your cart is empty.</div>

  const place = async (e) => {
    e.preventDefault(); setErr(null); setBusy(true)
    try {
      for (const [sid, grp] of Object.entries(g)) {
        const items = grp.items.map((c) => ({ product_id: c.product_id, qty: c.qty, mode: c.mode, options: c.options }))
        const { error } = await supabase.rpc('place_order', { p_shop: sid, p_items: items, p_pay: pay, p_phone: phone })
        if (error) throw error
        clearShop(sid)
      }
      nav('/orders')
    } catch (ex) { setErr(ex) } finally { setBusy(false) }
  }

  return (
    <form onSubmit={place}>
      <h2>Checkout</h2>
      {Object.entries(g).map(([sid, grp]) => {
        const sub = grp.items.reduce((n, c) => n + unitPrice(c, c.mode, c.qty) * c.qty, 0)
        return (
          <div className="card" key={sid}>
            <b>🏪 {grp.name}</b> <span className="mut">({grp.city})</span>
            {grp.items.map((c) => <div className="mut" key={c.i}>{c.qty} × {c.title} — {money(unitPrice(c, c.mode, c.qty) * c.qty)}</div>)}
            <div className="mut" style={{ marginTop: 6 }}>Pickup at the shop — arrange any delivery with the seller in chat.</div>
            <div style={{ marginTop: 6 }}><b>Subtotal: {money(sub)}</b></div>
          </div>
        )
      })}
      <div className="card">
        <label>Pay at pickup with</label>
        <select value={pay} onChange={(e) => setPay(e.target.value)}><option>Cash</option><option>EcoCash</option><option>Swipe</option></select>
        <label>Contact phone</label>
        <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} required />
      </div>
      <Err e={err} />
      <button className="btn full" disabled={busy}>{busy ? 'Placing…' : 'Place order'}</button>
    </form>
  )
}
