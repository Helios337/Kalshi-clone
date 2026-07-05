import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { api } from '@/lib/api'
import { formatCents } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { useState } from 'react'

export function MarketList() {
  const [search, setSearch] = useState('')
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['markets', 'open'],
    queryFn: () => api.markets.list('open'),
    refetchInterval: 10000,
  })

  const markets = data?.markets || []
  const filtered = search
    ? markets.filter((m: { question: string }) =>
        m.question.toLowerCase().includes(search.toLowerCase()),
      )
    : markets

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Markets</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Trade yes/no contracts on open prediction markets.
          </p>
        </div>
        <Link to="/create">
          <Button className="w-full sm:w-auto">Create Market</Button>
        </Link>
      </div>

      <Input
        placeholder="Search markets..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="max-w-sm"
      />

      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <Card key={i} className="animate-pulse">
              <CardContent className="h-32" />
            </Card>
          ))}
        </div>
      ) : isError ? (
        <Card>
          <CardContent className="space-y-3 py-12 text-center">
            <p className="text-muted-foreground">Failed to load markets.</p>
            <Button variant="outline" onClick={() => refetch()}>
              Retry
            </Button>
          </CardContent>
        </Card>
      ) : filtered.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">
            {search ? 'No markets match your search.' : 'No open markets yet.'}
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((market: {
            id: string
            question: string
            status: string
            volume_cents: number
            creator_wallet?: string
            close_time?: string | null
          }) => (
            <Link key={market.id} to={`/market/${market.id}`}>
              <Card className="h-full transition-colors hover:border-primary">
                <CardHeader>
                  <div className="flex items-start justify-between gap-2">
                    <CardTitle className="text-base leading-snug">
                      {market.question}
                    </CardTitle>
                    <Badge variant="secondary" className="shrink-0 capitalize">
                      {market.status}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="space-y-1 text-sm text-muted-foreground">
                    <div className="flex items-center justify-between">
                      <span>Volume: {formatCents(market.volume_cents)}</span>
                      <span>{market.creator_wallet?.slice(0, 6)}...</span>
                    </div>
                    {market.close_time && (
                      <p>Closes: {new Date(market.close_time).toLocaleDateString()}</p>
                    )}
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
