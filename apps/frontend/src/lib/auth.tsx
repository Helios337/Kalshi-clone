import { createClient, type JwtPayload, type SupabaseClient } from '@supabase/supabase-js'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'

const devAuthEnabled = import.meta.env.VITE_DEV_AUTH === 'true'
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
const DEV_TOKEN = 'dev:dev-trader'
const DEV_CLAIMS: JwtPayload = { sub: 'dev-trader' }

let supabase: SupabaseClient | null = null

if (supabaseUrl && supabaseKey) {
  supabase = createClient(supabaseUrl, supabaseKey)
} else if (!devAuthEnabled) {
  throw new Error('VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY required (or set VITE_DEV_AUTH=true)')
}

interface AuthContextValue {
  claims: JwtPayload | null
  isSignedIn: boolean
  signIn: () => Promise<void>
  signOut: () => Promise<void>
  supabase: SupabaseClient | null
  devAuthEnabled: boolean
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [claims, setClaims] = useState<JwtPayload | null>(() => {
    if (devAuthEnabled && sessionStorage.getItem('supabase_token') === DEV_TOKEN) {
      return DEV_CLAIMS
    }
    return null
  })

  useEffect(() => {
    if (!supabase) return

    const refreshClaims = async () => {
      const { data } = await supabase.auth.getClaims()
      setClaims(data?.claims ?? null)
    }

    void refreshClaims()

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event) => {
      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
        const { data: sessionData } = await supabase!.auth.getSession()
        if (sessionData?.session?.access_token) {
          sessionStorage.setItem('supabase_token', sessionData.session.access_token)
        }
      }
      if (event === 'SIGNED_OUT') {
        sessionStorage.removeItem('supabase_token')
      }
      void refreshClaims()
    })

    return () => subscription.unsubscribe()
  }, [])

  const signIn = async () => {
    if (devAuthEnabled) {
      devSignIn()
      return
    }
    if (!supabase) throw new Error('Supabase not configured')
    await supabase.auth.signInWithWeb3({
      chain: 'solana',
      statement: 'I confirm that I want to enter this market',
    })
  }

  const devSignIn = () => {
    sessionStorage.setItem('supabase_token', DEV_TOKEN)
    setClaims(DEV_CLAIMS)
  }

  const signOut = async () => {
    if (devAuthEnabled && sessionStorage.getItem('supabase_token') === DEV_TOKEN) {
      sessionStorage.removeItem('supabase_token')
      setClaims(null)
      return
    }
    if (supabase) await supabase.auth.signOut()
    sessionStorage.removeItem('supabase_token')
    setClaims(null)
  }

  return (
    <AuthContext.Provider
      value={{
        claims,
        isSignedIn: claims !== null,
        signIn,
        signOut,
        supabase,
        devAuthEnabled,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
