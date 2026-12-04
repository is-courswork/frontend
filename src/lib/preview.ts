import { readSettings, settingsBody, type Values } from './settings'
import { ApiError, type Run, type RunInput, type api } from './api'
import { scenarios } from './compare-preview'
import {
  audiences,
  chartModes,
  fixedCost,
  reportCabins,
  revenue,
} from './report-preview'
import type { Report } from './report'
import { cabins } from './settings'

// Loaded only by Vite's development preview. It never calls the real API.
let runs: Run[] = [
  {
    id: 'preview-running',
    name: 'Динамическое ценообразование',
    description:
      'Проверяем, как изменение цены билета влияет на загрузку рейса и итоговую выручку.',
    status: 'RUNNING',
    createdAt: '2026-11-14T12:00:00Z',
  },
  {
    id: 'preview-draft',
    name: 'Новая программа лояльности',
    description: 'Сравнение условий участия для новых и постоянных пассажиров.',
    status: 'DRAFT',
    createdAt: '2026-11-14T11:00:00Z',
  },
  {
    id: 'preview-paused',
    name: 'Сезонный спрос на дальнемагистральные перелёты',
    description:
      'Оценка сезонного спроса. Длинное имя также показывает затухание текста в списке.',
    status: 'PAUSED',
    createdAt: '2026-11-14T10:00:00Z',
  },
  {
    id: 'preview-finished',
    name: 'Раннее бронирование',
    description: 'Проверка гипотезы о скидках при покупке билета заранее.',
    status: 'FINISHED',
    createdAt: '2026-11-14T09:00:00Z',
  },
  {
    id: 'preview-cancelled',
    name: 'Дополнительный вечерний рейс',
    description: 'Оценка загрузки при добавлении ещё одного вечернего вылета.',
    status: 'CANCELLED',
    createdAt: '2026-11-14T08:00:00Z',
  },
  {
    id: 'preview-failed',
    name: 'Пересадочные маршруты',
    description: 'Сценарий с ошибкой для просмотра оформления этого статуса.',
    status: 'FAILED',
    createdAt: '2026-11-14T07:00:00Z',
  },
]

function find(id: string): Run {
  const run = runs.find((item) => item.id === id)
  if (!run) throw new ApiError(404, 'Прогон не найден.')
  return run
}

const airports = [
  {
    iataCode: 'LED',
    city: 'Санкт-Петербург',
    name: 'Пулково',
    country: 'Россия',
  },
  { iataCode: 'SVO', city: 'Москва', name: 'Шереметьево', country: 'Россия' },
  { iataCode: 'KZN', city: 'Казань', name: 'Казань', country: 'Россия' },
  { iataCode: 'AER', city: 'Сочи', name: 'Сочи', country: 'Россия' },
]
const example = readSettings(
  JSON.stringify({
    simulation: { seed: 493127, demand_multiplier: 1 },
    timing: {
      sales_start: '2026-11-20T08:00:00Z',
      departure: '2026-12-12T15:00:00Z',
      check_in_start: 120,
      check_in_end: 40,
      refund_end: 180,
    },
    flight: {
      departure_airport: 'LED',
      arrival_airport: 'SVO',
      seats: { ECONOMY: 72, BUSINESS: 12 },
    },
    pricing: {
      ECONOMY: {
        base_price: 5000,
        dynamic_enabled: true,
        min_price: 3500,
        max_price: 8000,
        load_weight: 1,
        time_weight: 0.5,
      },
      BUSINESS: { base_price: 16000, dynamic_enabled: false },
    },
    overbooking: {
      ECONOMY: { enabled: true, extra_seats: 5, compensation: 7000 },
      BUSINESS: { enabled: false },
    },
    costs: {
      fixed_flight_cost: 210000,
      per_passenger_cost: { ECONOMY: 450, BUSINESS: 1300 },
    },
  }),
)
const settings = new Map([
  ['preview-draft', example],
  ['preview-running', example],
  [
    'preview-finished',
    readSettings(
      JSON.stringify({
        ...JSON.parse(settingsBody(example)),
        overbooking: {
          ECONOMY: { enabled: false },
          BUSINESS: { enabled: true, extra_seats: 3, compensation: 15000 },
        },
        costs: {
          fixed_flight_cost: 250000,
          per_passenger_cost: { ECONOMY: 1500, BUSINESS: 3000 },
        },
        pricing: {
          ECONOMY: {
            base_price: 5000,
            dynamic_enabled: true,
            min_price: 3500,
            max_price: 8000,
            load_weight: 1,
            time_weight: 0.5,
          },
          BUSINESS: { base_price: 10000, dynamic_enabled: false },
        },
      }),
    ),
  ],
])

