import { test, expect, describe } from 'bun:test'
import { Database } from 'bun:sqlite'
import { matchOrder, executeMatches, executeMatch } from './matcher'
import { CREATE_TABLES } from '../db/schema'

function createTestDb(): Database {
  const db = new Database(':memory:')
  db.run('PRAGMA journal_mode=WAL')
  db.run('PRAGMA foreign_keys=ON')
  db.run(CREATE_TABLES)
  return db
}

function seedMarket(db: Database) {
  seedUser(db, 'user-admin', 0)
  db.run(
    `INSERT INTO markets (id, question, status, created_by)
     VALUES (?, ?, ?, ?)`,
    ['market-1', 'Test market?', 'open', 'user-admin'],
  )
}

function seedUser(db: Database, id: string, balance: number) {
  db.run(
    `INSERT INTO users (id, wallet_address, balance_cents)
     VALUES (?, ?, ?)`,
    [id, `${id}@solana`, balance],
  )
}

function seedOrder(
  db: Database,
  overrides: {
    id: string
    market_id: string
    user_id: string
    side: 'buy' | 'sell'
    outcome: 'yes' | 'no'
    price_cents: number
    quantity: number
    remaining?: number
    status?: string
  },
) {
  db.run(
    `INSERT INTO orders (id, market_id, user_id, side, outcome, price_cents, quantity, remaining, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      overrides.id,
      overrides.market_id,
      overrides.user_id,
      overrides.side,
      overrides.outcome,
      overrides.price_cents,
      overrides.quantity,
      overrides.remaining ?? overrides.quantity,
      overrides.status ?? 'open',
    ],
  )
}

function seedPosition(
  db: Database,
  userId: string,
  marketId: string,
  outcome: 'yes' | 'no',
  shares: number,
) {
  db.run(
    `INSERT INTO positions (id, market_id, user_id, outcome, shares_held, avg_cost_cents)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [crypto.randomUUID(), marketId, userId, outcome, shares, 40],
  )
}

describe('matchOrder', () => {
  test('matches buy order with lower ask', () => {
    const db = createTestDb()
    seedUser(db, 'user-a', 10000)
    seedUser(db, 'user-b', 10000)
    seedMarket(db)

    seedOrder(db, {
      id: 'ask-1',
      market_id: 'market-1',
      user_id: 'user-b',
      side: 'sell',
      outcome: 'yes',
      price_cents: 40,
      quantity: 10,
    })

    const buyOrder = {
      id: 'buy-1',
      market_id: 'market-1',
      user_id: 'user-a',
      side: 'buy' as const,
      outcome: 'yes' as const,
      price_cents: 50,
      quantity: 10,
      remaining: 10,
    }

    const matches = matchOrder(db, buyOrder)
    expect(matches).toHaveLength(1)
    expect(matches[0]!.price_cents).toBe(40)
    expect(matches[0]!.quantity).toBe(10)
  })

  test('no match when buy price below lowest ask', () => {
    const db = createTestDb()
    seedUser(db, 'user-a', 10000)
    seedUser(db, 'user-b', 10000)
    seedMarket(db)

    seedOrder(db, {
      id: 'ask-1',
      market_id: 'market-1',
      user_id: 'user-b',
      side: 'sell',
      outcome: 'yes',
      price_cents: 60,
      quantity: 10,
    })

    const buyOrder = {
      id: 'buy-1',
      market_id: 'market-1',
      user_id: 'user-a',
      side: 'buy' as const,
      outcome: 'yes' as const,
      price_cents: 50,
      quantity: 10,
      remaining: 10,
    }

    const matches = matchOrder(db, buyOrder)
    expect(matches).toHaveLength(0)
  })

  test('skips own orders', () => {
    const db = createTestDb()
    seedUser(db, 'user-a', 10000)
    seedMarket(db)

    seedOrder(db, {
      id: 'ask-1',
      market_id: 'market-1',
      user_id: 'user-a',
      side: 'sell',
      outcome: 'yes',
      price_cents: 40,
      quantity: 10,
    })

    const buyOrder = {
      id: 'buy-1',
      market_id: 'market-1',
      user_id: 'user-a',
      side: 'buy' as const,
      outcome: 'yes' as const,
      price_cents: 50,
      quantity: 10,
      remaining: 10,
    }

    const matches = matchOrder(db, buyOrder)
    expect(matches).toHaveLength(0)
  })

  test('partial match', () => {
    const db = createTestDb()
    seedUser(db, 'user-a', 10000)
    seedUser(db, 'user-b', 10000)
    seedMarket(db)

    seedOrder(db, {
      id: 'ask-1',
      market_id: 'market-1',
      user_id: 'user-b',
      side: 'sell',
      outcome: 'yes',
      price_cents: 40,
      quantity: 5,
    })

    const buyOrder = {
      id: 'buy-1',
      market_id: 'market-1',
      user_id: 'user-a',
      side: 'buy' as const,
      outcome: 'yes' as const,
      price_cents: 50,
      quantity: 10,
      remaining: 10,
    }

    const matches = matchOrder(db, buyOrder)
    expect(matches).toHaveLength(1)
    expect(matches[0]!.quantity).toBe(5)
  })
})

