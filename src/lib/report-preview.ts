export const reportCabins = [
  {
    name: 'Эконом',
    key: 'economy',
    seats: 72,
    limit: 72,
    sold: 55,
    flown: 43,
    returns: 4,
    noShows: 8,
    denied: 0,
    gross: 297786.12,
    refunds: 21374.34,
    deniedRefunds: 0,
    compensation: 0,
    costs: 64500,
  },
  {
    name: 'Бизнес',
    key: 'business',
    seats: 12,
    limit: 15,
    sold: 15,
    flown: 12,
    returns: 0,
    noShows: 2,
    denied: 1,
    gross: 150000,
    refunds: 0,
    deniedRefunds: 10000,
    compensation: 15000,
    costs: 36000,
  },
] as const

const segments = [
  {
    name: 'Личные поездки',
    preferences: [
      [27, 1, 25, 4, 22],
      [8, 3, 10, 4, 8],
    ],
    budgets: [5600, 9600],
    arrivals: [19, 39, 24],
  },
  {
    name: 'Деловые поездки',
    preferences: [
      [15, 2, 8, 3, 15],
      [5, 9, 8, 3, 10],
    ],
    budgets: [7400, 12900],
    arrivals: [20, 23, 10],
  },
] as const

export const audiences = [
  {
    name: 'Все покупатели',
    preferences: reportCabins.map((_, cabin) =>
      segments[0].preferences[cabin].map(
        (value, index) => value + segments[1].preferences[cabin][index],
      ),
    ),
    budgets: [6350, 10800],
    arrivals: segments[0].arrivals.map(
      (value, index) => value + segments[1].arrivals[index],
    ),
  },
  ...segments,
]

export const fixedCost = 250000
export const revenue = (cabin: (typeof reportCabins)[number]) =>
  cabin.gross - cabin.refunds - cabin.deniedRefunds - cabin.compensation

export const chartModes = [
  {
    label: 'Цена билета',
    unit: '₽',
    series: [
      {
        name: 'Эконом',
        color: '#356d60',
        values: [4900, 4700, 4950, 5350, 5200, 5850, 5700, 6450, 6870, 6600],
      },
      {
        name: 'Бизнес',
        color: '#8d5391',
        values: [
          10000,
          10000,
          10000,
          10000,
          10000,
          10000,
          10000,
          10000,
          null,
          null,
        ],
      },
    ],
  },
  {
    label: 'Продажи',
    unit: 'бил.',
    series: [
      {
        name: 'Эконом',
        color: '#356d60',
        values: [0, 5, 11, 17, 26, 34, 39, 48, 52, 55],
      },
      {
        name: 'Бизнес',
        color: '#8d5391',
        values: [0, 1, 2, 4, 5, 7, 11, 15, 15, 15],
      },
    ],
  },
  {
    label: 'Выручка после выплат',
    unit: '₽',
    series: [
      {
        name: 'Рейс',
        color: '#9e5534',
        values: [
          0, 34000, 71500, 122500, 177000, 240000, 308000, 397000, 431000,
          426411.78, 401411.78,
        ],
      },
    ],
  },
]

export const dateLabels = [
  '20 нояб. · 11:00',
  '22 нояб. · 20:30',
  '25 нояб. · 06:00',
  '27 нояб. · 15:30',
  '30 нояб. · 01:00',
  '2 дек. · 10:30',
  '4 дек. · 20:00',
  '7 дек. · 05:30',
  '9 дек. · 15:00',
  '12 дек. · 16:00 · закрытие продаж',
  '12 дек. · 18:00 · вылет',
]
