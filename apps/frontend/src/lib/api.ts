const API_URL = import.meta.env.VITE_API_URL ?? ''

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

async function request(path: string, options: RequestInit = {}) {
  const token = sessionStorage.getItem('supabase_token')
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  }
  if (token) headers['Authorization'] = `Bearer ${token}`

  const res = await fetch(`${API_URL}${path}`, { ...options, headers })
  if (!res.ok) {
    const text = await res.text()
    throw new ApiError(res.status, text || res.statusText)
  }
  return res.json()
}

export const api = {
  health: () => request('/api/health'),

  markets: {
    list: (status = 'open', page = 1) =>
      request(`/api/markets?status=${status}&page=${page}`),
    get: (id: string) => request(`/api/markets/${id}`),
    create: (data: {
      question: string
      description?: string
      resolution_criteria?: string
      close_time?: string
    }) =>
      request('/api/markets', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    orderbook: (id: string, outcome = 'yes') => request(`/api/markets/${id}/orderbook?outcome=${outcome}`),
    close: (id: string) =>
      request(`/api/markets/${id}/close`, { method: 'POST' }),
    resolve: (id: string, outcome: 'yes' | 'no') =>
      request(`/api/markets/${id}/resolve`, {
        method: 'POST',
        body: JSON.stringify({ outcome }),
      }),
  },

  orders: {
    place: (data: {
      market_id: string
      side: 'buy' | 'sell'
      outcome: 'yes' | 'no'
      price_cents: number
      quantity: number
    }) =>
      request('/api/orders', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    list: (market_id?: string, status?: string) => {
      const params = new URLSearchParams()
      if (market_id) params.set('market_id', market_id)
      if (status) params.set('status', status)
      return request(`/api/orders?${params}`)
    },
    cancel: (id: string) =>
      request(`/api/orders/${id}`, { method: 'DELETE' }),
  },

  portfolio: {
    get: () => request('/api/portfolio'),
  },
}
