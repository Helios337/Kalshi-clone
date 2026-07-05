import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { api } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useState } from 'react'

export function CreateMarket() {
  const { isSignedIn } = useAuth()
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const [question, setQuestion] = useState('')
  const [description, setDescription] = useState('')
  const [resolutionCriteria, setResolutionCriteria] = useState('')
  const [closeTime, setCloseTime] = useState('')

  const createMarket = useMutation({
    mutationFn: (data: {
      question: string
      description: string
      resolution_criteria: string
      close_time: string
    }) => api.markets.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['markets'] })
      navigate('/')
    },
  })

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    createMarket.mutate({
      question,
      description,
      resolution_criteria: resolutionCriteria,
      close_time: closeTime || new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
    })
  }

  if (!isSignedIn) {
    return (
      <Card>
        <CardContent className="py-12 text-center text-muted-foreground">
          Connect your wallet to create a market.
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <h1 className="text-3xl font-bold tracking-tight">Create Market</h1>

      <Card>
        <CardHeader>
          <CardTitle>Market Details</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="question">Question</Label>
              <Input
                id="question"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder='e.g. "Will BTC exceed $100k by Dec 2026?"'
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="desc">Description</Label>
              <Textarea
                id="desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Additional context about the market..."
                rows={3}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="criteria">Resolution Criteria</Label>
              <Textarea
                id="criteria"
                value={resolutionCriteria}
                onChange={(e) => setResolutionCriteria(e.target.value)}
                placeholder="How will this market be resolved? What sources will be used?"
                rows={3}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="close">Close Time</Label>
              <Input
                id="close"
                type="datetime-local"
                value={closeTime}
                onChange={(e) => setCloseTime(e.target.value)}
              />
            </div>

            {createMarket.isError && (
              <p className="text-sm text-destructive">
                {createMarket.error instanceof Error
                  ? createMarket.error.message
                  : 'Failed to create market'}
              </p>
            )}

            <Button
              type="submit"
              className="w-full"
              disabled={createMarket.isPending}
            >
              {createMarket.isPending ? 'Creating...' : 'Create Market'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
