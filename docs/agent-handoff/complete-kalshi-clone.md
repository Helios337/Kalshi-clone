# Complete Kalshi Clone: Agent Handoff

This repo is `/Users/adi/ Projects/kalshi-clone`. Note the space in `/Users/adi/ Projects/`; always quote paths in shell commands.

The goal is to complete the existing MVP prediction market app, not rebuild it from scratch. Use the existing Vite React frontend in `apps/frontend` and Bun/SQLite backend in `apps/backend`.

## Ground Rules

- Package manager: use `bun`.
- Backend runtime: Bun-native APIs only. Use `Bun.serve`, `bun:sqlite`, and `bun test`.
- Frontend: `apps/frontend` is Vite + React 19 + Tailwind CSS v4 + shadcn-style components.
- Lint: `apps/frontend` uses `oxlint`, not ESLint.
- Do not revert unrelated work. The repo currently has untracked `apps/backend/` and `apps/frontend/`, deleted `apps/docs/*`, and a modified `bun.lock`.
- Keep scope focused on a reliable MVP exchange: build passes, tests pass, trading accounting is correct, basic market lifecycle works, and UI is usable.

## Current Known Failures

From repo root:

```sh
cd "/Users/adi/ Projects/kalshi-clone"
bun run build --filter=backend
```

Currently fails due to:

- Diagnostic `.run.ts` files included in TypeScript compilation.
- Bun SQLite named binding typing errors.
- `req.json()` returning `unknown`.
- Supabase user metadata access via unsupported `identity_data`.

```sh
cd "/Users/adi/ Projects/kalshi-clone/apps/backend"
bun test
```

Currently fails because the matcher integration test tries to execute a taker order that is not persisted in SQLite.

```sh
cd "/Users/adi/ Projects/kalshi-clone"
bun run build --filter=frontend
```

Currently fails due to unused `ApiError` import in `apps/frontend/src/pages/MarketDetail.tsx`.

```sh
cd "/Users/adi/ Projects/kalshi-clone/apps/frontend"
bun run lint
```

Currently fails because `MarketDetail` calls `useState` conditionally after early returns.

## Work Plan

### 1. Clean Build Inputs

Remove, move, or exclude backend diagnostic files that should not be part of production TypeScript:

- `apps/backend/bind-check.run.ts`
- `apps/backend/binding.run.ts`
- `apps/backend/bindings-bugfix.run.ts`
- `apps/backend/test-real.run.ts`
- `apps/backend/test-real-2.run.ts`
- `apps/backend/src/engine/matcher.diag.run.ts`

Preferred fix: update `apps/backend/tsconfig.json` with `exclude` patterns for `*.run.ts` and local SQLite files, then delete only files that are clearly disposable if appropriate.

### 2. Fix Backend TypeScript

Files to inspect and update:

- `apps/backend/src/auth/index.ts`
- `apps/backend/src/routes/markets.ts`
- `apps/backend/src/routes/orders.ts`
- `apps/backend/src/routes/portfolio.ts`
- `apps/backend/src/engine/matcher.ts`
- `apps/backend/src/index.ts`

Fixes needed:

- Replace unsupported `data.user.identity_data` with supported Supabase fields:

```ts
const walletAddress =
  data.user.user_metadata?.sub ??
  data.user.user_metadata?.wallet_address ??
  data.user.email ??
  data.user.id
```

- Handle `req.json()` as `unknown`, then narrow/cast:

```ts
const parsed = await req.json()
const body = parsed as Record<string, unknown>
```

- Address Bun SQLite binding TypeScript errors. Safest approach is to use positional `?` bindings for `db.run`, `.get`, and `.all` when TypeScript rejects named binding objects.

Example:

```ts
db.run(
  `INSERT INTO users (id, wallet_address)
   VALUES (?, ?)
   ON CONFLICT(id) DO NOTHING`,
  [user.id, user.wallet_address],
)
```

After this step:

```sh
cd "/Users/adi/ Projects/kalshi-clone"
bun run build --filter=backend
```

