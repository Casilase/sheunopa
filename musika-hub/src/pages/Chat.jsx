import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import { supabase } from '../lib/supabase'
import { timeCAT } from '../lib/utils'
import { Spin, useAsync } from '../components/ui.jsx'

export function Messages() {
  const { user } = useAuth()
  const { data, loading, reload } = useAsync(async () => {
    const { data: m } = await supabase.from('messages').select('*, shop:shops(id,name,owner_id), buyer:profiles!messages_buyer_id_fkey(name)').order('created_at', { ascending: false }).limit(300)
    const seen = new Map()
    for (const x of m || []) { const k = x.shop_id + x.buyer_id; if (!seen.has(k)) seen.set(k, { ...x, unread: 0 }); if (!x.read && x.sender_id !== user.id) seen.get(k).unread++ }
    return [...seen.values()]
  }, [])
  useEffect(() => {
    const ch = supabase.channel('msg-list').on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, reload).subscribe()
    return () => { supabase.removeChannel(ch) }
  }, []) // eslint-disable-line
  if (loading) return <Spin />
  return (
    <>
      <h2>Messages</h2>
      {data.map((c) => {
        const iAmShop = c.shop.owner_id === user.id
        return (
          <Link key={c.shop_id + c.buyer_id} className="card dr" style={{ display: 'flex' }} to={`/chat/${c.shop_id}${iAmShop ? '?buyer=' + c.buyer_id : ''}`}>
            <div className="av">{iAmShop ? '🧑' : '🏪'}</div>
            <div style={{ flex: 1 }}><b>{iAmShop ? c.buyer?.name : c.shop.name}</b><div className="mut">{c.body}</div></div>
            {c.unread > 0 && <span className="tag g">{c.unread}</span>}
          </Link>
        )
      })}
      {!data.length && <div className="empty">No chats yet. Tap “Chat Now” on any product.</div>}
    </>
  )
}

export function Chat() {
  const { shopId } = useParams()
  const [sp] = useSearchParams()
  const { user } = useAuth()
  const nav = useNavigate()
  const buyerId = sp.get('buyer') || user.id
  const [msgs, setMsgs] = useState([])
  const [shop, setShop] = useState(null)
  const [text, setText] = useState('')
  const end = useRef(null)

  const load = async () => {
    const { data } = await supabase.from('messages').select('*').eq('shop_id', shopId).eq('buyer_id', buyerId).order('created_at')
    setMsgs(data || [])
    await supabase.from('messages').update({ read: true }).eq('shop_id', shopId).eq('buyer_id', buyerId).neq('sender_id', user.id).eq('read', false)
  }
  useEffect(() => {
    supabase.from('shops').select('id,name').eq('id', shopId).maybeSingle().then(({ data }) => setShop(data))
    load()
    const ch = supabase.channel(`chat-${shopId}-${buyerId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `shop_id=eq.${shopId}` }, load)
      .subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [shopId, buyerId]) // eslint-disable-line
  useEffect(() => end.current?.scrollIntoView({ behavior: 'smooth' }), [msgs.length])

  const send = async (e) => {
    e.preventDefault()
    const body = text.trim(); if (!body) return
    setText('')
    await supabase.from('messages').insert({ shop_id: shopId, buyer_id: buyerId, sender_id: user.id, body })
    load()
  }
  if (!shop) return <Spin />
  return (
    <>
      <h2>💬 {shop.name}</h2>
      <div className="chat">
        {msgs.map((m) => <div key={m.id} className={'msg ' + (m.sender_id === user.id ? 'me' : '')}>{m.body}<div className="mut" style={{ color: 'inherit', opacity: 0.7 }}>{timeCAT(m.created_at)}</div></div>)}
        {!msgs.length && <div className="empty">Say hello 👋</div>}
        <div ref={end} />
      </div>
      <form className="row" onSubmit={send} style={{ position: 'sticky', bottom: 70, background: 'var(--bg)', padding: '6px 0' }}>
        <input style={{ flex: 1 }} value={text} onChange={(e) => setText(e.target.value)} placeholder="Type a message" />
        <button className="btn">Send</button>
      </form>
      <div className="row">
        <Link className="btn sm" to={'/shop/' + shopId}>Visit shop</Link>
        <button className="btn sm o" onClick={() => nav('/quote/' + shopId)}>Request bulk quote</button>
      </div>
    </>
  )
}
