# Kalshi Clone

A prediction market platform inspired by [Kalshi](https://kalshi.com/). Users can create markets on any binary question, trade "Yes" and "No" shares, and manage their portfolio.

Built with a Turborepo monorepo using Bun.

## Structure

```
kalshi-clone/
├── apps/
│   ├── backend/     Bun HTTP API server (port 3001)
│   └── frontend/    Vite + React + TypeScript UI
├── package.json     Root workspace config
├── turbo.json       Turbo task definitions
└── ...
```

## Apps

### Backend (`apps/backend`)

Bun API server with SQLite, WebSocket order matching, and Supabase auth.

- **Framework**: [Bun](https://bun.sh) HTTP server + WebSocket
- **Database**: SQLite via `bun:sqlite`
- **Auth**: Supabase (JWT) + dev auth mode
- **Matching Engine**: Order book with price-time priority
- **Port**: 3001

```
apps/backend/
├── src/
│   ├── auth/           Authentication (Supabase + dev mode)
│   ├── db/             Database schema and connection
│   ├── engine/         Order matching engine
│   ├── routes/         API route handlers (markets, orders, portfolio)
│   ├── cors.ts         CORS middleware
│   ├── index.ts        Server entry point
│   └── seed.ts         Market seeder for development
├── scripts/            Utility scripts
└── package.json
```

### Frontend (`apps/frontend`)

React SPA with Tailwind CSS v4, Radix UI components, and React Query.

- **Framework**: React 19 + TypeScript
- **Build**: Vite 8
- **Styling**: Tailwind CSS v4 + `tw-animate-css`
- **UI**: Radix UI primitives + shadcn-style components
- **Data**: React Query (TanStack Query)
- **Routing**: React Router v7

```
apps/frontend/
├── src/
│   ├── components/      UI components (Layout, ui/*)
│   ├── lib/             API client, auth context, utilities
│   ├── pages/           Route pages (MarketList, MarketDetail, Portfolio, CreateMarket)
│   ├── App.tsx          Router setup
│   └── main.tsx         Entry point
├── public/              Static assets
└── package.json
```

## Getting Started

### Prerequisites

- [Bun](https://bun.sh) >= 1.3.14

### Setup

```bash
git clone https://github.com/Helios337/Kalshi-clone.git
cd Kalshi-clone
bun install
```

### Environment

Copy `.env.example` to `.env` and configure:

```bash
cp .env.example .env
```

For local development with mock auth, set:

```
DEV_AUTH=true
VITE_DEV_AUTH=true
```

### Development

Start both apps:

```bash
bun run dev
```

Or start individually:

```bash
bun run dev --filter=backend   # API server on :3001
bun run dev --filter=frontend  # UI on Vite dev server
```

### Commands

| Command        | Description                     |
|----------------|---------------------------------|
| `bun run dev`  | Start all apps in dev mode      |
| `bun run build`| Build all apps                  |
| `bun run lint` | Lint all apps                   |
| `bun run check-types` | TypeScript checks        |

## API

The backend exposes a REST API + WebSocket at `http://localhost:3001`.

### Endpoints

| Method | Path                  | Auth | Description               |
|--------|-----------------------|------|---------------------------|
| GET    | `/api/health`         | No   | Health check              |
| GET    | `/api/markets`        | No   | List markets              |
| POST   | `/api/markets`        | Yes  | Create a market           |
| GET    | `/api/markets/:id`    | No   | Get market details        |
| GET    | `/api/orders`         | Yes  | List user orders          |
| POST   | `/api/orders`         | Yes  | Place an order            |
| DELETE | `/api/orders/:id`     | Yes  | Cancel an order           |
| GET    | `/api/portfolio`      | Yes  | Get user portfolio        |

### WebSocket

Connect to `ws://localhost:3001` for real-time order updates.

## Tech Stack

- **Runtime**: Bun
- **Monorepo**: Turborepo
- **Backend**: Bun HTTP + SQLite + WebSocket
- **Frontend**: React 19, Vite 8, Tailwind CSS v4, Radix UI, React Query
- **Auth**: Supabase (production) / Dev auth (local)
