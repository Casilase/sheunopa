import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'

/** Full-screen status viewer. Tap sides / swipe to move; images auto-advance, videos advance when they end. */
export default function StatusViewer({ list, start = 0, onClose }) {
  const [i, setI] = useState(start)
  const nav = useNavigate()
  const x0 = useRef(0)
  const v = list[i]
  const step = (d) => { const n = i + d; if (n < 0 || n >= list.length) onClose(); else setI(n) }

  useEffect(() => {
    if (v.video_url) return
    const t = setTimeout(() => step(1), 6000)
    return () => clearTimeout(t)
  }, [i]) // eslint-disable-line

  return (
    <div className="ov" style={{ background: '#0b3d1f' }}
      onTouchStart={(e) => (x0.current = e.touches[0].clientX)}
      onTouchEnd={(e) => { const dx = e.changedTouches[0].clientX - x0.current; if (Math.abs(dx) > 50) step(dx < 0 ? 1 : -1) }}>
      <div className="bars">{list.map((_, k) => <i key={k} className={k <= i ? 'd' : ''} />)}</div>
      <div className="row sb" style={{ padding: '0 14px' }}>
        <b>🏪 {v.shop?.name}</b>
        <button className="ic" onClick={onClose}>✕</button>
      </div>
      <div className="body">
        {v.video_url
          ? <video key={v.id} src={v.video_url} autoPlay playsInline controls onEnded={() => step(1)} />
          : <div style={{ fontSize: 110 }}>🎬</div>}
        <h2 style={{ color: '#fff', justifyContent: 'center' }}>{v.title}</h2>
        {v.price_text && <div style={{ fontSize: 30, fontWeight: 800, color: 'var(--y)' }}>{v.price_text}</div>}
        {v.product_id && <button className="btn y" onClick={() => { onClose(); nav('/product/' + v.product_id) }}>Buy Now</button>}
      </div>
      <div style={{ display: 'flex', height: 60 }}>
        <div style={{ flex: 1 }} onClick={() => step(-1)} /><div style={{ flex: 1 }} onClick={() => step(1)} />
      </div>
    </div>
  )
}
