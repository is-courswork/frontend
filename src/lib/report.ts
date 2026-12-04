import {
  cabins,
  cabinNames,
  seatField,
  type Cabin,
  type Values,
} from './settings'
import type { Seat } from './simulation'

export type ReportPoint = { at: string; value?: number | null }
export type Segment = 'LEISURE' | 'BUSINESS'
export type CabinHistory = {
  cabinClass: Cabin
  peakActive: number
  limitReachedAt?: string
  prices: ReportPoint[]
  sales: ReportPoint[]
}
type DemandGroup = {
  segment: Segment
  preferredClass: Cabin
  boughtEconomy: number
  boughtBusiness: number
  aboveBudget: number
  noOffer: number
  flown: number
}
export type Analytics = {
  version: number
  demandModel: string
  groups: DemandGroup[]
  profiles: {
    segment?: Segment
    arrivals: number[]
    economyBudget?: number
    businessBudget?: number
  }[]
  cabins: CabinHistory[]
  revenue: ReportPoint[]
}
type Metrics = {
  capacity: number
  tickets_sold: number
  voluntary_returns: number
  no_shows: number
  denied_boarding: number
  passengers_flown: number
  gross_sales: number
  ticket_refund_amount: number
  voluntary_refund_amount?: number
  denied_refund_amount?: number
  compensations: number
  passenger_costs: number
  avg_ticket_price: number | null
}
export type ReportResponse = {
  runId: string
  createdAt: string
  summary: {
    total: Metrics & { fixed_flight_cost: number; profit: number }
    economy: Metrics | null
    business: Metrics | null
  }
  seats: Seat[]
  analytics?: Analytics | null
}
export type Report = ReportResponse & { config: Values }

export const reportNumber = new Intl.NumberFormat('ru-RU', {
  maximumFractionDigits: 2,
})
export const money = (value: number) =>
  `${reportNumber.format(value === 0 ? 0 : value)} ₽`
export const percent = (value: number, total: number) =>
  total ? `${reportNumber.format((value / total) * 100)}%` : '—'
export const sum = (values: readonly number[]) =>
  values.reduce((total, value) => total + value, 0)
export const share = (value: number, total: number) =>
  `${total ? (value / total) * 100 : 0}%`
export const cabinColors: Record<Cabin, string> = {
  ECONOMY: '#356d60',
  BUSINESS: '#8d5391',
}
export const compareLimit = 4
const dateTime = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'UTC',
  timeZoneName: 'short',
})
export const reportDate = (at: string | number) =>
  dateTime.format(typeof at === 'number' ? at : Date.parse(at))

export function cabinMetrics(report: Report) {
  return cabins.flatMap((cabinClass) => {
    const key = cabinClass === 'ECONOMY' ? 'economy' : 'business'
    const row = report.summary[key]
    return row
      ? [
          {
            key,
            cabinClass,
            name: cabinNames[cabinClass],
            seats: row.capacity,
            limit:
              row.capacity +
              Number(
                report.config[`overbooking.${cabinClass}.extra_seats`] ?? 0,
              ),
            sold: row.tickets_sold,
            flown: row.passengers_flown,
            returns: row.voluntary_returns,
            noShows: row.no_shows,
            denied: row.denied_boarding,
            gross: row.gross_sales,
            refundTotal: row.ticket_refund_amount,
            refunds: row.voluntary_refund_amount,
            deniedRefunds: row.denied_refund_amount,
            compensation: row.compensations,
            costs: row.passenger_costs,
            averagePrice: row.avg_ticket_price,
          },
        ]
      : []
  })
}
export type ReportCabin = ReturnType<typeof cabinMetrics>[number]

export function reportAudiences(analytics: Analytics) {
  return ([undefined, 'LEISURE', 'BUSINESS'] as const).map((segment, index) => {
    const profile = analytics.profiles.find(
      (item) => (item.segment ?? undefined) === segment,
    )
    const preferences = cabins.map((cabin) => {
      const groups = analytics.groups.filter(
        (group) =>
          group.preferredClass === cabin &&
          (!segment || group.segment === segment),
      )
      return [
        sum(groups.map((group) => group.boughtEconomy)),
        sum(groups.map((group) => group.boughtBusiness)),
        sum(groups.map((group) => group.aboveBudget)),
        sum(groups.map((group) => group.noOffer)),
        sum(groups.map((group) => group.flown)),
      ]
    })
    return {
      name: ['Все покупатели', 'Личные поездки', 'Деловые поездки'][index],
      arrivals: profile?.arrivals ?? [0, 0, 0],
      budgets: [profile?.economyBudget, profile?.businessBudget],
      preferences,
    }
  })
}

export type ComparisonRun = {
  id: string
  name: string
  profit: number
  audience?: number
  economy: {
    sold: number
    capacity: number
    flown: number
    denied: number
  } | null
  business: {
    sold: number
    capacity: number
    flown: number
    denied: number
  } | null
  config: Values
}

export function compareReport(name: string, report: Report): ComparisonRun {
  const metrics = (row: Metrics | null) =>
    row
      ? {
          sold: row.tickets_sold,
          capacity: row.capacity,
          flown: row.passengers_flown,
          denied: row.denied_boarding,
        }
      : null
  return {
    id: report.runId,
    name,
    profit: report.summary.total.profit,
    audience: report.analytics
      ? sum(reportAudiences(report.analytics)[0].arrivals)
      : undefined,
    economy: metrics(report.summary.economy),
    business: metrics(report.summary.business),
    config: report.config,
  }
}

export const comparisonFields = [
  { key: 'flight.departure_airport', label: 'Аэропорт вылета' },
  { key: 'flight.arrival_airport', label: 'Аэропорт прилёта' },
  { key: 'timing.sales_start', label: 'Начало продаж (UTC)' },
  { key: 'timing.departure', label: 'Виртуальный вылет (UTC)' },
  {
    key: 'timing.check_in_start',
    label: 'Открытие регистрации, мин до вылета',
  },
  { key: 'timing.check_in_end', label: 'Закрытие регистрации, мин до вылета' },
  { key: 'timing.refund_end', label: 'Закрытие возвратов, мин до вылета' },
  { key: 'simulation.demand_multiplier', label: 'Множитель спроса' },
  { key: 'simulation.seed', label: 'Seed' },
  { key: 'costs.fixed_flight_cost', label: 'Постоянные расходы' },
  ...cabins.flatMap((cabin) => [
    { key: seatField(cabin).key, label: `${cabinNames[cabin]} · места` },
    ...[
      ['pricing.CABIN.base_price', 'базовая цена'],
      ['pricing.CABIN.dynamic_enabled', 'динамическая цена'],
      ['pricing.CABIN.min_price', 'минимальная цена'],
      ['pricing.CABIN.max_price', 'максимальная цена'],
      ['pricing.CABIN.load_weight', 'вес загрузки'],
      ['pricing.CABIN.time_weight', 'вес времени'],
      ['overbooking.CABIN.enabled', 'овербукинг'],
      ['overbooking.CABIN.extra_seats', 'места сверх вместимости'],
      ['overbooking.CABIN.compensation', 'компенсация'],
      ['costs.per_passenger_cost.CABIN', 'расход на пассажира'],
    ].map(([key, label]) => ({
      key: key.replace('CABIN', cabin),
      label: `${cabinNames[cabin]} · ${label}`,
    })),
  ]),
]
