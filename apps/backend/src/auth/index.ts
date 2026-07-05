import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { isDevAuthEnabled, verifyDevToken } from './dev'

const SUPABASE_URL = process.env.SUPABASE_URL
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY

export interface AuthUser {
  id: string
  wallet_address: string
}

let supabase: SupabaseClient | null = null

if (SUPABASE_URL && SUPABASE_SERVICE_KEY) {
  supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY)
} else if (!isDevAuthEnabled()) {
  throw new Error('SUPABASE_URL and SUPABASE_SERVICE_KEY env vars required (or set DEV_AUTH=true)')
}

export async function verifyToken(token: string): Promise<AuthUser | null> {
  const devUser = verifyDevToken(token)
  if (devUser) return devUser

  if (!supabase) return null

  const { data, error } = await supabase.auth.getUser(token)
  if (error || !data.user) return null

  const walletAddress =
    data.user.user_metadata?.sub ??
    data.user.user_metadata?.wallet_address ??
    data.user.email ??
    data.user.id

  return {
    id: data.user.id,
    wallet_address: walletAddress,
  }
}

export { supabase, isDevAuthEnabled }
