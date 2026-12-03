import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useApp } from '../context/AppContext.jsx'
import { supabase } from '../lib/supabase'
import { canRetail, canWholesale, inCoverage, rankProducts } from '../lib/utils'
import { ProductCard, ShopCard, Spin, useAsync } from '../components/ui.jsx'
import StatusViewer from '../components/StatusViewer.jsx'

export const PSEL = '*, shop:shops!inner(id,name,type,city,suburb,street,lat,lng,rating,plan,plan_ends,logo_url,created_at,followers,phone)'

export default function Home() {
  const { city, km, t } = useApp()
  const [open, setOpen] = useState(null)
  const { data, loading } = useAsync(async () => {
    const [p, s, sh] = await Promise.all([
      supabase.from('products').select(PSEL).eq('hidden', false).order('created_at', { ascending: false }).limit(120),
      supabase.from('statuses').select('*, shop:shops(id,name)').order('created_at', { ascending: false }).limit(20),
      supabase.from('shops').select('*').eq('city', city).order('created_at', { ascending: false }).limit(6),
    ])
    return { prods: p.data || [], statuses: s.data || [], shops: sh.data || [] }
  }, [city])

  const lists = useMemo(() => {
    if (!data) return {}
    const visible = data.prods.filter((p) => inCoverage(p.shop, city))
    const r = (arr) => rankProducts(arr, km).slice(0, 8)
    return { top: r(visible), wh: r(visible.filter(canWholesale)), rt: r(visible.filter(canRetail)) }
  }, [data, city, km])

  if (loading) return <Spin />
  const { statuses, shops } = data
  return (
    <>
      <div className="stat">
        {statuses.map((v, i) => (
          <div key={v.id} className="circ" onClick={() => setOpen(i)}>
            <div style={{ background: '#0b7a35', color: '#fff' }}>🎬</div>{v.shop?.name?.split(' ')[0]}
          </div>
        ))}
        {!statuses.length && <div className="mut">No status videos yet.</div>}
      </div>
      <div className="banner">
        <h1>Buy local. Sell local.<br /><b>Wholesale &amp; retail</b> across Zimbabwe</h1>
        <p style={{ marginTop: 6, fontSize: 13 }}>Chat with local shops and wholesalers near you.</p>
        <div className="row" style={{ marginTop: 10 }}>
          <Link className="btn y sm" to="/map">🗺️ Shops near me</Link>
          <Link className="btn sm" style={{ background: '#fff', color: 'var(--g)' }} to="/packages">Grow your shop</Link>
        </div>
        <div className="big">🇿🇼</div>
      </div>
      <Section title={t('topDeals')} sub={city} items={lists.top} />
      <Section title={t('wholesaleDeals')} items={lists.wh} />
      <Section title={t('retailDeals')} items={lists.rt} />
      <h2>{t('newShops')}</h2>
      {shops.length ? shops.map((s) => <ShopCard key={s.id} s={s} />) : <div className="empty">No shops in {city} yet — be the first!</div>}
      {open != null && <StatusViewer list={statuses} start={open} onClose={() => setOpen(null)} />}
    </>
  )
}

function Section({ title, sub, items = [] }) {
  return (
    <>
      <h2>{title} {sub && <small>{sub}</small>}</h2>
      {items.length ? <div className="grid">{items.map((p) => <ProductCard key={p.id} p={p} />)}</div> : <div className="empty">Nothing here yet.</div>}
    </>
  )
}