describe('executeMatch', () => {
  test('updates balances and positions for buy taker', () => {
    const db = createTestDb()
    seedUser(db, 'user-buyer', 10000)
    seedUser(db, 'user-seller', 10000)
    seedMarket(db)

    seedOrder(db, {
      id: 'ask-1',
      market_id: 'market-1',
      user_id: 'user-seller',
      side: 'sell',
      outcome: 'yes',
      price_cents: 40,
      quantity: 10,
    })

    seedOrder(db, {
      id: 'buy-1',
      market_id: 'market-1',
      user_id: 'user-buyer',
      side: 'buy',
      outcome: 'yes',
      price_cents: 50,
      quantity: 10,
      remaining: 10,
    })

    seedPosition(db, 'user-seller', 'market-1', 'yes', 10)

    executeMatch(db, 'buy-1', 'ask-1', {
      taker_order_id: 'buy-1',
      maker_order_id: 'ask-1',
      price_cents: 40,
      quantity: 10,
    })

    const buyer = db
      .query('SELECT balance_cents FROM users WHERE id = ?')
      .get('user-buyer') as { balance_cents: number }
    expect(buyer.balance_cents).toBe(10000 - 400)

    const seller = db
      .query('SELECT balance_cents FROM users WHERE id = ?')
      .get('user-seller') as { balance_cents: number }
    expect(seller.balance_cents).toBe(10000 + 400)

    const buyerPos = db
      .query(
        `SELECT shares_held FROM positions
         WHERE market_id = 'market-1' AND user_id = 'user-buyer' AND outcome = 'yes'`,
      )
      .get() as { shares_held: number } | null
    expect(buyerPos?.shares_held).toBe(10)

    const sellerPos = db
      .query(
        `SELECT shares_held FROM positions
         WHERE market_id = 'market-1' AND user_id = 'user-seller' AND outcome = 'yes'`,
      )
      .get() as { shares_held: number } | null
    expect(sellerPos).toBeNull()
  })

  test('sell fill reduces seller position partially', () => {
    const db = createTestDb()
    seedUser(db, 'user-buyer', 10000)
    seedUser(db, 'user-seller', 10000)
    seedMarket(db)

    seedPosition(db, 'user-seller', 'market-1', 'yes', 10)

    seedOrder(db, {
      id: 'ask-1',
      market_id: 'market-1',
      user_id: 'user-seller',
      side: 'sell',
      outcome: 'yes',
      price_cents: 40,
      quantity: 10,
      remaining: 4,
    })

    seedOrder(db, {
      id: 'buy-1',
      market_id: 'market-1',
      user_id: 'user-buyer',
      side: 'buy',
      outcome: 'yes',
      price_cents: 50,
      quantity: 4,
      remaining: 4,
    })

    executeMatch(db, 'buy-1', 'ask-1', {
      taker_order_id: 'buy-1',
      maker_order_id: 'ask-1',
      price_cents: 40,
      quantity: 4,
    })

    const sellerPos = db
      .query(
        `SELECT shares_held FROM positions WHERE user_id = 'user-seller' AND outcome = 'yes'`,
      )
      .get() as { shares_held: number }
    expect(sellerPos.shares_held).toBe(6)
  })
})
