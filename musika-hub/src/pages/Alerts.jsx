import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { dateCAT, timeCAT } from '../lib/utils'
import { Spin, useAsync } from '../components/ui.jsx'

export default function Alerts() {
  const { data, loading, reload } = useAsync(async () => (await supabase.from('alerts').select('*').order('created_at', { ascending: false }).limit(100)).data || [], [])
  useEffect(() => {
    const ch = supabase.channel('alerts-live').on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'alerts' }, reload).subscribe()
    return () => { supabase.removeChannel(ch) }
  }, []) // eslint-disable-line
  useEffect(() => { if (data?.some((a) => !a.read)) supabase.from('alerts').update({ read: true }).eq('read', false).then(() => {}) }, [data])
  if (loading) return <Spin />
  return (
    <>
      <h2>Alerts</h2>
      {data.map((a) => (
        <Link key={a.id} className="card" style={{ display: 'block', borderLeft: a.read ? 'none' : '4px solid var(--y)' }} to={a.link || '/alerts'}>
          {a.body}<div className="mut">{dateCAT(a.created_at)} {timeCAT(a.created_at)}</div>
        </Link>
      ))}
      {!data.length && <div className="empty">No alerts yet.</div>}
    </>
  )
}
