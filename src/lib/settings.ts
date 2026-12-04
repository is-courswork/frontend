export const cabins = ['ECONOMY', 'BUSINESS'] as const
export type Cabin = (typeof cabins)[number]
export const cabinNames = { ECONOMY: 'Эконом', BUSINESS: 'Бизнес' }

export type Airport = {
  iataCode: string
  city: string
  name: string
  country: string
}
export type Values = Record<string, string>
export type Field = {
  key: string
  label: string
  kind: 'integer' | 'decimal' | 'date' | 'seed'
  unit?: string
  hint?: string
}
export const seatField = (cabin: Cabin): Field => ({
  key: 'flight.seats.' + cabin,
  label: cabin === 'ECONOMY' ? 'Мест в экономе' : 'Мест в бизнесе',
  kind: 'integer',
})
export const dates: Field[] = [
  { key: 'timing.sales_start', label: 'Начало продаж', kind: 'date' },
  { key: 'timing.departure', label: 'Вылет', kind: 'date' },
]
export const intervals: Field[] = [
  {
    key: 'timing.check_in_start',
    label: 'Открытие регистрации',
    kind: 'integer',
    unit: 'мин до вылета',
  },
  {
    key: 'timing.check_in_end',
    label: 'Закрытие регистрации',
    kind: 'integer',
    unit: 'мин до вылета',
  },
  {
    key: 'timing.refund_end',
    label: 'Окончание возвратов',
    kind: 'integer',
    unit: 'мин до вылета',
  },
]
export const general: Field[] = [
  {
    key: 'costs.fixed_flight_cost',
    label: 'Постоянные расходы на рейс',
    kind: 'decimal',
    unit: '₽',
  },
  {
    key: 'simulation.demand_multiplier',
    label: 'Множитель спроса',
    kind: 'decimal',
  },
  {
    key: 'simulation.seed',
    label: 'Seed',
    kind: 'seed',
  },
]
export function cabinFields(cabin: Cabin) {
  const price = 'pricing.' + cabin + '.'
  const over = 'overbooking.' + cabin + '.'
  const base: Field = {
    key: price + 'base_price',
    label: 'Базовая цена',
    kind: 'decimal',
    unit: '₽',
  }
  const dynamic: Field[] = [
    {
      key: price + 'min_price',
      label: 'Минимальная цена',
      kind: 'decimal',
      unit: '₽',
    },
    {
      key: price + 'max_price',
      label: 'Максимальная цена',
      kind: 'decimal',
      unit: '₽',
    },
    {
      key: price + 'load_weight',
      label: 'Вес загрузки',
      kind: 'decimal',
      hint: 'Влияние заполненности рейса на цену.',
    },
    {
      key: price + 'time_weight',
      label: 'Вес времени',
      kind: 'decimal',
      hint: 'Влияние времени до вылета на цену.',
    },
  ]
  const extra: Field[] = [
    {
      key: over + 'extra_seats',
      label: 'Дополнительные билеты',
      kind: 'integer',
    },
    {
      key: over + 'compensation',
      label: 'Компенсация',
      kind: 'decimal',
      unit: '₽',
      hint: 'Выплата при отказе в посадке сверх возврата цены билета.',
    },
  ]
  const cost: Field = {
    key: 'costs.per_passenger_cost.' + cabin,
    label: 'Расходы на перевезённого пассажира',
    kind: 'decimal',
    unit: '₽',
  }
  return {
    base,
    dynamic,
    extra,
    cost,
    dynamicKey: price + 'dynamic_enabled',
    overKey: over + 'enabled',
  }
}
export function generateSeed() {
  return String(crypto.getRandomValues(new Uint32Array(1))[0])
}
export function initialValues(): Values {
  return {
    'simulation.seed': generateSeed(),
    'simulation.demand_multiplier': '1',
  }
}
export function seatCount(value = '') {
  return /^\d+$/.test(value) && Number(value) <= 2147483647
    ? Number(value)
    : null
}
export function dateUtc(value = '') {
  const iso = value + 'Z'
  return value && Number.isFinite(Date.parse(iso))
    ? new Date(iso).toISOString()
    : ''
}
export function decimal(value: string) {
  const [whole, fraction] = value.trim().replace(',', '.').split('.')
  return whole.replace(/^0+(?=\d)/, '') + (fraction ? '.' + fraction : '')
}
function compareDecimal(a: string, b: string) {
  const [ai, af = ''] = decimal(a).split('.')
  const [bi, bf = ''] = decimal(b).split('.')
  const width = Math.max(af.length, bf.length)
  return BigInt(ai + af.padEnd(width, '0')) > BigInt(bi + bf.padEnd(width, '0'))
}
export const routeKeys = [
  'flight.departure_airport',
  'flight.arrival_airport',
] as const

