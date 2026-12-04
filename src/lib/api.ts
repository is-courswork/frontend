import {
  readSettings,
  settingsBody,
  type Airport,
  type Values,
} from './settings'
import type { Report, ReportResponse } from './report'

export type RunStatus =
  'DRAFT' | 'RUNNING' | 'PAUSED' | 'FINISHED' | 'CANCELLED' | 'FAILED'

export interface Run {
  id: string
  name: string
  description?: string | null
  status: RunStatus
  createdAt: string
  startedAt?: string
  finishedAt?: string
}

export interface RunInput {
  name: string
  description: string | null
}
interface ErrorResponse {
  message?: string
  fieldErrors?: { field: string; message: string }[]
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public fieldErrors: ErrorResponse['fieldErrors'] = [],
  ) {
    super(message)
  }
}

export async function requestJson<T>(
  url: string,
  options: RequestInit = {},
  decode?: (source: string) => T,
): Promise<T> {
  let response: Response
  try {
    response = await fetch(url, {
      ...options,
      headers: { Accept: 'application/json', ...options.headers },
      signal: options.signal
        ? AbortSignal.any([options.signal, AbortSignal.timeout(20_000)])
        : AbortSignal.timeout(20_000),
    })
  } catch (error) {
    if (options.signal?.aborted) throw error
    throw new ApiError(
      0,
      'Не удалось связаться с сервером. Проверьте соединение и попробуйте ещё раз.',
    )
  }
  if (!response.ok) {
    const body: ErrorResponse = await response.json().catch(() => ({}))
    const fallback =
      response.status === 404
        ? 'Прогон не найден.'
        : 'Не удалось выполнить запрос. Попробуйте ещё раз.'
    throw new ApiError(
      response.status,
      body.message || fallback,
      body.fieldErrors,
    )
  }
  if (response.status === 204) return undefined as T
  return decode
    ? decode(await response.text())
    : (response.json() as Promise<T>)
}

function request<T>(
  path: string,
  options?: RequestInit,
  decode?: (source: string) => T,
) {
  return requestJson<T>(`/api/core${path}`, options, decode)
}

function json(
  method: string,
  input: { name: string; description?: string | null },
): RequestInit {
  return {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  }
}

const airportCacheTtl = 15 * 60 * 1000
let airportCatalog: Promise<Airport[]> | undefined
let airportExpires = 0

function catalog() {
  if (!airportCatalog || Date.now() >= airportExpires) {
    airportExpires = Date.now() + airportCacheTtl
    airportCatalog = request<Airport[]>('/airport').catch((error: unknown) => {
      airportCatalog = undefined
      throw error
    })
  }
  return airportCatalog
}

function normalizeAirportQuery(value: string) {
  return value.trim().toLowerCase().replaceAll('ё', 'е')
}

export const api = {
  async airports(search: string, signal?: AbortSignal) {
    signal?.throwIfAborted()
    const airports = await catalog()
    signal?.throwIfAborted()
    const query = normalizeAirportQuery(search)
    if (!query) return airports
    const exact: Airport[] = []
    const matching: Airport[] = []
    for (const airport of airports) {
      const code = airport.iataCode.toLowerCase()
      if (code === query) exact.push(airport)
      else if (
        code.startsWith(query) ||
        normalizeAirportQuery(airport.name).includes(query) ||
        normalizeAirportQuery(airport.city).includes(query)
      )
        matching.push(airport)
    }
    return [...exact, ...matching]
  },
  async airport(code: string, signal?: AbortSignal) {
    signal?.throwIfAborted()
    const airports = await catalog()
    signal?.throwIfAborted()
    const airport = airports.find((item) => item.iataCode === code)
    if (!airport) throw new ApiError(404, 'Аэропорт не найден.')
    return airport
  },
  settings: (id: string, signal?: AbortSignal) =>
    request(
      '/run/' + encodeURIComponent(id) + '/settings',
      { signal },
      (source) => readSettings(source),
    ),
  saveSettings: (id: string, values: Values) =>
    request(
      '/run/' + encodeURIComponent(id) + '/settings',
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: settingsBody(values),
      },
      (source) => readSettings(source),
    ),
  all: (signal?: AbortSignal) => request<Run[]>('/run/all', { signal }),
  get: (id: string, signal?: AbortSignal) =>
    request<Run>(`/run/${encodeURIComponent(id)}`, { signal }),
  report: (id: string, signal?: AbortSignal) =>
    request<Report>(
      `/run/${encodeURIComponent(id)}/report`,
      { signal },
      (source) => ({
        ...(JSON.parse(source) as ReportResponse),
        config: readSettings(source, 'settings'),
      }),
    ),
  clone: (id: string) =>
    request<Run>(`/run/${encodeURIComponent(id)}/clone`, { method: 'POST' }),
  create: (input: RunInput) =>
    request<Run>(
      '/run',
      json('POST', {
        name: input.name,
        description: input.description ?? undefined,
      }),
    ),
  update: (id: string, input: RunInput) =>
    request<Run>(`/run/${encodeURIComponent(id)}`, json('PATCH', input)),
  delete: (id: string) =>
    request<void>(`/run/${encodeURIComponent(id)}`, { method: 'DELETE' }),
}
