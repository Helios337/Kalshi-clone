import type { Database } from 'bun:sqlite'
import type { AuthUser } from '../auth'
import { matchOrder, executeMatches } from '../engine/matcher'

export function handleOrders(req: Request, db: Database, user: AuthUser) {
  const url = new URL(req.url)
  const pathParts = url.pathname.split('/').filter(Boolean)

  if (req.method === 'POST' && pathParts.length === 2) {
    return placeOrder(req, db, user)
  }

  if (req.method === 'GET' && pathParts.length === 2) {
    return listOrders(req, db, user)
  }

  if (req.method === 'DELETE' && pathParts.length === 3) {
    return cancelOrder(db, pathParts[2]!, user)
  }

  return new Response('Not Found', { status: 404 })
}

async function placeOrder(req: Request, db: Database, user: AuthUser): Promise<Response> {
  let parsed: unknown
  try {
    parsed = await req.json()
  } catch {
    return new Response('Invalid JSON', { status: 400 })
  }

  const body = parsed as Record<string, unknown>
  const market_id = body.market_id as string | undefined
  const side = body.side as string | undefined
  const outcome = body.outcome as string | undefined
  const price_cents = body.price_cents as number | undefined
  const quantity = body.quantity as number | undefined

  if (!market_id || !side || !outcome || price_cents == null || quantity == null) {
    return new Response('market_id, side, outcome, price_cents, quantity required', {
      status: 400,
    })
  }

  if (!['buy', 'sell'].includes(side)) {
    return new Response('side must be buy or sell', { status: 400 })
  }

  if (!['yes', 'no'].includes(outcome)) {
    return new Response('outcome must be yes or no', { status: 400 })
  }

  if (price_cents < 1 || price_cents > 99) {
    return new Response('price_cents must be between 1 and 99', { status: 400 })
  }

  if (!Number.isInteger(quantity) || quantity < 1) {
    return new Response('quantity must be a positive integer', { status: 400 })
  }

  const market = db
    .query('SELECT * FROM markets WHERE id = ?')
    .get(market_id) as { status: string } | null
  if (!market) return new Response('Market not found', { status: 404 })
  if (market.status !== 'open') {
    return new Response('Market is not open for trading', { status: 400 })
  }

  if (side === 'buy') {
    const cost = price_cents * quantity
    const bal = db
      .query('SELECT balance_cents FROM users WHERE id = ?')
      .get(user.id) as { balance_cents: number } | null
    if (!bal) {
      return new Response('Insufficient balance', { status: 400 })
    }

    const reserved = db
      .query(
        `SELECT COALESCE(SUM(remaining * price_cents), 0) as reserved
         FROM orders
         WHERE user_id = ? AND side = 'buy' AND status IN ('open', 'partially_filled')`,
      )
      .get(user.id) as { reserved: number }

    const available = bal.balance_cents - reserved.reserved
    if (available < cost) {
      return new Response('Insufficient balance', { status: 400 })
    }
  }

  if (side === 'sell') {
    const pos = db
      .query(
        `SELECT shares_held FROM positions
         WHERE market_id = ? AND user_id = ? AND outcome = ?`,
      )
      .get(market_id, user.id, outcome) as { shares_held: number } | null

    const openSell = db
      .query(
        `SELECT COALESCE(SUM(remaining), 0) as reserved
         FROM orders
         WHERE user_id = ? AND market_id = ? AND outcome = ? AND side = 'sell'
           AND status IN ('open', 'partially_filled')`,
      )
      .get(user.id, market_id, outcome) as { reserved: number }

    const availableShares = (pos?.shares_held ?? 0) - openSell.reserved
    if (availableShares < quantity) {
      return new Response(
        `Insufficient shares. You need ${quantity} but have ${availableShares} available.`,
        { status: 400 },
      )
    }
  }

  const orderId = crypto.randomUUID()
  db.run(
    `INSERT INTO orders (id, market_id, user_id, side, outcome, price_cents, quantity, remaining)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [orderId, market_id, user.id, side, outcome, price_cents, quantity, quantity],
  )

  const order = db
    .query('SELECT * FROM orders WHERE id = ?')
    .get(orderId) as {
    id: string
    market_id: string
    user_id: string
    side: 'buy' | 'sell'
    outcome: 'yes' | 'no'
    price_cents: number
    quantity: number
    remaining: number
  }

  const matches = matchOrder(db, order)
  executeMatches(db, matches)

  const updatedOrder = db
    .query('SELECT * FROM orders WHERE id = ?')
    .get(orderId)

  return Response.json({ order: updatedOrder, matches }, { status: 201 })
}

function listOrders(req: Request, db: Database, user: AuthUser): Response {
  const url = new URL(req.url)
  const marketId = url.searchParams.get('market_id')
  const status = url.searchParams.get('status') || 'open'

  let orders
  if (marketId) {
    if (status === 'open') {
      orders = db
        .query(
          `SELECT * FROM orders
           WHERE user_id = ? AND market_id = ? AND status IN ('open', 'partially_filled')
           ORDER BY created_at DESC`,
        )
        .all(user.id, marketId)
    } else {
      orders = db
        .query(
          `SELECT * FROM orders
           WHERE user_id = ? AND market_id = ? AND status = ?
           ORDER BY created_at DESC`,
        )
        .all(user.id, marketId, status)
    }
  } else if (status === 'open') {
    orders = db
      .query(
        `SELECT * FROM orders
         WHERE user_id = ? AND status IN ('open', 'partially_filled')
         ORDER BY created_at DESC`,
      )
      .all(user.id)
  } else {
    orders = db
      .query(
        `SELECT * FROM orders
         WHERE user_id = ? AND status = ?
         ORDER BY created_at DESC`,
      )
      .all(user.id, status)
  }

  return Response.json({ orders })
}

function cancelOrder(db: Database, orderId: string, user: AuthUser): Response {
  const order = db
    .query('SELECT * FROM orders WHERE id = ?')
    .get(orderId) as { user_id: string; status: string } | null

  if (!order) return new Response('Order not found', { status: 404 })
  if (order.user_id !== user.id) {
    return new Response('Not your order', { status: 403 })
  }
  if (order.status !== 'open' && order.status !== 'partially_filled') {
    return new Response('Order already filled or cancelled', { status: 400 })
  }

  db.run(`UPDATE orders SET status = 'cancelled', remaining = 0 WHERE id = ?`, [
    orderId,
  ])

  return Response.json({ success: true })
}
