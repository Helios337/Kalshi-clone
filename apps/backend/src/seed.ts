/**
 * Temporary dev seed — run with: bun run seed
 * Also auto-runs on backend startup when DEV_AUTH=true and DB is empty.
 */
import type { Database } from 'bun:sqlite'
import { getDb, closeDb } from './db'

export const DEV_USER_ID = 'dev-trader'
const DEV_TOKEN = `dev:${DEV_USER_ID}`

function clearSeedData(db: Database) {
  db.run('BEGIN TRANSACTION')
  try {
    db.run(`DELETE FROM trades WHERE id LIKE 'seed-%'`)
    db.run(`DELETE FROM orders WHERE id LIKE 'seed-%'`)
    db.run(`DELETE FROM positions WHERE id LIKE 'seed-%'`)
    db.run(`DELETE FROM markets WHERE id LIKE 'seed-%'`)
    db.run(`DELETE FROM users WHERE id LIKE 'seed-%' OR id = ?`, [DEV_USER_ID])
    db.run('COMMIT')
  } catch (e) {
    db.run('ROLLBACK')
    throw e
  }
}

function seedUsers(db: Database) {
  const users = [
    { id: 'seed-admin', wallet: 'KalshiAdmin1111111111111111111111111111', name: 'Kalshi Markets', balance: 5_000_000 },
    { id: 'seed-alice', wallet: 'AliceTrader1111111111111111111111111111', name: 'Alice', balance: 2_500_000 },
    { id: 'seed-bob', wallet: 'BobTrader1111111111111111111111111111111', name: 'Bob', balance: 2_500_000 },
    { id: 'seed-carol', wallet: 'CarolTrader111111111111111111111111111', name: 'Carol', balance: 2_500_000 },
    { id: DEV_USER_ID, wallet: 'DevTrader11111111111111111111111111111', name: 'You (Dev)', balance: 1_000_000 },
  ]

  for (const u of users) {
    db.run(
      `INSERT INTO users (id, wallet_address, display_name, balance_cents)
       VALUES (?, ?, ?, ?)`,
      [u.id, u.wallet, u.name, u.balance],
    )
  }
}

type MarketSeed = {
  id: string
  question: string
  description: string
  criteria: string
  closeDays: number
  volume: number
}

/** Real Kalshi-style prediction markets */
function seedMarkets(db: Database) {
  const markets: MarketSeed[] = [
    {
      id: 'seed-market-btc-100k',
      question: 'Will Bitcoin be above $100,000 on Dec 31, 2026?',
      description: 'Kalshi-style crypto market. Resolves on year-end BTC price.',
      criteria: 'CF Benchmarks Bitcoin Real-Time Index (BRTI) at 4:00 PM ET on Dec 31, 2026.',
      closeDays: 180,
      volume: 2_847_300,
    },
    {
      id: 'seed-market-shutdown',
      question: 'Will there be a US government shutdown before Oct 1, 2026?',
      description: 'Partial or full federal government shutdown due to lapse in appropriations.',
      criteria: 'OMB announces federal agencies are closed due to lack of funding.',
      closeDays: 90,
      volume: 1_562_100,
    },
    {
      id: 'seed-market-fed-june',
      question: 'Will the Fed cut rates at the June 2026 FOMC meeting?',
      description: 'Federal funds rate target range lowered at June 2026 meeting.',
      criteria: 'FOMC statement after June 2026 meeting vs prior target range.',
      closeDays: 60,
      volume: 3_104_800,
    },
    {
      id: 'seed-market-gpt5',
      question: 'Will OpenAI release GPT-5 before July 1, 2026?',
      description: 'Public release of a model officially named GPT-5.',
      criteria: 'OpenAI blog, API, or ChatGPT product naming GPT-5.',
      closeDays: 150,
      volume: 987_400,
    },
    {
      id: 'seed-market-sp500',
      question: 'Will the S&P 500 close above 6,000 on Dec 31, 2026?',
      description: 'Year-end S&P 500 index level.',
      criteria: 'Official S&P 500 closing price on last trading day of 2026.',
      closeDays: 365,
      volume: 4_221_600,
    },
    {
      id: 'seed-market-tesla-robotaxi',
      question: 'Will Tesla launch a paid Robotaxi service in 2026?',
      description: 'Public can pay for autonomous Tesla rides in at least one US city.',
      criteria: 'Tesla press release or verified public launch with paid fares.',
      closeDays: 200,
      volume: 756_200,
    },
    {
      id: 'seed-market-nba-finals',
      question: 'Will the Denver Nuggets win the 2026 NBA Finals?',
      description: '2025-26 NBA season championship.',
      criteria: 'NBA official announcement of 2026 Finals winner.',
      closeDays: 300,
      volume: 623_900,
    },
    {
      id: 'seed-market-cpi',
      question: 'Will CPI inflation be below 2.5% YoY in June 2026?',
      description: 'US Consumer Price Index year-over-year change.',
      criteria: 'BLS CPI-U All Items YoY percent change for June 2026 release.',
      closeDays: 120,
      volume: 891_500,
    },
  ]

  for (const m of markets) {
    db.run(
      `INSERT INTO markets (id, question, description, resolution_criteria, close_time, status, volume_cents, created_by)
       VALUES (?, ?, ?, ?, datetime('now', '+' || ? || ' days'), 'open', ?, 'seed-admin')`,
      [m.id, m.question, m.description, m.criteria, m.closeDays, m.volume],
    )
  }
}

