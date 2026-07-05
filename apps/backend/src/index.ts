import { getDb } from './db'
import { verifyToken, isDevAuthEnabled } from './auth'
import { runSeed, seedCount } from './seed'
import { handleMarkets } from './routes/markets'
import { handleOrders } from './routes/orders'
import { handlePortfolio } from './routes/portfolio'
import { corsPreflight, withCors } from './cors'

const db = getDb()

if (isDevAuthEnabled()) {
  if (seedCount(db) === 0) {
    const n = runSeed(db)
    console.log(`[dev] Auto-seeded ${n} Kalshi-style markets`)
  }
  console.log('[dev] DEV_AUTH enabled — click "Dev Sign In" in the UI')
}

Bun.serve({
  port: 3001,
  async fetch(req, server) {
    if (req.method === 'OPTIONS') return corsPreflight()

    const url = new URL(req.url)
    const path = url.pathname

    if (server.upgrade(req)) return

    let res: Response

    if (path === '/api/health') {
      res = Response.json({ status: 'ok' })
    } else {
      const authHeader = req.headers.get('authorization')
      const token = authHeader?.startsWith('Bearer ')
        ? authHeader.slice(7)
        : null

      if (path.startsWith('/api/markets')) {
        if (req.method === 'POST') {
          if (!token) res = new Response('Unauthorized', { status: 401 })
          else {
            const user = await verifyToken(token)
            if (!user) res = new Response('Invalid token', { status: 401 })
            else {
              ensureUser(db, user)
              res = await handleMarkets(req, db, user)
            }
          }
        } else {
          res = await handleMarkets(req, db)
        }
      } else if (path.startsWith('/api/orders') || path.startsWith('/api/portfolio')) {
        if (!token) res = new Response('Unauthorized', { status: 401 })
        else {
          const user = await verifyToken(token)
          if (!user) res = new Response('Invalid token', { status: 401 })
          else {
            ensureUser(db, user)
            if (path.startsWith('/api/orders')) {
              res = await handleOrders(req, db, user)
            } else {
              res = await handlePortfolio(req, db, user)
            }
          }
        }
      } else {
        res = new Response('Not Found', { status: 404 })
      }
    }

    return withCors(res)
  },

  websocket: {
    open(ws) {
      ws.subscribe('orders')
      ws.send(JSON.stringify({ type: 'connected' }))
    },
    message(ws, message) {
      try {
        const data = JSON.parse(message as string)
        if (data.type === 'subscribe' && data.market_id) {
          ws.subscribe(`market:${data.market_id}`)
          ws.send(
            JSON.stringify({
              type: 'subscribed',
              market_id: data.market_id,
            }),
          )
        }
      } catch {
        ws.send(JSON.stringify({ type: 'error', message: 'Invalid message' }))
      }
    },
    close(ws) {
      ws.unsubscribe('orders')
    },
  },
})

function ensureUser(
  db: ReturnType<typeof getDb>,
  user: { id: string; wallet_address: string },
) {
  db.run(
    `INSERT INTO users (id, wallet_address)
     VALUES (?, ?)
     ON CONFLICT(id) DO NOTHING`,
    [user.id, user.wallet_address],
  )
}
