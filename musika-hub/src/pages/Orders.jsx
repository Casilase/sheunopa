import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useApp } from '../context/AppContext.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { supabase } from '../lib/supabase'
import { dateCAT } from '../lib/utils'
import { Err, Spin, useAsync, useChatWith } from '../components/ui.jsx'

const STATUSES = ['Placed', 'Confirmed', 'Preparing', 'Ready', 'Out for delivery', 'Delivered', 'Cancelled']
const OSEL = '*, shop:shops(id,name,phone,city,street,suburb,lat,lng), items:order_items(*), buyer:profiles!orders_buyer_id_fkey(name,phone)'

export function Orders() {
  const { tab = 'buy' } = useParams()
  const { user, shop } = useAuth()
  const { money } = useApp()
  const chat = useChatWith()
  const [err, setErr] = useState(null)

  const { data, loading, reload } = useAsync(async () => {
    const q = supabase.from('orders').select(OSEL).order('created_at', { ascending: false })
    const { data: all, error } = await q
    if (error) throw error
    return all
  }, [])

  useEffect(() => {
    const ch = supabase.channel('orders-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, reload)
      .subscribe()
    return () => { supabase.removeChannel(ch) }
  }, []) // eslint-disable-line

  if (loading) return <Spin />
  const mine = data.filter((o) => o.buyer_id === user.id)
  const sell = shop ? data.filter((o) => o.shop_id === shop.id) : []
  const list = tab === 'sell' ? sell : mine

  const setStatus = async (id, s) => { setErr(null); const { error } = await supabase.rpc('set_order_status', { p_order: id, p_status: s }); error ? setErr(error) : reload() }

  return (
    <>
      <h2>Orders</h2>
      <div className="tabs">
        <Link to="/orders/buy" className={tab === 'buy' ? 'on' : ''}>As buyer ({mine.length})</Link>
        <Link to="/orders/sell" className={tab === 'sell' ? 'on' : ''}>As shop ({sell.length})</Link>
      </div>
      <Err e={err} />
      {list.map((o) => {
        return (
          <div className="card" key={o.id}>
            <div className="row sb"><b>#{o.id.slice(-5).toUpperCase()} · {o.shop?.name}</b><span className="tag g">{o.status}</span></div>
            {o.items.map((i) => <div className="mut" key={i.id}>{i.qty} × {i.title} ({money(i.unit_price)})</div>)}
            <div><b>Total {money(o.total)}</b> · {o.pay_method} · {dateCAT(o.created_at)}</div>
            {tab === 'buy' ? (
              <>
                <div className="mut">Shop status: <b>{o.status}</b> · Pickup at the shop</div>
                <div className="row" style={{ marginTop: 6 }}>
                  {['Placed', 'Confirmed'].includes(o.status) && <button className="btn sm r" onClick={() => setStatus(o.id, 'Cancelled')}>Cancel</button>}
                  <button className="btn sm o" onClick={() => chat(o.shop_id)}>💬 Chat shop</button>
                </div>
              </>
            ) : (
              <>
                <div className="mut">Buyer: {o.buyer?.name} · {o.phone}</div>
                <div className="row" style={{ marginTop: 6 }}>
                  <select value={o.status} onChange={(e) => setStatus(o.id, e.target.value)} style={{ width: 'auto' }}>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
                  <a className="btn sm" href={'tel:' + o.phone}>📞 Call buyer</a>
                </div>
              </>
            )}
          </div>
        )
      })}
      {!list.length && <div className="empty">No orders yet.</div>}
    </>
  )
}
