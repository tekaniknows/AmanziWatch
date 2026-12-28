import { supabase } from './supabase'

import type {
  DashboardOverview,
  Community,
  Tank,
  WaterReading,
  Alert,
  AlertStatus,
  AlertSeverity,
  AlertAcknowledgementResponse,
  RefillRequest,
  RefillResponse,
  RefillHistory,
} from '../types'

const BASE_URL = '/api/dashboard'

async function request<T>(
  path: string,
  signal?: AbortSignal,
  method: 'GET' | 'POST' = 'GET',
  body?: unknown,
): Promise<T> {
  const { data, error } = await supabase.auth.getSession()

  if (error || !data.session) {
    throw new Error('Your session has expired. Please sign in again.')
  }

  const session = data.session

  const response = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: {
      Accept: 'application/json',
      ...(body !== undefined
        ? { 'Content-Type': 'application/json' }
        : {}),
      Authorization: `Bearer ${session.access_token}`,
    },
    signal,
    cache: 'no-store',
    body: body === undefined
      ? undefined
      : JSON.stringify(body),
  })

  if (response.status === 401) {
    const { data: current } = await supabase.auth.getSession()

    if (current.session?.access_token === session.access_token) {
      await supabase.auth.signOut({ scope: 'local' })
    }

    throw new Error('Your session is no longer valid.')
  }

  if (response.status === 403) {
    throw new Error('You do not have permission to access this resource.')
  }

  if (response.status === 409) {
    throw new Error(
      'This alert has already been resolved.',
    )
  }

  if (!response.ok) {
    throw new Error(
      `API request failed: HTTP ${response.status}`,
    )
  }

  return response.json() as Promise<T>
}

export function getOverview(signal?: AbortSignal) {
  return request<DashboardOverview>('/overview', signal)
}

export function getCommunities(signal?: AbortSignal) {
  return request<Community[]>('/communities', signal)
}

export function getTanks(
  communityId?: string,
  signal?: AbortSignal,
) {
  const params = new URLSearchParams()

  if (communityId) {
    params.set('community_id', communityId)
  }

  const query = params.toString()

  return request<Tank[]>(
    `/tanks${query ? `?${query}` : ''}`,
    signal,
  )
}

export function getTankDetails(
  tankId: string,
  signal?: AbortSignal,
) {
  return request<Tank>(
    `/tanks/${encodeURIComponent(tankId)}`,
    signal,
  )
}

export function getTankReadings(
  tankId: string,
  limit = 200,
  signal?: AbortSignal,
) {
  return request<WaterReading[]>(
    `/tanks/${encodeURIComponent(tankId)}/readings?limit=${limit}`,
    signal,
  )
}

interface AlertFilters {
  status?: AlertStatus
  severity?: AlertSeverity
  communityId?: string
  limit?: number
  offset?: number
}

export function getAlerts(
  filters: AlertFilters = {},
  signal?: AbortSignal,
) {
  const params = new URLSearchParams()

  if (filters.status) {
    params.set('status', filters.status)
  }

  if (filters.severity) {
    params.set('severity', filters.severity)
  }

  if (filters.communityId) {
    params.set('community_id', filters.communityId)
  }

  params.set('limit', String(filters.limit ?? 50))
  params.set('offset', String(filters.offset ?? 0))

  return request<Alert[]>(
    `/alerts?${params.toString()}`,
    signal,
  )
}

export async function getDashboardData(
  signal?: AbortSignal,
) {
  const [overview, communities, tanks, alerts] =
    await Promise.all([
      getOverview(signal),
      getCommunities(signal),
      getTanks(undefined, signal),
      getAlerts({ limit: 50 }, signal),
    ])

  return {
    overview,
    communities,
    tanks,
    alerts,
  }
}

export function acknowledgeAlert(
  alertId: string,
  signal?: AbortSignal,
) {
  return request<AlertAcknowledgementResponse>(
    `/alerts/${encodeURIComponent(alertId)}/acknowledge`,
    signal,
    'POST',
  )
}


export function recordRefill(
  tankId: string,
  payload: RefillRequest,
) {
  return request<RefillResponse>(
    `/tanks/${encodeURIComponent(tankId)}/refills`,
    undefined,
    'POST',
    payload,
  )
}

export function getTankRefills(
  tankId: string,
  signal?: AbortSignal,
) {
  return request<RefillHistory[]>(
    `/tanks/${encodeURIComponent(tankId)}/refills?limit=50`,
    signal,
  )
}
