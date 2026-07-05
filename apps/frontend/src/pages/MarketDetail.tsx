import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useParams } from 'react-router-dom'
import { api } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { formatCents } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Badge } from '@/components/ui/badge'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { useState } from 'react'

type OrderBookLevel = { price_cents: number; quantity: number }

function OrderBookPanel({
  bids,
  asks,
}: {
  bids: OrderBookLevel[]
  asks: OrderBookLevel[]
}) {
  return (
    <div className="grid grid-cols-2 gap-4">
      <div>
        <h4 className="mb-2 text-sm font-medium text-green-600">Bids</h4>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Price</TableHead>
              <TableHead>Size</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {bids.length === 0 ? (
              <TableRow>
                <TableCell colSpan={2} className="text-center text-muted-foreground">
                  No bids
                </TableCell>
              </TableRow>
            ) : (
              bids.map((b) => (
                <TableRow key={b.price_cents}>
                  <TableCell className="text-green-600">{b.price_cents}¢</TableCell>
                  <TableCell>{b.quantity}</TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
      <div>
        <h4 className="mb-2 text-sm font-medium text-red-600">Asks</h4>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Price</TableHead>
              <TableHead>Size</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {asks.length === 0 ? (
              <TableRow>
                <TableCell colSpan={2} className="text-center text-muted-foreground">
                  No asks
                </TableCell>
              </TableRow>
            ) : (
              asks.map((a) => (
                <TableRow key={a.price_cents}>
                  <TableCell className="text-red-600">{a.price_cents}¢</TableCell>
                  <TableCell>{a.quantity}</TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}

export function MarketDetail() {
  const { id } = useParams<{ id: string }>()
  const { isSignedIn, claims } = useAuth()
  const queryClient = useQueryClient()

  const [orderSide, setOrderSide] = useState<'buy' | 'sell'>('buy')
  const [orderOutcome, setOrderOutcome] = useState<'yes' | 'no'>('yes')
  const [orderbookOutcome, setOrderbookOutcome] = useState<'yes' | 'no'>('yes')
  const [priceCents, setPriceCents] = useState('')
  const [quantity, setQuantity] = useState('')

  const { data: market, isLoading } = useQuery({
    queryKey: ['market', id],
    queryFn: () => api.markets.get(id!),
    enabled: !!id,
    refetchInterval: 5000,
  })

  const { data: orderbookYes } = useQuery({
    queryKey: ['orderbook', id, 'yes'],
    queryFn: () => api.markets.orderbook(id!, 'yes'),
    enabled: !!id,
    refetchInterval: 3000,
  })

  const { data: orderbookNo } = useQuery({
    queryKey: ['orderbook', id, 'no'],
    queryFn: () => api.markets.orderbook(id!, 'no'),
    enabled: !!id,
    refetchInterval: 3000,
  })

  const { data: openOrders } = useQuery({
    queryKey: ['orders', id, 'open'],
    queryFn: () => api.orders.list(id!, 'open'),
    enabled: !!id && isSignedIn,
    refetchInterval: 5000,
  })

  const placeOrder = useMutation({
    mutationFn: (data: {
      market_id: string
      side: 'buy' | 'sell'
      outcome: 'yes' | 'no'
      price_cents: number
      quantity: number
    }) => api.orders.place(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['orderbook', id] })
      queryClient.invalidateQueries({ queryKey: ['market', id] })
      queryClient.invalidateQueries({ queryKey: ['orders', id] })
      queryClient.invalidateQueries({ queryKey: ['portfolio'] })
      setPriceCents('')
      setQuantity('')
    },
  })

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!id || !priceCents || !quantity) return
    placeOrder.mutate({
      market_id: id,
      side: orderSide,
      outcome: orderOutcome,
      price_cents: parseInt(priceCents),
      quantity: parseInt(quantity),
    })
  }

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-2/3 animate-pulse rounded bg-muted" />
        <div className="h-64 animate-pulse rounded bg-muted" />
      </div>
    )
  }

  if (!market) {
    return (
      <Card>
        <CardContent className="py-12 text-center text-muted-foreground">
          Market not found
        </CardContent>
      </Card>
    )
  }

  const orderbook = orderbookOutcome === 'yes' ? orderbookYes : orderbookNo
  const bids = orderbook?.bids || []
  const asks = orderbook?.asks || []
  const userId = claims?.sub as string | undefined
  const isCreator = userId === market.created_by
  const orders = openOrders?.orders || []

  return (
    <div className="space-y-6">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={market.status === 'open' ? 'default' : 'secondary'}>
            {market.status}
          </Badge>
          {market.status === 'resolved' && (
            <Badge variant={market.outcome === 'yes' ? 'default' : 'destructive'}>
              Resolved: {market.outcome?.toUpperCase()}
            </Badge>
          )}
        </div>
        <h1 className="mt-2 text-2xl font-bold tracking-tight">{market.question}</h1>
        {market.description && (
          <p className="mt-2 text-muted-foreground">{market.description}</p>
        )}
        <div className="mt-2 flex flex-wrap gap-4 text-sm text-muted-foreground">
          <span>Volume: {formatCents(market.volume_cents)}</span>
          <span>Created by: {market.creator_wallet?.slice(0, 8)}...</span>
          {market.close_time && <span>Closes: {new Date(market.close_time).toLocaleString()}</span>}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Order Book</CardTitle>
          </CardHeader>
          <CardContent>
            <Tabs
              value={orderbookOutcome}
              onValueChange={(v) => setOrderbookOutcome(v as 'yes' | 'no')}
            >
              <TabsList>
                <TabsTrigger value="yes">Yes</TabsTrigger>
                <TabsTrigger value="no">No</TabsTrigger>
              </TabsList>
              <TabsContent value="yes">
                <OrderBookPanel bids={bids} asks={asks} />
              </TabsContent>
              <TabsContent value="no">
                <OrderBookPanel bids={bids} asks={asks} />
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Trade</CardTitle>
          </CardHeader>
          <CardContent>
            {!isSignedIn ? (
              <p className="text-sm text-muted-foreground">Connect your wallet to trade.</p>
            ) : market.status !== 'open' ? (
              <p className="text-sm text-muted-foreground">This market is {market.status}.</p>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant={orderSide === 'buy' ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => setOrderSide('buy')}
                  >
                    Buy
                  </Button>
                  <Button
                    type="button"
                    variant={orderSide === 'sell' ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => setOrderSide('sell')}
                  >
                    Sell
                  </Button>
                </div>

                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant={orderOutcome === 'yes' ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => setOrderOutcome('yes')}
                  >
                    Yes
                  </Button>
                  <Button
                    type="button"
                    variant={orderOutcome === 'no' ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => setOrderOutcome('no')}
                  >
                    No
                  </Button>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="price">Price (cents)</Label>
                  <Input
                    id="price"
                    type="number"
                    min="1"
                    max="99"
                    value={priceCents}
                    onChange={(e) => setPriceCents(e.target.value)}
                    placeholder="1-99"
                    required
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="qty">Quantity</Label>
                  <Input
                    id="qty"
                    type="number"
                    min="1"
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    placeholder="Number of shares"
                    required
                  />
                </div>

                {priceCents && quantity && (
                  <div className="rounded bg-muted p-2 text-sm">
                    Total: {formatCents(parseInt(priceCents) * parseInt(quantity))}
                  </div>
                )}

                <Button type="submit" className="w-full" disabled={placeOrder.isPending}>
                  {placeOrder.isPending
                    ? 'Placing order...'
                    : `${orderSide === 'buy' ? 'Buy' : 'Sell'} ${orderOutcome.toUpperCase()}`}
                </Button>

                {placeOrder.isError && (
                  <p className="text-sm text-destructive">
                    {placeOrder.error instanceof Error
                      ? placeOrder.error.message
                      : 'Failed to place order'}
                  </p>
                )}

                {placeOrder.isSuccess && (
                  <p className="text-sm text-green-600">Order placed successfully!</p>
                )}
              </form>
            )}
          </CardContent>
        </Card>
      </div>

      {isSignedIn && orders.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Your Open Orders</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Side</TableHead>
                  <TableHead>Outcome</TableHead>
                  <TableHead>Price</TableHead>
                  <TableHead>Remaining</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {orders.map((order: {
                  id: string
                  side: string
                  outcome: string
                  price_cents: number
                  remaining: number
                }) => (
                  <TableRow key={order.id}>
                    <TableCell className="capitalize">{order.side}</TableCell>
                    <TableCell className="uppercase">{order.outcome}</TableCell>
                    <TableCell>{order.price_cents}¢</TableCell>
                    <TableCell>{order.remaining}</TableCell>
                    <TableCell>
                      <CancelOrderButton orderId={order.id} marketId={id!} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {isSignedIn && isCreator && market.status === 'open' && (
        <Card>
          <CardHeader>
            <CardTitle>Close Market</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="mb-3 text-sm text-muted-foreground">
              Stop trading and cancel all open orders. You can resolve the market after closing.
            </p>
            <CloseMarketButton id={id!} />
          </CardContent>
        </Card>
      )}

      {isSignedIn && isCreator && market.status === 'closed' && (
        <Card>
          <CardHeader>
            <CardTitle>Resolve Market</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="mb-3 text-sm text-muted-foreground">
              Settle winning positions at 100¢ per share. This cannot be undone.
            </p>
            <div className="flex gap-2">
              <ResolveButton id={id!} outcome="yes" />
              <ResolveButton id={id!} outcome="no" />
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}

function CancelOrderButton({ orderId, marketId }: { orderId: string; marketId: string }) {
  const queryClient = useQueryClient()
  const cancel = useMutation({
    mutationFn: () => api.orders.cancel(orderId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['orders', marketId] })
      queryClient.invalidateQueries({ queryKey: ['orderbook', marketId] })
      queryClient.invalidateQueries({ queryKey: ['portfolio'] })
    },
  })

  return (
    <Button variant="outline" size="sm" onClick={() => cancel.mutate()} disabled={cancel.isPending}>
      {cancel.isPending ? 'Cancelling...' : 'Cancel'}
    </Button>
  )
}

function CloseMarketButton({ id }: { id: string }) {
  const queryClient = useQueryClient()
  const close = useMutation({
    mutationFn: () => api.markets.close(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['market', id] })
      queryClient.invalidateQueries({ queryKey: ['markets'] })
    },
  })

  return (
    <Button
      variant="destructive"
      size="sm"
      onClick={() => {
        if (window.confirm('Close this market and cancel all open orders?')) {
          close.mutate()
        }
      }}
      disabled={close.isPending}
    >
      {close.isPending ? 'Closing...' : 'Close Market'}
    </Button>
  )
}

function ResolveButton({ id, outcome }: { id: string; outcome: 'yes' | 'no' }) {
  const queryClient = useQueryClient()
  const resolve = useMutation({
    mutationFn: () => api.markets.resolve(id, outcome),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['market', id] })
      queryClient.invalidateQueries({ queryKey: ['portfolio'] })
    },
  })

  return (
    <Button
      variant="outline"
      size="sm"
      onClick={() => {
        if (window.confirm(`Resolve this market as "${outcome.toUpperCase()}"?`)) {
          resolve.mutate()
        }
      }}
      disabled={resolve.isPending}
    >
      {resolve.isPending ? 'Resolving...' : `Resolve ${outcome.toUpperCase()}`}
    </Button>
  )
}
