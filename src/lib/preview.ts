import { readSettings, settingsBody, type Values } from './settings'
import { ApiError, type Run, type RunInput, type api } from './api'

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

export const previewApi: typeof api = {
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
    return structuredClone(run)
  },
  async delete(id: string) {
    find(id)
    settings.delete(id)
    runs = runs.filter((item) => item.id !== id)
  },
}