export function validate(values: Values) {
  const errors: Values = {}
  for (const key of routeKeys)
    if (!values[key]) errors[key] = 'Выберите аэропорт.'
  if (values[routeKeys[0]] && values[routeKeys[0]] === values[routeKeys[1]]) {
    errors[routeKeys[1]] = 'Аэропорты вылета и прилёта должны различаться.'
  }
  const fields = [...cabins.map(seatField), ...dates, ...intervals]
  for (const cabin of cabins) {
    if (!seatCount(values[seatField(cabin).key])) continue
    const f = cabinFields(cabin)
    fields.push(f.base)
    if (values[f.dynamicKey] === 'true') fields.push(...f.dynamic)
    if (values[f.overKey] === 'true') fields.push(...f.extra)
    fields.push(f.cost)
  }
  fields.push(...general)
  for (const { key, kind } of fields) {
    const value = values[key]?.trim() ?? ''
    if (!value) errors[key] = 'Заполните поле.'
    else if (kind === 'integer' && seatCount(value) === null)
      errors[key] = 'Введите целое число от 0 до 2 147 483 647.'
    else if (kind === 'decimal' && !/^\d+([.,]\d+)?$/.test(value))
      errors[key] = 'Введите неотрицательное число.'
    else if (kind === 'date' && !dateUtc(value))
      errors[key] = 'Укажите дату и время.'
    else if (
      kind === 'seed' &&
      (!/^-?\d+$/.test(value) ||
        BigInt(value) < -(2n ** 63n) ||
        BigInt(value) >= 2n ** 63n)
    ) {
      errors[key] = 'Введите целое число в диапазоне от −2⁶³ до 2⁶³−1.'
    }
  }
  const [sales, departure] = dates.map(({ key }) => dateUtc(values[key]))
  const minutesUntilDeparture =
    (Date.parse(departure) - Date.parse(sales)) / 60000
  const [open, close, refund] = intervals.map(({ key }) => key)
  if (!errors[open] && minutesUntilDeparture <= Number(values[open]))
    errors[dates[0].key] =
      'Начало продаж должно быть раньше открытия регистрации.'
  if (
    !errors[refund] &&
    !errors[close] &&
    Number(values[refund]) < Number(values[close])
  )
    errors[refund] =
      'Возвраты должны закончиться не позднее закрытия регистрации.'
  if (!errors[refund] && minutesUntilDeparture < Number(values[refund]))
    errors[refund] = 'Возвраты не могут закончиться раньше начала продаж.'
  if (
    !errors[open] &&
    !errors[close] &&
    Number(values[open]) <= Number(values[close])
  ) {
    errors[open] = 'Регистрация должна открываться раньше, чем закрывается.'
  }
  for (const cabin of cabins) {
    const f = cabinFields(cabin)
    if (
      !seatCount(values[seatField(cabin).key]) ||
      values[f.dynamicKey] !== 'true'
    )
      continue
    const [min, max] = f.dynamic.map(({ key }) => key)
    const base = f.base.key
    if (
      !errors[min] &&
      !errors[base] &&
      compareDecimal(values[min], values[base])
    )
      errors[min] = 'Минимальная цена не может превышать базовую.'
    if (
      !errors[max] &&
      !errors[base] &&
      compareDecimal(values[base], values[max])
    )
      errors[max] = 'Максимальная цена должна быть не ниже базовой.'
  }
  return errors
}

function expandNumber(token: string): string {
  const match = /^(\d+)(?:\.(\d+))?[eE]([+-]?\d+)$/.exec(token)
  if (!match) return token
  const whole = match[1]
  const digits = whole + (match[2] ?? '')
  const point = whole.length + Number(match[3])
  if (point <= 0) return '0.' + '0'.repeat(-point) + digits
  if (point >= digits.length) return digits.padEnd(point, '0')
  return digits.slice(0, point) + '.' + digits.slice(point)
}

// Preserve decimal and int64 tokens as strings for editing.
export function readSettings(source: string, root?: string): Values {
  const values: Values = {}
  const data = JSON.parse(
    source.replace(
      /"(?:[^"\\]|\\.)*"|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g,
      (token) =>
        token.startsWith('"') ? token : JSON.stringify(expandNumber(token)),
    ),
  ) as Record<string, unknown>
  function flatten(record: Record<string, unknown>, prefix = '') {
    for (const [key, value] of Object.entries(record)) {
      const field = prefix + key
      if (key === 'runId' || value == null) continue
      if (typeof value === 'object') {
        flatten(value as Record<string, unknown>, field + '.')
      } else if (dates.some(({ key }) => key === field)) {
        const time = Date.parse(String(value))
        if (Number.isFinite(time)) {
          values[field] = new Date(time)
            .toISOString()
            .replace(/:00\.000Z$|Z$/g, '')
            .replace(/\.000$/, '')
        }
      } else {
        values[field] = String(value)
      }
    }
  }
  flatten(root ? (data[root] as Record<string, unknown>) : data)
  return values
}

export function settingsBody(values: Values) {
  type JsonObject = { [key: string]: JsonObject | string }
  const data: JsonObject = {
    pricing: {},
    overbooking: {},
    costs: { per_passenger_cost: {} },
  }
  function put(path: string, jsonToken: string) {
    const keys = path.split('.')
    const last = keys.pop()!
    let node = data
    for (const key of keys) node = (node[key] ??= {}) as JsonObject
    node[last] = jsonToken
  }
  const fields = [...dates, ...intervals, ...general, ...cabins.map(seatField)]
  for (const key of routeKeys) put(key, JSON.stringify(values[key]))
  for (const cabin of cabins) {
    if (!seatCount(values[seatField(cabin).key])) continue
    const f = cabinFields(cabin)
    const dynamic = values[f.dynamicKey] === 'true'
    const over = values[f.overKey] === 'true'
    put(f.dynamicKey, String(dynamic))
    put(f.overKey, String(over))
    fields.push(f.base, f.cost)
    if (dynamic) fields.push(...f.dynamic)
    if (over) fields.push(...f.extra)
  }
  for (const { key, kind } of fields) {
    const value = values[key]
    put(
      key,
      kind === 'date'
        ? JSON.stringify(dateUtc(value))
        : kind === 'decimal'
          ? decimal(value)
          : BigInt(value).toString(),
    )
  }
  function encode(node: JsonObject): string {
    return (
      '{' +
      Object.entries(node)
        .map(
          ([key, value]) =>
            JSON.stringify(key) +
            ':' +
            (typeof value === 'string' ? value : encode(value)),
        )
        .join(',') +
      '}'
    )
  }
  return encode(data)
}
