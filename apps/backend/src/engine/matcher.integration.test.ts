import { test, expect, describe } from 'bun:test'
import { Database } from 'bun:sqlite'
import { matchOrder, executeMatches } from './matcher'
import { CREATE_TABLES } from '../db/schema'

function createTestDb(): Database {
  const db = new Database(':memory:')
  db.run('PRAGMA journal_mode=WAL')
  db.run('PRAGMA foreign_keys=ON')
  db.run(CREATE_TABLES)
  return db
}

function seed(db: Database) {
  db.run(`INSERT INTO users (id, wallet_address, balance_cents)
          VALUES (?, ?, ?)`, ['alice', 'a@x', 10_000])
  db.run(`INSERT INTO users (id, wallet_address, balance_cents)
          VALUES (?, ?, ?)`, ['bob', 'b@x', 10_000])
  db.run(`INSERT INTO markets (id, question, status, created_by)
          VALUES (?, ?, ?, ?)`, ['m1', 'q?', 'open', 'alice'])
  db.run(
    `INSERT INTO positions (id, market_id, user_id, outcome, shares_held, avg_cost_cents)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [crypto.randomUUID(), 'm1', 'bob', 'yes', 10, 40],
  )
}

describe('matcher integration', () => {
  test('cross-fill executes when taker order is persisted', () => {
    const db = createTestDb()
    seed(db)
    db.run(`INSERT INTO orders (id, market_id, user_id, side, outcome, price_cents, quantity, remaining, status)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`, ['o1', 'm1', 'bob', 'sell', 'yes', 40, 10, 10, 'open'])
    db.run(`INSERT INTO orders (id, market_id, user_id, side, outcome, price_cents, quantity, remaining, status)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`, ['o2', 'm1', 'alice', 'buy', 'yes', 50, 3, 3, 'open'])

    const taker = {
      id: 'o2',
      market_id: 'm1',
      user_id: 'alice',
      side: 'buy' as const,
      outcome: 'yes' as const,
      price_cents: 50,
      quantity: 3,
      remaining: 3,
    }

    const matches = matchOrder(db, taker)
    expect(matches).toHaveLength(1)

    executeMatches(db, matches)

    const aliceBal = db.prepare('SELECT balance_cents FROM users WHERE id=?').get('alice') as { balance_cents: number }
    const bobBal = db.prepare('SELECT balance_cents FROM users WHERE id=?').get('bob') as { balance_cents: number }
    expect(aliceBal.balance_cents).toBe(10_000 - 120)
    expect(bobBal.balance_cents).toBe(10_000 + 120)

    const alicePos = db.prepare(`SELECT shares_held FROM positions WHERE user_id='alice' AND outcome='yes'`).get() as { shares_held: number } | null
    expect(alicePos?.shares_held).toBe(3)

    const bobPos = db.prepare(`SELECT shares_held FROM positions WHERE user_id='bob' AND outcome='yes'`).get() as { shares_held: number } | null
    expect(bobPos?.shares_held).toBe(7)

    const makerOrder = db.prepare("SELECT status FROM orders WHERE id='o1'").get() as { status: string }
    const takerOrder = db.prepare("SELECT status FROM orders WHERE id='o2'").get() as { status: string }
    expect(makerOrder.status).toBe('partially_filled')
    expect(takerOrder.status).toBe('filled')
  })
})
