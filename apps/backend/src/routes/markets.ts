import type { Database } from 'bun:sqlite'
import type { AuthUser } from '../auth'

export function handleMarkets(req: Request, db: Database, user?: AuthUser) {
  const url = new URL(req.url)
  const pathParts = url.pathname.split('/').filter(Boolean)

  if (req.method === 'GET' && pathParts.length === 2) {
    return listMarkets(db, url)
  }

  if (req.method === 'GET' && pathParts.length === 3) {
    return getMarket(db, pathParts[2]!)
  }

  if (req.method === 'POST' && pathParts.length === 2) {
    if (!user) return new Response('Unauthorized', { status: 401 })
    return createMarket(req, db, user)
  }

  if (req.method === 'POST' && pathParts.length === 4 && pathParts[3] === 'close') {
    if (!user) return new Response('Unauthorized', { status: 401 })
    return closeMarket(db, pathParts[2]!, user)
  }

  if (req.method === 'POST' && pathParts.length === 4 && pathParts[3] === 'resolve') {
    if (!user) return new Response('Unauthorized', { status: 401 })
    return resolveMarket(req, db, pathParts[2]!, user)
  }

  if (req.method === 'GET' && pathParts.length === 4 && pathParts[3] === 'orderbook') {
    return getOrderBook(db, pathParts[2]!, url)
  }

  return new Response('Not Found', { status: 404 })
}

function listMarkets(db: Database, url: URL): Response {
  const status = url.searchParams.get('status') || 'open'
  const page = parseInt(url.searchParams.get('page') || '1')
  const limit = Math.min(parseInt(url.searchParams.get('limit') || '20'), 100)
  const offset = (page - 1) * limit

  const markets = db
    .query(
      `SELECT m.*, u.wallet_address as creator_wallet
       FROM markets m
       JOIN users u ON u.id = m.created_by
       WHERE m.status = ?
       ORDER BY m.created_at DESC
       LIMIT ? OFFSET ?`,
    )
    .all(status, limit, offset)

  const total = db
    .query('SELECT COUNT(*) as count FROM markets WHERE status = ?')
    .get(status) as { count: number }

  return Response.json({ markets, total: total.count, page, limit })
}

function getMarket(db: Database, id: string): Response {
  const market = db
    .query(
      `SELECT m.*, u.wallet_address as creator_wallet
       FROM markets m
       JOIN users u ON u.id = m.created_by
       WHERE m.id = ?`,
    )
    .get(id)

  if (!market) return new Response('Market not found', { status: 404 })

  return Response.json(market)
}

async function createMarket(req: Request, db: Database, user: AuthUser): Promise<Response> {
  let parsed: unknown
  try {
    parsed = await req.json()
  } catch {
    return new Response('Invalid JSON', { status: 400 })
  }

  const body = parsed as Record<string, unknown>
  const question = body.question as string | undefined
  const description = body.description as string | undefined
  const resolution_criteria = body.resolution_criteria as string | undefined
  const close_time = body.close_time as string | undefined

  if (!question || typeof question !== 'string') {
    return new Response('question is required', { status: 400 })
  }

  const id = crypto.randomUUID()
  db.run(
    `INSERT INTO markets (id, question, description, resolution_criteria, close_time, created_by)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      id,
      question,
      description || '',
      resolution_criteria || '',
      close_time || null,
      user.id,
    ],
  )

  const market = db.query('SELECT * FROM markets WHERE id = ?').get(id)
  return Response.json(market, { status: 201 })
}

function closeMarket(db: Database, id: string, user: AuthUser): Response {
  const market = db.query('SELECT * FROM markets WHERE id = ?').get(id) as {
    status: string
    created_by: string
  } | null
  if (!market) return new Response('Market not found', { status: 404 })
  if (market.created_by !== user.id) {
    return new Response('Only the market creator can close this market', { status: 403 })
  }
  if (market.status !== 'open') {
    return new Response('Market is not open', { status: 400 })
  }

  db.run('BEGIN TRANSACTION')
  try {
    db.run(`UPDATE markets SET status = 'closed' WHERE id = ?`, [id])
    db.run(
      `UPDATE orders SET status = 'cancelled', remaining = 0
       WHERE market_id = ? AND status IN ('open', 'partially_filled')`,
      [id],
    )
    db.run('COMMIT')
  } catch (e) {
    db.run('ROLLBACK')
    throw e
  }

  return Response.json({ success: true })
}

async function resolveMarket(
  req: Request,
  db: Database,
  id: string,
  user: AuthUser,
): Promise<Response> {
  const market = db.query('SELECT * FROM markets WHERE id = ?').get(id) as {
    status: string
    created_by: string
  } | null
  if (!market) return new Response('Market not found', { status: 404 })
  if (market.created_by !== user.id) {
    return new Response('Only the market creator can resolve this market', {
      status: 403,
    })
  }
  if (market.status !== 'closed') {
    return new Response('Market must be closed before resolving', { status: 400 })
  }

  let parsed: unknown
  try {
    parsed = await req.json()
  } catch {
    return new Response('Invalid JSON', { status: 400 })
  }

  const body = parsed as Record<string, unknown>
  const outcome = body.outcome as string | undefined

  if (!outcome || !['yes', 'no'].includes(outcome)) {
    return new Response('outcome must be "yes" or "no"', { status: 400 })
  }

  db.run('BEGIN TRANSACTION')
  try {
    db.run(`UPDATE markets SET status = 'resolved', outcome = ? WHERE id = ?`, [
      outcome,
      id,
    ])

    const positions = db
      .query(`SELECT * FROM positions WHERE market_id = ? AND outcome = ?`)
      .all(id, outcome) as {
      id: string
      user_id: string
      shares_held: number
    }[]

    for (const pos of positions) {
      const payout = pos.shares_held * 100
      db.run(`UPDATE users SET balance_cents = balance_cents + ? WHERE id = ?`, [
        payout,
        pos.user_id,
      ])
    }

    const loserPositions = db
      .query(`SELECT id FROM positions WHERE market_id = ? AND outcome != ?`)
      .all(id, outcome) as { id: string }[]

    for (const pos of loserPositions) {
      db.run(`DELETE FROM positions WHERE id = ?`, [pos.id])
    }

    db.run('COMMIT')
  } catch (e) {
    db.run('ROLLBACK')
    throw e
  }

  return Response.json({ success: true })
}

function getOrderBook(db: Database, marketId: string, url: URL): Response {
  const outcome = url.searchParams.get('outcome') || 'yes'

  const bids = db
    .query(
      `SELECT price_cents, SUM(remaining) as quantity
       FROM orders
       WHERE market_id = ? AND outcome = ? AND side = 'buy' AND status IN ('open', 'partially_filled')
       GROUP BY price_cents
       ORDER BY price_cents DESC
       LIMIT 20`,
    )
    .all(marketId, outcome) as { price_cents: number; quantity: number }[]

  const asks = db
    .query(
      `SELECT price_cents, SUM(remaining) as quantity
       FROM orders
       WHERE market_id = ? AND outcome = ? AND side = 'sell' AND status IN ('open', 'partially_filled')
       GROUP BY price_cents
       ORDER BY price_cents ASC
       LIMIT 20`,
    )
    .all(marketId, outcome) as { price_cents: number; quantity: number }[]

  return Response.json({ market_id: marketId, outcome, bids, asks })
}