const originalSettings = settings.get('preview-finished')!
for (const scenario of scenarios.slice(1)) {
  runs.push({
    id: scenario.id,
    name: scenario.name,
    description: 'Демонстрационный сценарий для сравнения прогонов.',
    status: 'FINISHED',
    createdAt: '2026-11-14T06:00:00Z',
  })
  const config = JSON.parse(settingsBody(originalSettings))
  config.simulation.demand_multiplier = scenario.demand
  config.pricing.ECONOMY.dynamic_enabled = scenario.dynamicEconomy
  config.pricing.BUSINESS.base_price = scenario.businessPrice
  config.overbooking.BUSINESS = scenario.businessExtra
    ? {
        enabled: true,
        extra_seats: scenario.businessExtra,
        compensation: 15000,
      }
    : { enabled: false }
  settings.set(scenario.id, readSettings(JSON.stringify(config)))
}

const cloneStorage = 'airlines-preview-clones'
const cloneIds = new Set<string>()
for (const item of JSON.parse(sessionStorage.getItem(cloneStorage) ?? '[]') as {
  run: Run
  values: Values
}[]) {
  runs.unshift(item.run)
  settings.set(item.run.id, item.values)
  cloneIds.add(item.run.id)
}

function saveClones() {
  sessionStorage.setItem(
    cloneStorage,
    JSON.stringify(
      runs
        .filter((run) => cloneIds.has(run.id))
        .map((run) => ({ run, values: settings.get(run.id) })),
    ),
  )
}

async function clonePreviewRun(id: string) {
  const source = find(id)
  const values = settings.get(id)
  if (!values)
    throw new ApiError(409, 'У прогона ещё нет настроек для копирования.')
  const run = await previewApi.create({
    name: `${source.name.slice(0, 112)} · копия`,
    description: source.description ?? '',
  })
  settings.set(run.id, structuredClone(values))
  cloneIds.add(run.id)
  saveClones()
  return run
}

export const previewApi: typeof api = {
  clone: clonePreviewRun,
  async report(id, signal) {
    signal?.throwIfAborted()
    find(id)
    if (id !== 'preview-finished')
      throw new ApiError(404, 'Для этого примера доступна сводка в сравнении.')
    return reportExample(await previewApi.settings(id, signal))
  },
  async airports(search, signal) {
    signal?.throwIfAborted()
    return airports.filter((airport) =>
      Object.values(airport).some((value) =>
        value.toLowerCase().includes(search.trim().toLowerCase()),
      ),
    )
  },
  async airport(code, signal) {
    signal?.throwIfAborted()
    const airport = airports.find((item) => item.iataCode === code)
    if (!airport) throw new ApiError(404, 'Аэропорт не найден.')
    return airport
  },
  async settings(id, signal) {
    signal?.throwIfAborted()
    find(id)
    const value = settings.get(id)
    if (!value) throw new ApiError(404, 'Настройки не сохранены.')
    return { ...value }
  },
  async saveSettings(id: string, values: Values) {
    if (find(id).status !== 'DRAFT')
      throw new ApiError(409, 'Настройки доступны только для просмотра.')
    const saved = readSettings(settingsBody(values))
    settings.set(id, saved)
    if (cloneIds.has(id)) saveClones()
    return { ...saved }
  },
  async all(signal?: AbortSignal) {
    signal?.throwIfAborted()
    return structuredClone(runs)
  },
  async get(id: string, signal?: AbortSignal) {
    signal?.throwIfAborted()
    return structuredClone(find(id))
  },
  async create(input: RunInput) {
    const run: Run = {
      ...input,
      id: crypto.randomUUID(),
      status: 'DRAFT',
      createdAt: new Date().toISOString(),
    }
    runs.unshift(run)
    return structuredClone(run)
  },
  async update(id: string, input: RunInput) {
    const run = find(id)
    Object.assign(run, input)
    if (cloneIds.has(id)) saveClones()
    return structuredClone(run)
  },
  async delete(id: string) {
    find(id)
    settings.delete(id)
    runs = runs.filter((item) => item.id !== id)
    if (cloneIds.delete(id)) saveClones()
  },
}

