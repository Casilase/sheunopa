import { Link, useNavigate, useParams } from 'react-router-dom'
import { useApp } from '../context/AppContext.jsx'
import { supabase } from '../lib/supabase'
import { getGPS } from '../lib/utils'
import { PlanBadge, Spin, useAsync } from '../components/ui.jsx'
import MapView from '../components/MapView.jsx'

export default function MapPage() {
  const { shopId } = useParams()
  const { here, setLoc, km } = useApp()
  const nav = useNavigate()
  const { data, loading } = useAsync(async () => (await supabase.from('shops').select('*').not('lat', 'is', null)).data || [], [])
  if (loading) return <Spin />
  const sel = data.find((s) => s.id === shopId)
  const markers = [
    ...data.map((s) => ({ pos: [s.lat, s.lng], emoji: s.plan === 'Gold' ? '⭐' : '📍', popup: `${s.name} (${km(s).toFixed(1)} km)`, onClick: () => nav('/map/' + s.id) })),
    { pos: here, emoji: '🧍', popup: 'You' },
  ]
  return (
    <>
      <h2>Shops near you</h2>
      <MapView className="map-lg" markers={markers} center={sel ? [sel.lat, sel.lng] : here} zoom={sel ? 15 : 12} fit={!sel} />
      <p className="mut"><button className="btn sm o" onClick={async () => { try { setLoc(await getGPS()) } catch { alert('Could not get GPS') } }}>📍 Use my GPS</button></p>
      {[...data].sort((a, b) => km(a) - km(b)).map((s) => (
        <Link key={s.id} to={'/shop/' + s.id} className="card row sb"><div><b>{s.name}</b><PlanBadge shop={s} /><div className="mut">{[s.street, s.suburb, s.city].filter(Boolean).join(', ')}</div></div><b className="ok">{km(s).toFixed(1)} km</b></Link>
      ))}
    </>
  )
}
