import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { CITIES, haversine } from '../lib/utils'
import { translate } from '../lib/i18n'

const Ctx = createContext(null)
export const useApp = () => useContext(Ctx)
const ls = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d } catch { return d } }

export function AppProvider({ children }) {
  const [city, setCity] = useState(() => ls('mh_city', 'Harare'))
  const [loc, setLoc] = useState(() => ls('mh_loc', null))
  const [cur, setCur] = useState(() => ls('mh_cur', 'USD'))
  const [lang, setLang] = useState(() => ls('mh_lang', 'en'))
  const [rate, setRate] = useState(26)
  const [cart, setCart] = useState(() => ls('mh_cart', []))

  useEffect(() => localStorage.setItem('mh_city', JSON.stringify(city)), [city])
  useEffect(() => localStorage.setItem('mh_loc', JSON.stringify(loc)), [loc])
  useEffect(() => localStorage.setItem('mh_cur', JSON.stringify(cur)), [cur])
  useEffect(() => localStorage.setItem('mh_lang', JSON.stringify(lang)), [lang])
  useEffect(() => localStorage.setItem('mh_cart', JSON.stringify(cart)), [cart])
  useEffect(() => {
    supabase.from('app_settings').select('value').eq('key', 'zwg_rate').maybeSingle()
      .then(({ data }) => data && setRate(Number(data.value) || 26))
  }, [])

  const here = loc || CITIES[city]
  const km = useCallback((shop) => (shop?.lat != null ? haversine(here, [shop.lat, shop.lng]) : 0), [here[0], here[1]]) // eslint-disable-line
  const money = (x) => (cur === 'USD' ? '$' + Number(x).toFixed(2).replace(/\.00$/, '') : 'ZWG ' + Math.round(x * rate).toLocaleString())
  const t = (k) => translate(lang, k)

  const addToCart = (item) => setCart((c) => {
    const key = (i) => i.product_id + i.mode + JSON.stringify(i.options)
    const ix = c.findIndex((i) => key(i) === key(item))
    if (ix >= 0) { const n = [...c]; n[ix] = { ...n[ix], qty: n[ix].qty + item.qty }; return n }
    return [...c, item]
  })
  const setQty = (i, q) => setCart((c) => c.map((x, k) => (k === i ? { ...x, qty: Math.max(x.mode === 'wholesale' ? x.moq : 1, q) } : x)))
  const removeItem = (i) => setCart((c) => c.filter((_, k) => k !== i))
  const clearShop = (shopId) => setCart((c) => c.filter((x) => x.shop_id !== shopId))

  const value = { city, setCity, loc, setLoc, here, km, cur, setCur, lang, setLang, rate, money, t, cart, addToCart, setQty, removeItem, clearShop,
    cartCount: cart.reduce((n, c) => n + c.qty, 0) }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
