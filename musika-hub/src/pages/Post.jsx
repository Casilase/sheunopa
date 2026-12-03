import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useApp } from '../context/AppContext.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { supabase } from '../lib/supabase'
import { CATS, CITIES, effectivePlan, getGPS, geocode, uploadImage, uploadVideo } from '../lib/utils'
import { Err, useAsync } from '../components/ui.jsx'

const TABS = [['product', 'Product'], ['status', 'Status video'], ['shop', 'My shop']]

export default function Post() {
  const { tab = 'product' } = useParams()
  const { shop } = useAuth()
  return (
    <>
      <h2>Post</h2>
      <div className="tabs">{TABS.map(([k, n]) => <Link key={k} to={'/post/' + k} className={tab === k ? 'on' : ''}>{n}</Link>)}</div>
      {tab === 'shop' ? <ShopForm /> : !shop ? <div className="card"><p>Create your shop first.</p><Link className="btn" to="/post/shop">Create shop</Link></div>
        : tab === 'status' ? <StatusForm /> : <ProductForm />}
    </>
  )
}

function ShopForm() {
  const { user, shop, refresh } = useAuth()
  const { city } = useApp()
  const nav = useNavigate()
  const [f, setF] = useState({ name: shop?.name || '', type: shop?.type || 'Local Shop', city: shop?.city || city, suburb: shop?.suburb || '', street: shop?.street || '', phone: shop?.phone || '' })
  const [pos, setPos] = useState(shop?.lat != null ? [shop.lat, shop.lng] : null)
  const [err, setErr] = useState(null)
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })

  const submit = async (e) => {
    e.preventDefault(); setErr(null); setBusy(true)
    try {
      const files = e.target.elements
      let p = pos
      if (!p) p = await geocode([f.street, f.suburb].filter(Boolean).join(', '), f.city) || CITIES[f.city]
      const row = { ...f, lat: p[0], lng: p[1] }
      const logo = files.logo.files[0], cover = files.cover.files[0]
      if (logo) row.logo_url = await uploadImage(logo, user.id, 'logo')
      if (cover) row.cover_url = await uploadImage(cover, user.id, 'cover')
      const { error } = shop ? await supabase.from('shops').update(row).eq('id', shop.id) : await supabase.from('shops').insert({ ...row, owner_id: user.id })
      if (error) throw error
      await refresh(); nav('/profile')
    } catch (ex) { setErr(ex) } finally { setBusy(false) }
  }
  return (
    <form className="card" onSubmit={submit}>
      <label>Shop name</label><input value={f.name} onChange={set('name')} required />
      <label>Type</label><select value={f.type} onChange={set('type')}><option>Local Shop</option><option>Local Wholesaler</option></select>
      <label>City</label><select value={f.city} onChange={(e) => { setF({ ...f, city: e.target.value }); setPos(null) }}>{Object.keys(CITIES).map((c) => <option key={c}>{c}</option>)}</select>
      <label>Suburb</label><input value={f.suburb} onChange={set('suburb')} required />
      <label>Street address</label><input value={f.street} onChange={set('street')} />
      <div className="row" style={{ marginTop: 6 }}><button type="button" className="btn sm o" onClick={async () => { try { setPos(await getGPS()); alert('Shop pin set to your current location') } catch { alert('Could not get GPS') } }}>📍 Pin my current location</button>{pos && <span className="mut">Pinned ✓</span>}</div>
      <label>Shop phone</label><input type="tel" value={f.phone} onChange={set('phone')} required />
      <label>Logo</label><input type="file" name="logo" accept="image/*" />
      <label>Cover photo (Bronze+)</label><input type="file" name="cover" accept="image/*" />
      <Err e={err} />
      <button className="btn full" style={{ marginTop: 10 }} disabled={busy}>{busy ? 'Saving…' : shop ? 'Save shop' : 'Create shop (14-day Silver trial)'}</button>
    </form>
  )
}

