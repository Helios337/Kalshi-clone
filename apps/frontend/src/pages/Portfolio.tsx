import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { formatCents } from '@/lib/utils'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Link } from 'react-router-dom'

export function Portfolio() {
  const { isSignedIn } = useAuth()
  const queryClient = useQueryClient()

  const { data, isLoading, isError } = useQuery({
    queryKey: ['portfolio'],
    queryFn: () => api.portfolio.get(),
    enabled: isSignedIn,
    refetchInterval: 10000,
  })

  const cancelOrder = useMutation({
    mutationFn: (orderId: string) => api.orders.cancel(orderId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['portfolio'] })
    },
  })

  if (!isSignedIn) {
    return (
      <Card>
        <CardContent className="py-12 text-center text-muted-foreground">
          Connect your wallet to view your portfolio.
        </CardContent>
      </Card>
    )
  }

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-1/3 animate-pulse rounded bg-muted" />
        <div className="h-48 animate-pulse rounded bg-muted" />
      </div>
    )
  }

  if (isError) {
    return (
      <Card>
        <CardContent className="py-12 text-center text-destructive">
          Failed to load portfolio. Please try again.
        </CardContent>
      </Card>
    )
  }

  const positions = data?.positions || []
  const openOrders = data?.open_orders || []

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold tracking-tight">Portfolio</h1>

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Balance
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {formatCents(data?.balance_cents || 0)}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Positions
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{positions.length}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Total Value
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {formatCents(data?.total_value_cents || 0)}
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Positions</CardTitle>
        </CardHeader>
        <CardContent>
          {positions.length === 0 ? (
            <p className="py-8 text-center text-muted-foreground">
              No open positions.{' '}
              <Link to="/" className="text-primary hover:underline">
                Start trading
              </Link>
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Market</TableHead>
                  <TableHead>Outcome</TableHead>
                  <TableHead>Shares</TableHead>
                  <TableHead>Avg Cost</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {positions.map((pos: {
                  id: string
                  market_id: string
                  outcome: string
                  shares_held: number
                  avg_cost_cents: number
                  question: string
                  status: string
                }) => (
                  <TableRow key={pos.id}>
                    <TableCell>
                      <Link
                        to={`/market/${pos.market_id}`}
                        className="text-primary hover:underline"
                      >
                        {pos.question.length > 40
                          ? pos.question.slice(0, 40) + '...'
                          : pos.question}
                      </Link>
                    </TableCell>
                    <TableCell>
                      <Badge variant={pos.outcome === 'yes' ? 'default' : 'secondary'}>
                        {pos.outcome.toUpperCase()}
                      </Badge>
                    </TableCell>
                    <TableCell>{pos.shares_held}</TableCell>
                    <TableCell>{formatCents(pos.avg_cost_cents)}</TableCell>
                    <TableCell>
                      <Badge variant="outline">{pos.status}</Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Open Orders</CardTitle>
        </CardHeader>
        <CardContent>
          {openOrders.length === 0 ? (
            <p className="py-8 text-center text-muted-foreground">No open orders.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Market</TableHead>
                  <TableHead>Side</TableHead>
                  <TableHead>Outcome</TableHead>
                  <TableHead>Price</TableHead>
                  <TableHead>Remaining</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {openOrders.map((order: {
                  id: string
                  market_id: string
                  side: string
                  outcome: string
                  price_cents: number
                  remaining: number
                  question: string
                }) => (
                  <TableRow key={order.id}>
                    <TableCell>
                      <Link
                        to={`/market/${order.market_id}`}
                        className="text-primary hover:underline"
                      >
                        {order.question.length > 30
                          ? order.question.slice(0, 30) + '...'
                          : order.question}
                      </Link>
                    </TableCell>
                    <TableCell className="capitalize">{order.side}</TableCell>
                    <TableCell className="uppercase">{order.outcome}</TableCell>
                    <TableCell>{order.price_cents}¢</TableCell>
                    <TableCell>{order.remaining}</TableCell>
                    <TableCell>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={cancelOrder.isPending}
                        onClick={() => cancelOrder.mutate(order.id)}
                      >
                        Cancel
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