function reportExample(config: Values): Report {
  const amounts = reportCabins.map(
    (cabin): Required<NonNullable<Report['summary']['economy']>> => ({
      capacity: cabin.seats,
      tickets_sold: cabin.sold,
      voluntary_returns: cabin.returns,
      no_shows: cabin.noShows,
      denied_boarding: cabin.denied,
      passengers_flown: cabin.flown,
      gross_sales: cabin.gross,
      ticket_refund_amount: cabin.refunds + cabin.deniedRefunds,
      voluntary_refund_amount: cabin.refunds,
      denied_refund_amount: cabin.deniedRefunds,
      compensations: cabin.compensation,
      passenger_costs: cabin.costs,
      avg_ticket_price: cabin.gross / cabin.sold,
    }),
  )
  const total = { ...amounts[0] }
  for (const key of Object.keys(total) as (keyof typeof total)[])
    total[key] = (total[key] ?? 0) + (amounts[1][key] ?? 0)
  total.avg_ticket_price = total.gross_sales / total.tickets_sold
  const start = Date.parse('2026-11-20T08:00:00Z')
  const offsets = [0, 57.5, 115, 172.5, 230, 287.5, 345, 402.5, 460, 533, 535]
  const time = (index: number) =>
    new Date(start + offsets[index] * 3600000).toISOString()
  const series = (values: (number | null)[]) =>
    values.map((value, index) => ({ at: time(index), value }))
  const segments = ['LEISURE', 'BUSINESS'] as const
  return {
    runId: 'preview-finished',
    createdAt: time(10),
    config,
    summary: {
      total: {
        ...total,
        profit:
          reportCabins.reduce(
            (sum, cabin) => sum + revenue(cabin) - cabin.costs,
            0,
          ) - fixedCost,
        fixed_flight_cost: fixedCost,
      },
      economy: amounts[0],
      business: amounts[1],
    },
    seats: reportCabins.flatMap((cabin, index) => {
      const width = index === 0 ? 6 : 4
      return Array.from({ length: cabin.seats }, (_, seat) => ({
        seatId: `${cabin.key}-${seat}`,
        seatNumber: `${Math.floor(seat / width) + (index === 0 ? 4 : 1)}${'ABCDEF'[seat % width]}`,
        cabinClass: cabins[index],
        occupied: seat < cabin.flown,
      }))
    }),
    analytics: {
      version: 1,
      demandModel: 'demand-v1',
      groups: segments.flatMap((segment, index) =>
        cabins.map((preferredClass, cabin) => {
          const [boughtEconomy, boughtBusiness, aboveBudget, noOffer, flown] =
            audiences[index + 1].preferences[cabin]
          return {
            segment,
            preferredClass,
            boughtEconomy,
            boughtBusiness,
            aboveBudget,
            noOffer,
            flown,
          }
        }),
      ),
      profiles: audiences.map((audience, index) => ({
        segment: segments[index - 1],
        arrivals: [...audience.arrivals],
        economyBudget: audience.budgets[0],
        businessBudget: audience.budgets[1],
      })),
      cabins: cabins.map((cabinClass, index) => ({
        cabinClass,
        peakActive: reportCabins[index].peakActive,
        limitReachedAt: index === 1 ? time(7) : undefined,
        prices: series(chartModes[0].series[index].values),
        sales: series(chartModes[1].series[index].values),
      })),
      revenue: series(chartModes[2].series[0].values),
    },
  }
}