type OrderSeed = {
  id: string
  market_id: string
  user_id: string
  side: 'buy' | 'sell'
  outcome: 'yes' | 'no'
  price: number
  qty: number
  remaining: number
  status: 'open' | 'filled' | 'partially_filled'
}

function seedOrders(db: Database) {
  const orders: OrderSeed[] = [
    // BTC $100k — implied ~67¢ yes
    { id: 'seed-o-btc-b1', market_id: 'seed-market-btc-100k', user_id: 'seed-alice', side: 'buy', outcome: 'yes', price: 66, qty: 500, remaining: 500, status: 'open' },
    { id: 'seed-o-btc-b2', market_id: 'seed-market-btc-100k', user_id: 'seed-bob', side: 'buy', outcome: 'yes', price: 64, qty: 300, remaining: 300, status: 'open' },
    { id: 'seed-o-btc-b3', market_id: 'seed-market-btc-100k', user_id: 'seed-carol', side: 'buy', outcome: 'yes', price: 62, qty: 200, remaining: 200, status: 'open' },
    { id: 'seed-o-btc-s1', market_id: 'seed-market-btc-100k', user_id: 'seed-bob', side: 'sell', outcome: 'yes', price: 68, qty: 250, remaining: 250, status: 'open' },
    { id: 'seed-o-btc-s2', market_id: 'seed-market-btc-100k', user_id: 'seed-carol', side: 'sell', outcome: 'yes', price: 70, qty: 400, remaining: 400, status: 'open' },

    // Government shutdown — ~38¢ yes
    { id: 'seed-o-shut-b1', market_id: 'seed-market-shutdown', user_id: 'seed-alice', side: 'buy', outcome: 'yes', price: 37, qty: 150, remaining: 150, status: 'open' },
    { id: 'seed-o-shut-b2', market_id: 'seed-market-shutdown', user_id: 'seed-bob', side: 'buy', outcome: 'yes', price: 35, qty: 200, remaining: 200, status: 'open' },
    { id: 'seed-o-shut-s1', market_id: 'seed-market-shutdown', user_id: 'seed-carol', side: 'sell', outcome: 'yes', price: 39, qty: 180, remaining: 180, status: 'open' },
    { id: 'seed-o-shut-s2', market_id: 'seed-market-shutdown', user_id: 'seed-alice', side: 'sell', outcome: 'yes', price: 41, qty: 120, remaining: 120, status: 'open' },

    // Fed June cut — ~55¢ yes
    { id: 'seed-o-fed-b1', market_id: 'seed-market-fed-june', user_id: 'seed-bob', side: 'buy', outcome: 'yes', price: 54, qty: 400, remaining: 400, status: 'open' },
    { id: 'seed-o-fed-b2', market_id: 'seed-market-fed-june', user_id: 'seed-carol', side: 'buy', outcome: 'yes', price: 52, qty: 300, remaining: 300, status: 'open' },
    { id: 'seed-o-fed-s1', market_id: 'seed-market-fed-june', user_id: 'seed-alice', side: 'sell', outcome: 'yes', price: 56, qty: 350, remaining: 350, status: 'open' },

    // GPT-5 — ~28¢ yes
    { id: 'seed-o-gpt-b1', market_id: 'seed-market-gpt5', user_id: 'seed-carol', side: 'buy', outcome: 'yes', price: 27, qty: 250, remaining: 250, status: 'open' },
    { id: 'seed-o-gpt-s1', market_id: 'seed-market-gpt5', user_id: 'seed-alice', side: 'sell', outcome: 'yes', price: 29, qty: 200, remaining: 200, status: 'open' },
    { id: 'seed-o-gpt-s2', market_id: 'seed-market-gpt5', user_id: 'seed-bob', side: 'sell', outcome: 'yes', price: 31, qty: 150, remaining: 150, status: 'open' },

    // S&P 6000 — ~52¢ yes
    { id: 'seed-o-sp-b1', market_id: 'seed-market-sp500', user_id: 'seed-alice', side: 'buy', outcome: 'yes', price: 51, qty: 600, remaining: 600, status: 'open' },
    { id: 'seed-o-sp-s1', market_id: 'seed-market-sp500', user_id: 'seed-bob', side: 'sell', outcome: 'yes', price: 53, qty: 500, remaining: 500, status: 'open' },

    // Tesla Robotaxi — ~44¢ yes
    { id: 'seed-o-tesla-b1', market_id: 'seed-market-tesla-robotaxi', user_id: 'seed-bob', side: 'buy', outcome: 'yes', price: 43, qty: 100, remaining: 100, status: 'open' },
    { id: 'seed-o-tesla-s1', market_id: 'seed-market-tesla-robotaxi', user_id: 'seed-carol', side: 'sell', outcome: 'yes', price: 45, qty: 80, remaining: 80, status: 'open' },

    // Nuggets — ~18¢ yes
    { id: 'seed-o-nba-b1', market_id: 'seed-market-nba-finals', user_id: 'seed-alice', side: 'buy', outcome: 'yes', price: 17, qty: 300, remaining: 300, status: 'open' },
    { id: 'seed-o-nba-s1', market_id: 'seed-market-nba-finals', user_id: 'seed-bob', side: 'sell', outcome: 'yes', price: 19, qty: 250, remaining: 250, status: 'open' },

    // CPI — ~61¢ yes
    { id: 'seed-o-cpi-b1', market_id: 'seed-market-cpi', user_id: 'seed-carol', side: 'buy', outcome: 'yes', price: 60, qty: 180, remaining: 180, status: 'open' },
    { id: 'seed-o-cpi-s1', market_id: 'seed-market-cpi', user_id: 'seed-alice', side: 'sell', outcome: 'yes', price: 62, qty: 150, remaining: 150, status: 'open' },

    // Dev trader open orders
    { id: 'seed-o-dev-b1', market_id: 'seed-market-btc-100k', user_id: DEV_USER_ID, side: 'buy', outcome: 'yes', price: 65, qty: 50, remaining: 50, status: 'open' },
  ]

  for (const o of orders) {
    db.run(
      `INSERT INTO orders (id, market_id, user_id, side, outcome, price_cents, quantity, remaining, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [o.id, o.market_id, o.user_id, o.side, o.outcome, o.price, o.qty, o.remaining, o.status],
    )
  }
}

function seedPositions(db: Database) {
  const positions = [
    { id: 'seed-p-bob-btc', market_id: 'seed-market-btc-100k', user_id: 'seed-bob', outcome: 'yes', shares: 800, avg: 61 },
    { id: 'seed-p-carol-btc', market_id: 'seed-market-btc-100k', user_id: 'seed-carol', outcome: 'yes', shares: 600, avg: 63 },
    { id: 'seed-p-alice-fed', market_id: 'seed-market-fed-june', user_id: 'seed-alice', outcome: 'yes', shares: 500, avg: 50 },
    { id: 'seed-p-carol-shut', market_id: 'seed-market-shutdown', user_id: 'seed-carol', outcome: 'yes', shares: 400, avg: 36 },
    { id: 'seed-p-alice-gpt', market_id: 'seed-market-gpt5', user_id: 'seed-alice', outcome: 'yes', shares: 350, avg: 26 },
    { id: 'seed-p-bob-sp', market_id: 'seed-market-sp500', user_id: 'seed-bob', outcome: 'yes', shares: 700, avg: 49 },
    { id: 'seed-p-dev-btc', market_id: 'seed-market-btc-100k', user_id: DEV_USER_ID, outcome: 'yes', shares: 25, avg: 64 },
  ]

  for (const p of positions) {
    db.run(
      `INSERT INTO positions (id, market_id, user_id, outcome, shares_held, avg_cost_cents)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [p.id, p.market_id, p.user_id, p.outcome, p.shares, p.avg],
    )
  }
}

