import { supabase } from './supabase'

export const CITIES = {
  Harare: [-17.829, 31.052], Bulawayo: [-20.157, 28.587], Mutare: [-18.973, 32.667],
  Gweru: [-19.455, 29.817], Masvingo: [-20.074, 30.832], Chitungwiza: [-18.013, 31.076], Kwekwe: [-18.928, 29.815],
}
export const CATS = [
  ['Electronics', '💻'], ['Phones', '📱'], ['Clothes', '👕'], ['Furniture', '🛋️'],
  ['Building Materials', '🧱'], ['Groceries', '🛒'], ['Car Parts', '🔧'], ['Beauty', '💄'],
]
export const catEmoji = (c) => (CATS.find((x) => x[0] === c) || [0, '📦'])[1]
export const PLAN_RANK = { Free: 0, Bronze: 1, Silver: 2, Gold: 3 }
export const BADGE = { Bronze: '🥉 Bronze', Silver: '✔ Trusted Shop', Gold: '★ Top Seller' }

export const effectivePlan = (s) =>
  s?.plan && s.plan !== 'Free' && s.plan_ends && new Date(s.plan_ends) < new Date() ? 'Free' : s?.plan || 'Free'

export function haversine(a, b) {
  const R = 6371, r = (x) => (x * Math.PI) / 180
  const dl = r(b[0] - a[0]), dn = r(b[1] - a[1])
  const h = Math.sin(dl / 2) ** 2 + Math.cos(r(a[0])) * Math.cos(r(b[0])) * Math.sin(dn / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

export const wa = (phone) => 'https://wa.me/' + String(phone || '').replace(/\D/g, '').replace(/^0/, '263')
export const timeCAT = (d) => new Date(d).toLocaleTimeString('en-GB', { timeZone: 'Africa/Harare', hour: '2-digit', minute: '2-digit' })
export const dateCAT = (d) => new Date(d).toLocaleDateString('en-GB', { timeZone: 'Africa/Harare', day: 'numeric', month: 'short', year: 'numeric' })

/** Price for a quantity. tiers = [{min, price}] ascending. */
export function unitPrice(p, mode, qty) {
  if (mode !== 'wholesale' || !p.tiers?.length) return Number(p.retail_price)
  let price = Number(p.tiers[0].price)
  for (const t of p.tiers) if (qty >= t.min) price = Number(t.price)
  return price
}
export const lowestPrice = (p) => (p.tiers?.length ? Math.min(...p.tiers.map((t) => Number(t.price))) : Number(p.retail_price))
export const canRetail = (p) => p.mode !== 'wholesale'
export const canWholesale = (p) => p.mode !== 'retail' && p.tiers?.length > 0

/** Which shops should a buyer in `city` see in feeds? (Free/Bronze: own city, Silver: +2 nearest cities, Gold: nationwide) */
export function inCoverage(shop, city) {
  const plan = effectivePlan(shop)
  if (shop.city === city || plan === 'Gold') return true
  if (plan === 'Silver') {
    const near = Object.keys(CITIES).filter((c) => c !== shop.city)
      .sort((a, b) => haversine(CITIES[shop.city], CITIES[a]) - haversine(CITIES[shop.city], CITIES[b])).slice(0, 2)
    return near.includes(city)
  }
  return false
}
export function rankProducts(list, km) {
  const score = (p) => (p.boost_until && new Date(p.boost_until) > new Date() ? 100 : 0)
    + (p.promoted ? 50 : 0) + PLAN_RANK[effectivePlan(p.shop)] * 10 - km(p.shop) / 100
  return [...list].sort((a, b) => score(b) - score(a))
}

/** Free OpenStreetMap geocoder (Nominatim). Low volume only — switch to a paid geocoder at scale. */
export async function geocode(q, city) {
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=zw&q=${encodeURIComponent(q + ', ' + (city || '') + ', Zimbabwe')}`
    const r = await fetch(url, { headers: { Accept: 'application/json' } })
    const j = await r.json()
    return j[0] ? [parseFloat(j[0].lat), parseFloat(j[0].lon)] : null
  } catch { return null }
}

/** Resize to ~900px JPEG (low data), upload to public 'media' bucket, return public URL. */
export async function uploadImage(file, userId, folder = 'img', bucket = 'media') {
  const blob = await new Promise((res, rej) => {
    const img = new Image()
    img.onload = () => {
      const k = Math.min(1, 900 / Math.max(img.width, img.height))
      const c = document.createElement('canvas')
      c.width = img.width * k; c.height = img.height * k
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
      c.toBlob((b) => (b ? res(b) : rej(new Error('Image failed'))), 'image/jpeg', 0.75)
    }
    img.onerror = () => rej(new Error('Could not read image'))
    img.src = URL.createObjectURL(file)
  })
  const path = `${userId}/${folder}/${crypto.randomUUID()}.jpg`
  const { error } = await supabase.storage.from(bucket).upload(path, blob, { contentType: 'image/jpeg' })
  if (error) throw error
  return bucket === 'media' ? supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl : path
}

export function videoDuration(file) {
  return new Promise((res) => {
    const v = document.createElement('video')
    v.preload = 'metadata'
    v.onloadedmetadata = () => res(v.duration)
    v.onerror = () => res(0)
    v.src = URL.createObjectURL(file)
  })
}
export async function uploadVideo(file, userId) {
  const d = await videoDuration(file)
  if (d && (d < 5 || d > 61)) throw new Error('Video must be about 15–60 seconds')
  if (file.size > 25 * 1024 * 1024) throw new Error('Video is over 25MB — record at lower quality')
  const path = `${userId}/video/${crypto.randomUUID()}.mp4`
  const { error } = await supabase.storage.from('media').upload(path, file, { contentType: file.type || 'video/mp4' })
  if (error) throw error
  return supabase.storage.from('media').getPublicUrl(path).data.publicUrl
}

export const getGPS = () => new Promise((res, rej) =>
  navigator.geolocation
    ? navigator.geolocation.getCurrentPosition((p) => res([p.coords.latitude, p.coords.longitude]), rej, { timeout: 10000, enableHighAccuracy: true })
    : rej(new Error('GPS not available')))
