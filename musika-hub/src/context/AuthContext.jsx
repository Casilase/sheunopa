import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

const Ctx = createContext(null)
export const useAuth = () => useContext(Ctx)

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [profile, setProfile] = useState(null)
  const [shop, setShop] = useState(null)
  const [loading, setLoading] = useState(true)

  const load = useCallback(async (uid) => {
    if (!uid) { setProfile(null); setShop(null); return }
    const [p, s] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', uid).maybeSingle(),
      supabase.from('shops').select('*').eq('owner_id', uid).maybeSingle(),
    ])
    setProfile(p.data); setShop(s.data)
  }, [])

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session); load(data.session?.user?.id).finally(() => setLoading(false))
    })
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => { setSession(s); load(s?.user?.id) })
    return () => sub.subscription.unsubscribe()
  }, [load])

  const value = {
    session, user: session?.user || null, profile, shop, loading,
    refresh: () => load(session?.user?.id),
    signOut: () => supabase.auth.signOut(),
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
