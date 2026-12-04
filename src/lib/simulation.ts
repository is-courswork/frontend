import { requestJson, type RunStatus } from './api'
import type { Cabin } from './settings'

export type LiveStatus = Extract<RunStatus, 'RUNNING' | 'PAUSED'>
export type TerminalStatus = Extract<
  RunStatus,
  'FINISHED' | 'CANCELLED' | 'FAILED'
>
export type Speed = 'X1' | 'X10' | 'X100' | 'MAX'
export type Phase = 'PREPARING' | 'SALES' | 'CHECK_IN' | 'CHECK_IN_CLOSED'

export interface Timeline {
  salesStart: string
  opensAt: string
  refundsUntil: string
  closesAt: string
  departure: string
}

interface CabinState {
  capacity: number
  salesLimit: number
  activeTickets: number
  checkedIn: number
  deniedBoarding: number
  noShows: number | null
  lastOfferedPrice: string | null
}

export interface Seat {
  seatId: string
  seatNumber: string
  cabinClass: Cabin
  occupied: boolean
}

export interface Point<T extends number | string = number | string> {
  at: string
  value: T
}

export interface CabinSeries {
  offeredPrice: Point<string>[]
  activeTickets: Point<number>[]
}

type Series = Partial<Record<Cabin, CabinSeries>>

export interface Snapshot {
  runId: string
  revision: number
  status: LiveStatus
  phase: Phase
  now: string
  speed: Speed
  timeline: Timeline
  classes: Record<Cabin, CabinState | null>
  seats: Seat[]
  airlineBalance: string
  series: Series
}

interface Update extends Partial<
  Omit<Snapshot, 'runId' | 'revision' | 'timeline'>
> {
  runId: string
  fromRevision: number
  revision: number
}

interface Terminal {
  runId: string
  revision: number
  status: TerminalStatus
}

export type Command =
  { action: 'pause' | 'resume' | 'cancel' } | { action: 'speed'; mode: Speed }
export type Connection = 'connecting' | 'live' | 'reconnecting'

export function isActive(status: RunStatus): status is LiveStatus {
  return status === 'RUNNING' || status === 'PAUSED'
}

function isTerminal(status: RunStatus): status is TerminalStatus {
  return status === 'FINISHED' || status === 'CANCELLED' || status === 'FAILED'
}

const runUrl = (runId: string) =>
  `/api/simulation/runs/${encodeURIComponent(runId)}`

export const simulationApi = {
  start: (runId: string) =>
    requestJson<{ runId: string; status: LiveStatus }>(
      `${runUrl(runId)}/start`,
      { method: 'POST' },
    ),
  command(runId: string, command: Command, key: string, signal?: AbortSignal) {
    const speed = command.action === 'speed'
    return requestJson<void>(`${runUrl(runId)}/${command.action}`, {
      method: speed ? 'PATCH' : 'POST',
      headers: speed
        ? { 'Idempotency-Key': key, 'Content-Type': 'application/json' }
        : { 'Idempotency-Key': key },
      body: speed ? JSON.stringify({ mode: command.mode }) : undefined,
      signal,
    })
  },
}

function mergeUpdate(current: Snapshot, update: Update): Snapshot {
  const { fromRevision: _, seats, series, ...changed } = update
  const next = { ...current, ...changed }
  if (seats?.length) {
    const byId = new Map(seats.map((seat) => [seat.seatId, seat]))
    next.seats = current.seats.map((seat) => byId.get(seat.seatId) ?? seat)
  }
  if (series) {
    next.series = { ...current.series }
    for (const [cabin, points] of Object.entries(series) as [
      Cabin,
      CabinSeries,
    ][]) {
      const previous = current.series[cabin]
      next.series[cabin] = {
        offeredPrice: [
          ...(previous?.offeredPrice ?? []),
          ...points.offeredPrice,
        ],
        activeTickets: [
          ...(previous?.activeTickets ?? []),
          ...points.activeTickets,
        ],
      }
    }
  }
  return next
}

interface Observer {
  readStatus: (signal: AbortSignal) => Promise<RunStatus>
  onConnection: (connection: Connection) => void
  onSnapshot: (snapshot: Snapshot) => void
  onTerminal: (status: TerminalStatus) => void
}

export function observeSimulation(
  runId: string,
  observer: Observer,
): () => void {
  const lifetime = new AbortController()
  let source: EventSource | undefined
  let retry: ReturnType<typeof setTimeout> | undefined
  let current: Snapshot | undefined

  function close() {
    lifetime.abort()
    source?.close()
    clearTimeout(retry)
  }

  function finish(status: TerminalStatus) {
    close()
    observer.onTerminal(status)
  }

  async function reconnect() {
    observer.onConnection('reconnecting')
    try {
      const status = await observer.readStatus(lifetime.signal)
      if (lifetime.signal.aborted) return
      if (isTerminal(status)) {
        finish(status)
        return
      }
    } catch {
      // The last confirmed view stays visible while either service is offline.
    }
    if (!lifetime.signal.aborted) retry = setTimeout(connect, 1500)
  }

  function connect() {
    const opened = new EventSource(`${runUrl(runId)}/live`)
    source = opened
    let hasSnapshot = false

    function lost() {
      if (source !== opened || lifetime.signal.aborted) return
      opened.close()
      source = undefined
      void reconnect()
    }

    function listen<T extends { runId: string; revision: number }>(
      name: string,
      receive: (message: T) => void,
    ) {
      opened.addEventListener(name, (event: MessageEvent<string>) => {
        if (source !== opened || lifetime.signal.aborted) return
        try {
          const message = JSON.parse(event.data) as T
          if (
            message.runId !== runId ||
            !Number.isSafeInteger(message.revision)
          )
            return lost()
          receive(message)
        } catch {
          lost()
        }
      })
    }

    opened.onerror = lost
    listen<Snapshot>('snapshot', (snapshot) => {
      if (!isActive(snapshot.status)) return lost()
      current = snapshot
      hasSnapshot = true
      observer.onConnection('live')
      observer.onSnapshot(snapshot)
    })
    listen<Update>('update', (update) => {
      if (!hasSnapshot || !current) return lost()
      if (update.revision <= current.revision) return
      if (update.fromRevision !== current.revision) return lost()
      current = mergeUpdate(current, update)
      observer.onSnapshot(current)
    })
    listen<Terminal>('terminal', (terminal) => {
      if (!hasSnapshot || !current || !isTerminal(terminal.status))
        return lost()
      if (terminal.revision > current.revision) finish(terminal.status)
    })
  }

  connect()
  return close
}
