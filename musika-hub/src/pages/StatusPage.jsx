import { useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { Spin, useAsync } from '../components/ui.jsx'
import StatusViewer from '../components/StatusViewer.jsx'

export default function StatusPage() {
  const [open, setOpen] = useState(null)
  const { data, loading } = useAsync(async () => (await supabase.from('statuses').select('*, shop:shops(id,name)').order('created_at', { ascending: false }).limit(60)).data || [], [])
  if (loading) return <Spin />
  return (
    <>
      <h2>Status videos</h2>
      <p className="mut">Tap to watch. Swipe or tap the sides to move between statuses.</p>
      <div className="grid">
        {data.map((x, i) => (
          <div className="pc" key={x.id} style={{ cursor: 'pointer' }} onClick={() => setOpen(i)}>
            <div className="pic" style={{ background: '#0b7a35', height: 170, color: '#fff', fontSize: 60 }}>
              {x.video_url ? <video src={x.video_url + '#t=0.5'} preload="metadata" muted playsInline style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : '🎬'}
            </div>
            <div className="pb"><div className="t">{x.title}</div><div className="price">{x.price_text}</div><div className="mut">{x.shop?.name}</div></div>
          </div>
        ))}
      </div>
      {!data.length && <div className="empty">No status videos yet.</div>}
      <Link className="btn y" to="/post/status" style={{ marginTop: 10 }}>🎬 Post a status</Link>
      {open != null && <StatusViewer list={data} start={open} onClose={() => setOpen(null)} />}
    </>
  )
}
