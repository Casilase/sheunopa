import { useParams, useSearchParams } from 'react-router-dom'
import { useApp } from '../context/AppContext.jsx'
import { supabase } from '../lib/supabase'
import { inCoverage, rankProducts } from '../lib/utils'
import { ProductCard, ShopCard, Spin, useAsync } from '../components/ui.jsx'
import { PSEL } from './Home.jsx'

export function Category() {
  const { name } = useParams()
  const { city, km } = useApp()
  const { data, loading } = useAsync(async () => (await supabase.from('products').select(PSEL).eq('hidden', false).eq('category', name).limit(100)).data || [], [name])
  if (loading) return <Spin />
  const list = rankProducts(data.filter((p) => inCoverage(p.shop, city)), km)
  return (
    <>
      <h2>{name}</h2>
      {list.length ? <div className="grid">{list.map((p) => <ProductCard key={p.id} p={p} />)}</div> : <div className="empty">Nothing here yet.</div>}
    </>
  )
}

export function SearchPage() {
  const [sp] = useSearchParams()
  const q = (sp.get('q') || '').trim()
  const { km } = useApp()
  const { data, loading } = useAsync(async () => {
    if (!q) return { prods: [], shops: [] }
    const like = `%${q.replace(/[%,]/g, ' ')}%`
    const [p, s] = await Promise.all([
      supabase.from('products').select(PSEL).eq('hidden', false).or(`title.ilike.${like},description.ilike.${like},category.ilike.${like}`).limit(60),
      supabase.from('shops').select('*').ilike('name', like).limit(10),
    ])
    return { prods: p.data || [], shops: s.data || [] }
  }, [q])
  if (loading) return <Spin />
  const prods = rankProducts(data.prods, km)
  return (
    <>
      <h2>Results for “{q}”</h2>
      {data.shops.map((s) => <ShopCard key={s.id} s={s} />)}
      {prods.length ? <div className="grid">{prods.map((p) => <ProductCard key={p.id} p={p} />)}</div> : <div className="empty">No products found.</div>}
    </>
  )
}
