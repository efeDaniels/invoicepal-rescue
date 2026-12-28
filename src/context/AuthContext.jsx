import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [loading, setLoading] = useState(true)
  const [profile, setProfile] = useState(null)
  // 'loading' until the account settings have arrived, 'error' if they could not be loaded.
  // Nothing that shows money may render before this is 'ready': the currency comes from here.
  const [profileStatus, setProfileStatus] = useState('loading')
  const navigate = useNavigate()

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setLoading(false)
    })
    const { data: listener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      setSession(nextSession)
      // A reset link always ends on the new-password page, wherever the email sent the user.
      if (event === 'PASSWORD_RECOVERY') navigate('/reset-password', { replace: true })
    })
    return () => listener.subscription.unsubscribe()
  }, [navigate])

  const userId = session?.user?.id

  const refreshProfile = useCallback(async () => {
    if (!userId) {
      setProfile(null)
      setProfileStatus('loading')
      return
    }
    const { data, error } = await supabase.from('profiles').select('*').eq('user_id', userId).maybeSingle()
    if (error) {
      setProfileStatus('error')
      return
    }
    // No row yet is fine: a new account has not saved any settings.
    setProfile(data ?? null)
    setProfileStatus('ready')
  }, [userId])

  const retryProfile = useCallback(() => {
    setProfileStatus('loading')
    return refreshProfile()
  }, [refreshProfile])

  useEffect(() => {
    refreshProfile()
  }, [refreshProfile])

  const value = useMemo(
    () => ({
      session,
      user: session?.user ?? null,
      loading,
      profile,
      profileStatus,
      retryProfile,
      currency: profile?.currency || 'USD',
      refreshProfile,
      signOut: () => supabase.auth.signOut(),
    }),
    [session, loading, profile, profileStatus, retryProfile, refreshProfile],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  return useContext(AuthContext)
}