Expected: backend build passes.

### 3. Fix Matcher and Trading Accounting

Main file:

- `apps/backend/src/engine/matcher.ts`

Tests:

- `apps/backend/src/engine/matcher.test.ts`
- `apps/backend/src/engine/matcher.integration.test.ts`

Current critical bug: sell fills add shares to the seller. Correct behavior:

- Buyer balance decreases by `price_cents * quantity`.
- Buyer receives/increases position shares.
- Seller balance increases by `price_cents * quantity`.
- Seller position shares decrease by sold quantity.
- Seller position is removed or set to zero when fully sold.
- Market `volume_cents` increases by trade value.
- Maker/taker order status and remaining quantities update correctly.

Add or update tests first:

- Buy fill creates/increases buyer position.
- Sell fill reduces seller position.
- Full sell removes or zeroes seller position.
- Partial sell leaves remaining seller shares.
- Self-matching is skipped.
- Cross-fill works when taker order is persisted before execution.

Important implementation detail:

- `executeMatches(db, matches)` should only execute matches where both maker and taker orders exist in `orders`.
- If `matchOrder` returns embedded `taker`/`maker`, still make sure database state is authoritative before updating balances/positions.

Run:

```sh
cd "/Users/adi/ Projects/kalshi-clone/apps/backend"
bun test
```

Expected: all backend tests pass.

### 4. Fix Order Placement

Main file:

- `apps/backend/src/routes/orders.ts`

Required MVP behavior:

- Validate market exists and status is `open`.
- Validate `side` is `buy` or `sell`.
- Validate `outcome` is `yes` or `no`.
- Validate `price_cents` is 1 through 99.
- Validate `quantity` is positive integer.
- For buy orders, ensure user can afford the open order commitment.
- For sell orders, ensure user has enough available shares after subtracting open sell orders.
- Insert taker order before matching.
- Execute matches.
- Return updated order and match summary.

Recommended MVP available-balance logic without schema changes:

- Available cash = `users.balance_cents - SUM(open buy order remaining * price_cents)`.
- Available shares = `positions.shares_held - SUM(open sell order remaining for same market/outcome)`.

This avoids adding `reserved_cents` or a ledger table in this pass.

### 5. Complete Market Lifecycle

Main file:

- `apps/backend/src/routes/markets.ts`

Add or complete:

- `POST /api/markets/:id/close`
- `POST /api/markets/:id/resolve`

MVP authorization:

- Market creator can close.
- Market creator can resolve after close.
- If a stricter admin model is not present, do not invent a full admin system.

Lifecycle behavior:

- `open` markets accept orders.
- `closed` markets do not accept new orders.
- `resolved` markets do not accept new orders.
- Closing a market should cancel open orders for that market.
- Resolving requires `status = closed`.
- Resolving pays winning positions at `100 cents * shares_held`.
- Losing positions pay zero.
- After resolving, either delete all positions for that market or leave them visible as settled history. If leaving them, portfolio valuation must handle resolved status correctly.

Frontend currently shows resolve controls while a market is open, but backend rejects resolving open markets. Add a close action first, then show resolve actions only when closed.

### 6. Improve Portfolio Response

Main file:

- `apps/backend/src/routes/portfolio.ts`

Return enough data for the frontend:

- `balance_cents`
- `positions`
- `open_orders`
- `total_value_cents`

Use a simple MVP valuation:

- Unresolved positions: `shares_held * 50`
- Resolved winning positions: `shares_held * 100`
- Resolved losing positions: `0`
- Total value = cash balance + estimated position value

### 7. Fix Frontend Build and Lint

Main file:

- `apps/frontend/src/pages/MarketDetail.tsx`

Known fixes:

- Move this hook above all early returns:

```ts
const [orderbookOutcome, setOrderbookOutcome] = useState<'yes' | 'no'>('yes')
```

- Remove unused `ApiError` import.
- Refactor duplicate order book markup into a small component if practical.

Run:

