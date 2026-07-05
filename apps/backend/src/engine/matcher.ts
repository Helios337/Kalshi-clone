import type { Database } from 'bun:sqlite'

export interface Order {
  id: string
  market_id: string
  user_id: string
  side: 'buy' | 'sell'
  outcome: 'yes' | 'no'
  price_cents: number
  quantity: number
  remaining: number
}

export interface Match {
  taker_order_id: string
  maker_order_id: string
  price_cents: number
  quantity: number
  taker?: Order
  maker?: Order
}

export function matchOrder(db: Database, order: Order): Match[] {
  const oppositeSide = order.side === 'buy' ? 'sell' : 'buy'
  const priceOp = order.side === 'buy' ? '<=' : '>='

  const makers = db
    .query(
      `SELECT * FROM orders
       WHERE market_id = $market_id
         AND outcome = $outcome
         AND side = $side
         AND status IN ('open', 'partially_filled')
         AND price_cents ${priceOp} $price_cents
       ORDER BY
         price_cents ${order.side === 'buy' ? 'ASC' : 'DESC'},
         created_at ASC`,
    )
    .all({
      $market_id: order.market_id,
      $outcome: order.outcome,
      $side: oppositeSide,
      $price_cents: order.price_cents,
    }) as Order[]

  const matches: Match[] = []
  let remaining = order.remaining

  for (const maker of makers) {
    if (remaining <= 0) break
    if (maker.user_id === order.user_id) continue

    const matchQty = Math.min(remaining, maker.remaining)
    if (matchQty <= 0) continue

    matches.push({
      taker_order_id: order.id,
      maker_order_id: maker.id,
      price_cents: maker.price_cents,
      quantity: matchQty,
      taker: order,
      maker,
    })

    remaining -= matchQty
  }

  return matches
}

export function executeMatches(db: Database, matches: Match[]) {
  for (const match of matches) {
    const makerExists = db
      .query('SELECT 1 FROM orders WHERE id = ?')
      .get(match.maker_order_id)
    const takerExists = db
      .query('SELECT 1 FROM orders WHERE id = ?')
      .get(match.taker_order_id)
    if (!makerExists || !takerExists) continue

    executeMatch(db, match.taker_order_id, match.maker_order_id, match)
  }
}

export function executeMatch(
  db: Database,
  _takerId: string,
  _makerId: string,
  match: Match,
) {
  const maker = match.maker ?? (db
    .query('SELECT * FROM orders WHERE id = ?')
    .get(match.maker_order_id) as Order | null)
  if (!maker) throw new Error('Maker order not found')

  const taker = match.taker ?? (db
    .query('SELECT * FROM orders WHERE id = ?')
    .get(match.taker_order_id) as Order | null)
  if (!taker) throw new Error('Taker order not found')

  const newMakerRemaining = maker.remaining - match.quantity
  const makerStatus =
    newMakerRemaining === 0 ? 'filled' : 'partially_filled'
  const newTakerRemaining = taker.remaining - match.quantity
  const takerStatus =
    newTakerRemaining === 0 ? 'filled' : 'partially_filled'

  const isTakerBuyer = taker.side === 'buy'
  const buyOrderId = isTakerBuyer ? taker.id : maker.id
  const sellOrderId = isTakerBuyer ? maker.id : taker.id
  const buyerId = isTakerBuyer ? taker.user_id : maker.user_id
  const sellerId = isTakerBuyer ? maker.user_id : taker.user_id

  db.run('BEGIN TRANSACTION')
  try {
    db.run(
      `UPDATE orders SET remaining = ?, status = ? WHERE id = ?`,
      [newMakerRemaining, makerStatus, maker.id],
    )

    db.run(
      `UPDATE orders SET remaining = ?, status = ? WHERE id = ?`,
      [newTakerRemaining, takerStatus, taker.id],
    )

    const tradeId = crypto.randomUUID()
    db.run(
      `INSERT INTO trades (id, market_id, buy_order_id, sell_order_id, buyer_id, seller_id, outcome, price_cents, quantity)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        tradeId,
        maker.market_id,
        buyOrderId,
        sellOrderId,
        buyerId,
        sellerId,
        maker.outcome,
        match.price_cents,
        match.quantity,
      ],
    )

    const cost = match.price_cents * match.quantity

    db.run(
      `UPDATE users SET balance_cents = balance_cents - ? WHERE id = ?`,
      [cost, buyerId],
    )
    db.run(
      `UPDATE users SET balance_cents = balance_cents + ? WHERE id = ?`,
      [cost, sellerId],
    )

    db.run(
      `UPDATE markets SET volume_cents = volume_cents + ? WHERE id = ?`,
      [cost, maker.market_id],
    )

    updateBuyerPosition(
      db,
      maker.market_id,
      buyerId,
      maker.outcome,
      match.quantity,
      match.price_cents,
    )
    updateSellerPosition(
      db,
      maker.market_id,
      sellerId,
      maker.outcome,
      match.quantity,
    )

    db.run('COMMIT')
  } catch (e) {
    db.run('ROLLBACK')
    throw e
  }
}

function updateBuyerPosition(
  db: Database,
  marketId: string,
  buyerId: string,
  outcome: string,
  quantity: number,
  priceCents: number,
) {
  const existing = db
    .query(
      `SELECT id, shares_held, avg_cost_cents FROM positions
       WHERE market_id = ? AND user_id = ? AND outcome = ?`,
    )
    .get(marketId, buyerId, outcome) as {
    id: string
    shares_held: number
    avg_cost_cents: number
  } | null

  if (existing) {
    const newShares = existing.shares_held + quantity
    const newAvgCost = Math.round(
      (existing.avg_cost_cents * existing.shares_held +
        priceCents * quantity) /
        newShares,
    )

    db.run(
      `UPDATE positions SET shares_held = ?, avg_cost_cents = ? WHERE id = ?`,
      [newShares, newAvgCost, existing.id],
    )
  } else {
    db.run(
      `INSERT INTO positions (id, market_id, user_id, outcome, shares_held, avg_cost_cents)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        crypto.randomUUID(),
        marketId,
        buyerId,
        outcome,
        quantity,
        priceCents,
      ],
    )
  }
}

function updateSellerPosition(
  db: Database,
  marketId: string,
  sellerId: string,
  outcome: string,
  quantity: number,
) {
  const existing = db
    .query(
      `SELECT id, shares_held FROM positions
       WHERE market_id = ? AND user_id = ? AND outcome = ?`,
    )
    .get(marketId, sellerId, outcome) as { id: string; shares_held: number } | null

  if (!existing) throw new Error('Seller has no position')

  const newShares = existing.shares_held - quantity
  if (newShares <= 0) {
    db.run(`DELETE FROM positions WHERE id = ?`, [existing.id])
  } else {
    db.run(`UPDATE positions SET shares_held = ? WHERE id = ?`, [
      newShares,
      existing.id,
    ])
  }
}
