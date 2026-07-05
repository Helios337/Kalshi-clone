const DEV_PREFIX = 'dev:'

export function isDevAuthEnabled(): boolean {
  return process.env.DEV_AUTH === 'true'
}

export function verifyDevToken(token: string): { id: string; wallet_address: string } | null {
  if (!isDevAuthEnabled()) return null
  if (!token.startsWith(DEV_PREFIX)) return null

  const userId = token.slice(DEV_PREFIX.length)
  if (!userId || userId.length > 64) return null

  return {
    id: userId,
    wallet_address: `${userId}@dev.local`,
  }
}

export const DEV_TOKEN = `${DEV_PREFIX}dev-trader`
