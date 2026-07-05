import type { Database } from 'bun:sqlite'
import type { AuthUser } from '../auth'

export function handlePortfolio(req: Request, db: Database, user: AuthUser): Response {
  const url = new URL(req.url)
  const pathParts = url.pathname.split('/').filter(Boolean)

  if (req.method === 'GET' && pathParts.length === 2) {
    return getPortfolio(db, user)
  }

  return new Response('Not Found', { status: 404 })
}

function getPortfolio(db: Database, user: AuthUser): Response {
  const userData = db
    .query('SELECT * FROM users WHERE id = ?')
    .get(user.id) as {
    id: string
    wallet_address: string
    display_name: string | null
    balance_cents: number
    created_at: string
  } | null

  if (!userData) {
    db.run(
      `INSERT INTO users (id, wallet_address)
       VALUES (?, ?) ON CONFLICT(id) DO NOTHING`,
      [user.id, user.wallet_address],
    )
    return Response.json({
      balance_cents: 100000,
      positions: [],
      open_orders: [],
      total_value_cents: 100000,
    })
  }

  const positions = db
    .query(
      `SELECT p.*, m.question, m.status, m.outcome as market_outcome
       FROM positions p
       JOIN markets m ON m.id = p.market_id
       WHERE p.user_id = ? AND p.shares_held > 0
       ORDER BY m.created_at DESC`,
    )
    .all(user.id) as {
    id: string
    market_id: string
    outcome: string
    shares_held: number
    avg_cost_cents: number
    question: string
    status: string
    market_outcome: string | null
  }[]

  const openOrders = db
    .query(
      `SELECT o.*, m.question
       FROM orders o
       JOIN markets m ON m.id = o.market_id
       WHERE o.user_id = ? AND o.status IN ('open', 'partially_filled')
       ORDER BY o.created_at DESC`,
    )
    .all(user.id)

  const positionValue = positions.reduce((sum, pos) => {
    const resolvedValue =
      pos.status === 'resolved'
        ? pos.market_outcome === pos.outcome
          ? pos.shares_held * 100
          : 0
        : pos.shares_held * 50
    return sum + resolvedValue
  }, 0)

  return Response.json({
    balance_cents: userData.balance_cents,
    positions,
    open_orders: openOrders,
    total_value_cents: userData.balance_cents + positionValue,
  })
}