function seedTrades(db: Database) {
  const trades = [
    { id: 'seed-t-1', market_id: 'seed-market-btc-100k', buy_order_id: 'seed-o-btc-b1', sell_order_id: 'seed-o-btc-s1', buyer_id: 'seed-alice', seller_id: 'seed-bob', outcome: 'yes', price: 67, qty: 50 },
    { id: 'seed-t-2', market_id: 'seed-market-fed-june', buy_order_id: 'seed-o-fed-b1', sell_order_id: 'seed-o-fed-s1', buyer_id: 'seed-bob', seller_id: 'seed-alice', outcome: 'yes', price: 55, qty: 100 },
    { id: 'seed-t-3', market_id: 'seed-market-shutdown', buy_order_id: 'seed-o-shut-b1', sell_order_id: 'seed-o-shut-s1', buyer_id: 'seed-alice', seller_id: 'seed-carol', outcome: 'yes', price: 38, qty: 75 },
    { id: 'seed-t-4', market_id: 'seed-market-sp500', buy_order_id: 'seed-o-sp-b1', sell_order_id: 'seed-o-sp-s1', buyer_id: 'seed-alice', seller_id: 'seed-bob', outcome: 'yes', price: 52, qty: 200 },
  ]

  for (const t of trades) {
    db.run(
      `INSERT INTO trades (id, market_id, buy_order_id, sell_order_id, buyer_id, seller_id, outcome, price_cents, quantity)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [t.id, t.market_id, t.buy_order_id, t.sell_order_id, t.buyer_id, t.seller_id, t.outcome, t.price, t.qty],
    )
  }
}

export function runSeed(db: Database): number {
  clearSeedData(db)
  seedUsers(db)
  seedMarkets(db)
  seedOrders(db)
  seedPositions(db)
  seedTrades(db)
  const count = db.query(`SELECT COUNT(*) as n FROM markets WHERE id LIKE 'seed-%'`).get() as { n: number }
  return count.n
}

export function seedCount(db: Database): number {
  const row = db.query(`SELECT COUNT(*) as n FROM markets WHERE id LIKE 'seed-%'`).get() as { n: number }
  return row.n
}

if (import.meta.main) {
  const db = getDb()
  const n = runSeed(db)
  console.log(`✓ Seeded ${n} Kalshi-style markets with order books`)
  console.log(`✓ Dev user: ${DEV_USER_ID} — token: ${DEV_TOKEN}`)
  closeDb()
}