```sh
cd "/Users/adi/ Projects/kalshi-clone"
bun run build --filter=frontend
cd "/Users/adi/ Projects/kalshi-clone/apps/frontend"
bun run lint
```

Expected: frontend build passes; lint has no errors. Existing `react/only-export-components` warnings in UI primitives can be left unless easy to fix without churn.

### 8. Polish Existing UI

Do not make a marketing landing page. The first screen should remain the actual market app.

Improve:

- `apps/frontend/src/components/Layout.tsx`
  - Better app header.
  - Mobile navigation.
  - Clear signed-in/signed-out state.

- `apps/frontend/src/pages/MarketList.tsx`
  - Loading state.
  - Error state.
  - Market cards with status, volume, close time, and creator.
  - Search should stay.

- `apps/frontend/src/pages/MarketDetail.tsx`
  - Market header.
  - Order book tabs.
  - Trade ticket.
  - User feedback after order placement.
  - Close/resolve controls based on lifecycle status.
  - Optional: show open orders for this market.

- `apps/frontend/src/pages/Portfolio.tsx`
  - Balance.
  - Total value.
  - Positions table.
  - Open orders table with cancel button if backend supports it.

Remove stale Vite/template residue if unused:

- `apps/frontend/src/App.css`
- `apps/frontend/src/assets/react.svg`
- `apps/frontend/src/assets/vite.svg`

### 9. Decide on WebSocket

There is a frontend hook:

- `apps/frontend/src/hooks/useWebSocket.ts`

Backend declares WebSocket support in:

- `apps/backend/src/index.ts`

But the app does not publish meaningful updates. For MVP, choose one:

1. Simpler: remove unused WebSocket hook and rely on React Query polling.
2. Better: publish events after order create/cancel/market close/resolve and invalidate queries on frontend.

Recommended for this pass: keep polling, remove dead WebSocket code only if unused and safe.

### 10. End-to-End Verification

Run all required checks:

```sh
cd "/Users/adi/ Projects/kalshi-clone"
bun run build --filter=backend
bun run build --filter=frontend
```

```sh
cd "/Users/adi/ Projects/kalshi-clone/apps/backend"
bun test
```

```sh
cd "/Users/adi/ Projects/kalshi-clone/apps/frontend"
bun run lint
```

Manual app run:

```sh
cd "/Users/adi/ Projects/kalshi-clone/apps/backend"
bun run dev
```

In another terminal:

```sh
cd "/Users/adi/ Projects/kalshi-clone/apps/frontend"
bun run dev
```

Manual smoke path:

1. App loads.
2. User can sign in if Supabase env vars are configured.
3. Signed-in user can create a market.
4. Market appears in list.
5. Market detail loads.
6. User can place a buy order.
7. Matching updates order book, balances, positions, and market volume.
8. User can cancel open order.
9. Creator can close market.
10. Creator can resolve closed market.
11. Winning positions settle at 100 cents per share.
12. Portfolio reflects final balance/value.

## Environment Variables

Frontend requires:

```sh
VITE_SUPABASE_URL=
VITE_SUPABASE_PUBLISHABLE_KEY=
VITE_API_URL=http://localhost:3001
```

Backend requires:

```sh
SUPABASE_URL=
SUPABASE_SERVICE_KEY=
```

If these are missing, auth-backed flows will not run. Build/test work should still be made as independent as possible.

## Suggested Commit Sequence

Use conventional commit prefixes:

```sh
fix: clean backend build inputs
fix: correct matcher accounting
feat: complete market lifecycle endpoints
fix: repair frontend build and lint
feat: polish exchange UI flows
docs: add kalshi clone completion guide
```

## Definition of Done

The work is complete when:

- `bun run build --filter=backend` passes.
- `bun run build --filter=frontend` passes.
- `cd apps/backend && bun test` passes.
- `cd apps/frontend && bun run lint` has no errors.
- Trading accounting is correct for buy and sell fills.
- Market close and resolve work through backend and frontend.
- Portfolio displays accurate balance, positions, open orders, and estimated value.
- The UI is a usable exchange app, not a starter template.

