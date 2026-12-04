import { reportCabins, revenue } from './report-preview'

type CabinResult = {
  sold: number
  capacity: number
  flown: number
  denied: number
}
type Scenario = {
  id: string
  name: string
  profit: number
  audience: number
  economy: CabinResult
  business: CabinResult
  dynamicEconomy: boolean
  businessPrice: number
  businessExtra: number
  demand: number
}

export const scenarios: Scenario[] = [
  {
    id: 'preview-finished',
    name: 'Раннее бронирование',
    profit:
      reportCabins.reduce(
        (sum, cabin) => sum + revenue(cabin) - cabin.costs,
        0,
      ) - 250000,
    audience: 135,
    economy: { ...reportCabins[0], capacity: reportCabins[0].seats },
    business: { ...reportCabins[1], capacity: reportCabins[1].seats },
    dynamicEconomy: true,
    businessPrice: 10000,
    businessExtra: 3,
    demand: 1,
  },
  {
    id: 'preview-finished-fixed',
    name: 'Фиксированная цена',
    profit: 32150,
    audience: 135,
    economy: { sold: 61, capacity: 72, flown: 50, denied: 0 },
    business: { sold: 14, capacity: 12, flown: 11, denied: 0 },
    dynamicEconomy: false,
    businessPrice: 10000,
    businessExtra: 3,
    demand: 1,
  },
  {
    id: 'preview-finished-limited',
    name: 'Без овербукинга',
    profit: 44120,
    audience: 135,
    economy: { sold: 56, capacity: 72, flown: 44, denied: 0 },
    business: { sold: 12, capacity: 12, flown: 10, denied: 0 },
    dynamicEconomy: true,
    businessPrice: 10000,
    businessExtra: 0,
    demand: 1,
  },
  {
    id: 'preview-finished-demand',
    name: 'Высокий спрос',
    profit: 92360,
    audience: 189,
    economy: { sold: 72, capacity: 72, flown: 65, denied: 0 },
    business: { sold: 16, capacity: 12, flown: 12, denied: 1 },
    dynamicEconomy: true,
    businessPrice: 10000,
    businessExtra: 3,
    demand: 1.4,
  },
  {
    id: 'preview-finished-premium',
    name: 'Повышенный тариф бизнеса',
    profit: 58200,
    audience: 135,
    economy: { sold: 64, capacity: 72, flown: 52, denied: 0 },
    business: { sold: 11, capacity: 12, flown: 10, denied: 0 },
    dynamicEconomy: true,
    businessPrice: 12000,
    businessExtra: 3,
    demand: 1,
  },
]