function ProductForm() {
  const { user, shop } = useAuth()
  const [err, setErr] = useState(null)
  const [busy, setBusy] = useState(false)
  const { data: mine, reload } = useAsync(async () => (await supabase.from('products').select('*').eq('shop_id', shop.id).order('created_at', { ascending: false })).data || [], [shop.id])
  const plan = effectivePlan(shop)

  const submit = async (e) => {
    e.preventDefault(); setErr(null); setBusy(true)
    try {
      const el = e.target.elements
      const images = []
      for (const file of el.photos.files) images.push(await uploadImage(file, user.id, 'products'))
      const tiers = el.tiers.value.split(',').map((x) => x.split(':').map(Number)).filter((x) => x[0] > 0 && x[1] > 0)
        .map(([min, price]) => ({ min, price })).sort((a, b) => a.min - b.min)
      const options = {}
      el.opts.value.split(';').forEach((s) => { const [k, v] = s.split(':'); if (k && v) options[k.trim()] = v.split(',').map((x) => x.trim()).filter(Boolean) })
      const mode = el.mode.value
      const row = {
        shop_id: shop.id, title: el.title.value, category: el.cat.value, description: el.desc.value, mode, images,
        retail_price: +el.retail.value || 0, moq: Math.max(1, +el.moq.value || 1), tiers: mode === 'retail' ? [] : tiers, options,
      }
      if (mode !== 'retail' && !tiers.length) throw new Error('Add at least one wholesale tier, e.g. 10:4.5')
      const { error } = await supabase.from('products').insert(row)
      if (error) throw error
      e.target.reset(); reload()
    } catch (ex) { setErr(ex) } finally { setBusy(false) }
  }
  const boost = async (p) => {
    const price = prompt('Boost for 7 days — pay $1–$3 via EcoCash (demo: creates a pending payment for admin to confirm). Amount?', '1')
    if (!price) return
    const { error } = await supabase.from('payments').insert({ user_id: user.id, kind: 'boost', shop_id: shop.id, product_id: p.id, amount: Math.min(3, Math.max(1, +price)), method: 'EcoCash' })
    error ? setErr(error) : alert('Boost requested. It goes live when the payment is confirmed.')
  }
  const del = async (p) => { if (confirm('Delete this product?')) { await supabase.from('products').delete().eq('id', p.id); reload() } }
  const promote = async (p) => { const { error } = await supabase.from('products').update({ promoted: !p.promoted }).eq('id', p.id); error ? setErr(error) : reload() }

  return (
    <>
      <form className="card" onSubmit={submit}>
        <label>Photos (several allowed, auto-compressed)</label><input type="file" name="photos" accept="image/*" multiple />
        <label>Title</label><input name="title" required />
        <label>Category</label><select name="cat">{CATS.map((c) => <option key={c[0]}>{c[0]}</option>)}</select>
        <label>Description</label><textarea name="desc" />
        <label>Sell as</label><select name="mode"><option value="both">Retail + Wholesale</option><option value="retail">Retail only</option><option value="wholesale">Wholesale only</option></select>
        <label>Retail price (1 piece, USD)</label><input name="retail" type="number" step="0.01" defaultValue="5" />
        <label>Wholesale tiers (qty:price, comma separated)</label><input name="tiers" defaultValue="10:4.5,50:3.8" />
        <label>Minimum order quantity (wholesale)</label><input name="moq" type="number" defaultValue="10" />
        <label>Options (e.g. Colour: Red, Blue; Size: S, M)</label><input name="opts" />
        <p className="mut">Plan: {plan} · products listed: {mine?.length ?? 0}</p>
        <Err e={err} /><button className="btn full" disabled={busy}>{busy ? 'Posting…' : 'Post product'}</button>
      </form>
      {mine?.length > 0 && <h3>Your products</h3>}
      {mine?.map((p) => (
        <div className="card row sb" key={p.id}>
          <span>{p.title}{p.hidden && <span className="tag"> hidden (over plan limit)</span>}{p.promoted && <span className="tag g"> promoted</span>}</span>
          <span className="row"><button className="btn sm o" onClick={() => promote(p)}>{p.promoted ? 'Unpromote' : 'Promote'}</button><button className="btn sm y" onClick={() => boost(p)}>Boost</button><button className="btn sm r" onClick={() => del(p)}>✕</button></span>
        </div>
      ))}
    </>
  )
}

function StatusForm() {
  const { user, shop } = useAuth()
  const nav = useNavigate()
  const { data: prods } = useAsync(async () => (await supabase.from('products').select('id,title').eq('shop_id', shop.id).eq('hidden', false)).data || [], [shop.id])
  const [err, setErr] = useState(null)
  const [busy, setBusy] = useState(false)
  const submit = async (e) => {
    e.preventDefault(); setErr(null); setBusy(true)
    try {
      const el = e.target.elements
      const file = el.video.files[0]
      const video_url = file ? await uploadVideo(file, user.id) : null
      const { error } = await supabase.from('statuses').insert({ shop_id: shop.id, title: el.title.value, price_text: el.price.value, product_id: el.pid.value || null, video_url })
      if (error) throw error
      nav('/status')
    } catch (ex) { setErr(ex) } finally { setBusy(false) }
  }
  return (
    <form className="card" onSubmit={submit}>
      <label>Video (15–60 sec, up to 25MB)</label><input type="file" name="video" accept="video/*" />
      <label>Title</label><input name="title" required />
      <label>Price shown</label><input name="price" placeholder="$5" required />
      <label>Product (for “Buy Now”)</label>
      <select name="pid"><option value="">— none —</option>{(prods || []).map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}</select>
      <Err e={err} /><button className="btn full" style={{ marginTop: 10 }} disabled={busy}>{busy ? 'Uploading…' : 'Post status'}</button>
    </form>
  )
}
