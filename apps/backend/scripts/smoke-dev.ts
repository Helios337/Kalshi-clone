#!/usr/bin/env bun
/** Dev smoke test — run: bun scripts/smoke-dev.ts */
const API = process.env.API_URL || 'http://localhost:3001'
const TOKEN = 'dev:dev-trader'

async function req(method: string, path: string, body?: unknown) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  })
  const text = await res.text()
  return { status: res.status, body: text }
}

let passed = 0
let failed = 0

function ok(name: string, cond: boolean, detail?: string) {
  if (cond) {
    console.log(`  ✓ ${name}`)
    passed++
  } else {
    console.log(`  ✗ ${name}${detail ? `: ${detail}` : ''}`)
    failed++
  }
}

console.log('Kalshi clone dev smoke test\n')

const health = await fetch(`${API}/api/health`)
ok('health check', health.ok)

const markets = await fetch(`${API}/api/markets?status=open`)
const marketsJson = await markets.json()
ok('list markets', markets.ok && marketsJson.markets?.length >= 8, `got ${marketsJson.markets?.length ?? 0}`)

const btcId = marketsJson.markets?.[0]?.id
if (btcId) {
  const book = await fetch(`${API}/api/markets/${btcId}/orderbook?outcome=yes`)
  const bookJson = await book.json()
  ok('order book has bids', book.ok && bookJson.bids?.length > 0)
  ok('order book has asks', book.ok && bookJson.asks?.length > 0)
}

const create = await req('POST', '/api/markets', {
  question: 'Will Apple release a foldable iPhone in 2026?',
  description: 'Smoke test market created via API.',
  resolution_criteria: 'Apple official product announcement.',
  close_time: new Date(Date.now() + 180 * 86400000).toISOString(),
})
ok('create market', create.status === 201, create.body.slice(0, 120))

let createdId = ''
try {
  createdId = JSON.parse(create.body).id
} catch { /* ignore */ }

const order = await req('POST', '/api/orders', {
  market_id: btcId || 'seed-market-btc-100k',
  side: 'buy',
  outcome: 'yes',
  price_cents: 63,
  quantity: 5,
})
ok('place order', order.status === 201, order.body.slice(0, 120))

const portfolio = await req('GET', '/api/portfolio')
const portJson = JSON.parse(portfolio.body)
ok('portfolio', portfolio.status === 200 && portJson.balance_cents > 0, `balance=${portJson.balance_cents}`)

console.log(`\n${passed} passed, ${failed} failed`)
if (createdId) console.log(`Created market id: ${createdId}`)
process.exit(failed > 0 ? 1 : 0)
