<script lang="ts">
  import ArrowRight from '@lucide/svelte/icons/arrow-right'
  import ChevronDown from '@lucide/svelte/icons/chevron-down'
  import {
    audiences,
    fixedCost,
    reportCabins,
    revenue,
  } from '../report-preview'
  import { cabins } from '../settings'
  import ReportChart from './ReportChart.svelte'
  import SimulationCabin from './SimulationCabin.svelte'
  import '../../report.css'

  let segment = $state(0)
  const audience = $derived(audiences[segment])
  const sum = (values: readonly number[]) =>
    values.reduce((total, value) => total + value, 0)
  const groups = $derived(
    audience.preferences.map(
      ([economy, business, price, unavailable, flown]) => ({
        total: economy + business + price + unavailable,
        bought: economy + business,
        flown,
      }),
    ),
  )
  const counts = $derived(
    ['total', 'bought', 'flown'].map((key) =>
      sum(groups.map((group) => group[key as keyof typeof group])),
    ),
  )
  const number = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 })
  const money = (value: number) => `${number.format(value === 0 ? 0 : value)} ₽`
  const percent = (value: number, total: number) =>
    total ? `${number.format((value / total) * 100)}%` : '—'
  const barWidth = (value: number, total: number) =>
    `${total ? (value / total) * 100 : 0}%`
  type ReportCabin = (typeof reportCabins)[number]
  const total = (column: (cabin: ReportCabin) => number) =>
    sum(reportCabins.map(column))
  const gross = total((c) => c.gross)
  const profit = total((c) => revenue(c) - c.costs) - fixedCost
  const moneyRows = [
    {
      name: 'Возвраты стоимости билетов',
      value: (c: (typeof reportCabins)[number]) => -c.refunds - c.deniedRefunds,
    },
    {
      name: 'Компенсации',
      value: (c: (typeof reportCabins)[number]) => -c.compensation,
    },
    {
      name: 'Расходы на пассажиров',
      value: (c: (typeof reportCabins)[number]) => -c.costs,
    },
  ]
  const activeCabins = reportCabins.filter((cabin) => cabin.seats > 0)
  const outcomes = [
    { label: 'Купили эконом', color: '#356d60' },
    { label: 'Купили бизнес', color: '#854d8c' },
    { label: 'Цена выше бюджета', color: '#ac6346' },
    { label: 'Лимиты продаж исчерпаны', color: '#837d71' },
  ]
  const expenseItems = [
    { name: 'Постоянные расходы', amount: fixedCost, color: '#8b6554' },
    {
      name: 'Обслуживание пассажиров',
      amount: total((c) => c.costs),
      color: '#647a68',
    },
    {
      name: 'Возвраты стоимости билетов',
      amount: total((c) => c.refunds + c.deniedRefunds),
      color: '#bd845f',
    },
    {
      name: 'Компенсации',
      amount: total((c) => c.compensation),
      color: '#8e628e',
    },
  ]
  const expenseTotal = sum(expenseItems.map((item) => item.amount))
  let angle = 0
  const ring = `conic-gradient(${expenseItems
    .map(({ amount, color }) => {
      const start = angle
      angle += (amount / expenseTotal) * 360
      return `${color} ${start}deg ${angle}deg`
    })
    .join(', ')})`
  const seatStates = reportCabins.map((c) => ({
    capacity: c.seats,
    salesLimit: c.limit,
    activeTickets: c.flown,
    checkedIn: c.flown,
    deniedBoarding: c.denied,
    noShows: c.noShows,
    lastOfferedPrice: null,
  }))
  const seats = reportCabins.flatMap((cabin, index) => {
    const width = index === 0 ? 6 : 4
    return Array.from({ length: cabin.seats }, (_, seat) => ({
      seatId: `${cabin.key}-${seat}`,
      seatNumber: `${Math.floor(seat / width) + (index === 0 ? 4 : 1)}${'ABCDEF'[seat % width]}`,
      cabinClass: cabins[index],
      occupied: seat < cabin.flown,
    }))
  })
</script>

<div class="run-report">
  <header class="report-hero">
    <div class="report-meta">
      <span class="report-route">LED <ArrowRight size={15} /> SVO</span>
      <span>12 декабря 2026 · 18:00 МСК</span>
      <span class="report-demo">Демонстрационные данные</span>
    </div>
    <h2>Итог рейса</h2>
    <div class="report-profit">
      <span>Прибыль рейса</span><strong>{money(profit)}</strong>
      <small>Рентабельность продаж {percent(profit, gross)}</small>
    </div>
    <div class="report-class-grid" class:single={activeCabins.length === 1}>
      {#each activeCabins as cabin (cabin.key)}
        <section
          class="report-class-summary {cabin.key}"
          aria-label={cabin.name}
        >
          <h3>{cabin.name}</h3>
          <dl>
            <div>
              <dt>Продано билетов</dt>
              <dd>{cabin.sold}</dd>
            </div>
            <div>
              <dt>Заполненность</dt>
              <dd>{percent(cabin.flown, cabin.seats)}</dd>
              <small>{cabin.flown} из {cabin.seats} мест</small>
            </div>
            <div>
              <dt>Отказы в посадке</dt>
              <dd>{cabin.denied}</dd>
            </div>
          </dl>
        </section>
      {/each}
    </div>
  </header>

  <section class="report-panel" aria-labelledby="report-audience">
    <div class="report-section-heading">
      <h3 id="report-audience">Аудитория и конверсия</h3>
      <div class="report-switches" role="group" aria-label="Цель поездки">
        {#each audiences as item, index (item.name)}
          <button
            type="button"
            aria-pressed={segment === index}
            onclick={() => (segment = index)}>{item.name}</button
          >
        {/each}
      </div>
    </div>
    <div class="report-audience-grid">
      <div class="report-funnel">
        {#each ['Потенциальные покупатели', 'Купили билет', 'Улетели'] as stage, index (stage)}
          <div class="report-funnel-row">
            <div class="report-funnel-label">
              <span>{stage}</span><strong
                >{counts[index]}
                <small>{percent(counts[index], counts[0])} от всех</small
                ></strong
              >
            </div>
            <div class="report-funnel-track" aria-hidden="true">
              <i style:width={barWidth(counts[index], counts[0])}></i>
            </div>
            {#if index === 1}<small
                >{counts[0] - counts[1]} не купили билет</small
              >{/if}
            {#if index === 2}<small
                >{counts[1] - counts[2]} купили билет и не улетели</small
              >{/if}
          </div>
        {/each}
      </div>
      <div class="report-preferences">
        {#each groups as group, index (index)}
          <div class="report-cohort {reportCabins[index].key}">
            <h4>{index === 0 ? 'Хотели эконом' : 'Хотели бизнес'}</h4>
            <strong>{percent(group.bought, group.total)}</strong>
            <span>{group.bought} из {group.total} купили</span>
            <small>{group.flown} улетели</small>
          </div>
        {/each}
      </div>
    </div>
    <div class="report-segment-share">
      {#each audiences.slice(1) as item (item.name)}
        {@const count = sum(item.arrivals)}
        <span
          >{item.name}
          <strong>{count} · {percent(count, sum(audiences[0].arrivals))}</strong
          ></span
        >
      {/each}
    </div>
    <details class="report-details">
      <summary
        >Какой класс купили и почему ушли <ChevronDown size={16} /></summary
      >
      <div class="report-class-grid report-outcomes">
        {#each groups as group, cabin (cabin)}
          <div class="report-breakdown">
            <h4 class={reportCabins[cabin].key}>
              {cabin === 0 ? 'Хотели эконом' : 'Хотели бизнес'}
              <small>{group.total} чел.</small>
            </h4>
            <div class="report-stack" aria-hidden="true">
              {#each outcomes as outcome, index (outcome.label)}
                <i
                  style:background={outcome.color}
                  style:width={barWidth(
                    audience.preferences[cabin][index],
                    group.total,
                  )}
                ></i>
              {/each}
            </div>
            <ul>
              {#each outcomes as outcome, index (outcome.label)}
                <li>
                  <i style:background={outcome.color}></i><span
                    >{outcome.label}</span
                  ><strong>{audience.preferences[cabin][index]}</strong>
                </li>
              {/each}
            </ul>
          </div>
        {/each}
      </div>
    </details>
    <details class="report-details">
      <summary>Бюджет и время прихода <ChevronDown size={16} /></summary>
      <div class="report-profile">
        <div>
          <h4>Медианный бюджет</h4>
          {#each reportCabins as cabin, index (cabin.key)}
            <div class="report-profile-row">
              <span class={cabin.key}>{cabin.name}</span><strong
                >{money(audience.budgets[index])}</strong
              >
            </div>
          {/each}
        </div>
        <div>
          <h4>Когда пришли до вылета</h4>
          <div class="report-histogram">
            {#each ['14 дней и раньше', 'От 3 до 14 дней', 'Меньше 3 дней'] as label, index (label)}
              <div>
                <div class="report-bin">
                  <i
                    style:height={barWidth(
                      audience.arrivals[index],
                      Math.max(...audiences[0].arrivals),
                    )}><strong>{audience.arrivals[index]}</strong></i
                  >
                </div>
                <span>{label}</span>
              </div>
            {/each}
          </div>
        </div>
      </div>
    </details>
  </section>

  <section class="report-panel">
    <div class="report-section-heading"><h3>Продажи и перевозка</h3></div>
    <div class="report-preferences">
      {#each reportCabins as cabin (cabin.key)}
        <div class="report-cohort {cabin.key}">
          <h4>{cabin.name}</h4>
          <strong>{percent(cabin.flown, cabin.seats)}</strong>
          <div class="report-track">
            <i style:width={barWidth(cabin.flown, cabin.seats)}></i>
          </div>
          <small
            >{cabin.flown} из {cabin.seats} мест · лимит продаж {cabin.limit}</small
          >
        </div>
      {/each}
    </div>
    <table class="report-table">
      <thead
        ><tr
          ><th scope="col">Показатель</th><th scope="col" class="economy"
            >Эконом</th
          ><th scope="col" class="business">Бизнес</th></tr
        ></thead
      >
      <tbody>
        {#each [{ label: 'Продано билетов', key: 'sold' }, { label: 'Средняя цена продажи', key: 'gross' }, { label: 'Добровольные возвраты', key: 'returns' }, { label: 'Неявки', key: 'noShows' }, { label: 'Отказы в посадке', key: 'denied' }] as row (row.key)}
          {@const key = row.key as
            'sold' | 'gross' | 'returns' | 'noShows' | 'denied'}
          <tr
            ><th scope="row">{row.label}</th
            >{#each reportCabins as cabin (cabin.key)}<td
                >{key === 'gross'
                  ? money(cabin.gross / cabin.sold)
                  : cabin[key]}</td
              >{/each}</tr
          >
        {/each}
      </tbody>
    </table>
    <details class="report-details">
      <summary>Показать итоговую рассадку <ChevronDown size={16} /></summary>
      <SimulationCabin
        {seats}
        classes={{ ECONOMY: seatStates[0], BUSINESS: seatStates[1] }}
      />
    </details>
  </section>

  <section class="report-panel">
    <div class="report-section-heading"><h3>Из чего сложилась прибыль</h3></div>
    <div class="report-finance-grid">
      <div class="report-donut" style:background={ring}>
        <div>
          <span>Расходы и выплаты</span><strong>{money(expenseTotal)}</strong>
        </div>
      </div>
      <div class="report-breakdown">
        <ul>
          {#each expenseItems as item (item.name)}
            <li>
              <i style:background={item.color}></i><span>{item.name}</span
              ><strong>{money(item.amount)}</strong>
            </li>
          {/each}
        </ul>
      </div>
    </div>
    <dl class="report-equation">
      <div>
        <dt>Выручка от продажи билетов</dt>
        <dd>{money(gross)}</dd>
      </div>
      <div>
        <dt>Расходы и выплаты</dt>
        <dd>−{money(expenseTotal)}</dd>
      </div>
      <div>
        <dt>Прибыль рейса</dt>
        <dd>{money(profit)}</dd>
      </div>
    </dl>
    <details class="report-details">
      <summary>Финансы по классам <ChevronDown size={16} /></summary>
      <div
        class="report-class-grid report-finance-cabins"
        class:single={activeCabins.length === 1}
      >
        {#each activeCabins as cabin (cabin.key)}
          {@const contribution = revenue(cabin) - cabin.costs}
          <div class="report-breakdown {cabin.key}">
            <h4>{cabin.name}</h4>
            <div class="report-class-revenue">
              <span>Выручка от билетов</span><strong
                >{money(cabin.gross)}</strong
              >
            </div>
            <ul>
              {#each moneyRows as row (row.name)}
                <li>
                  <span>{row.name}</span><strong
                    >{money(row.value(cabin))}</strong
                  >
                </li>
              {/each}
            </ul>
            {#if cabin.refunds || cabin.deniedRefunds}
              <p class="report-refund-note">
                {#if cabin.refunds}Добровольные возвраты {money(
                    cabin.refunds,
                  )}{/if}
                {#if cabin.refunds && cabin.deniedRefunds}
                  ·
                {/if}
                {#if cabin.deniedRefunds}Возврат цены при отказе в посадке {money(
                    cabin.deniedRefunds,
                  )}{/if}
              </p>
            {/if}
            <div class="report-class-result">
              <span>Остаток после выплат и обслуживания</span>
              <strong>{money(contribution)}</strong>
            </div>
          </div>
        {/each}
      </div>
      <p class="report-finance-note">
        Сумма остатков по классам за вычетом постоянных расходов рейса даёт
        итоговую прибыль.
      </p>
    </details>
  </section>
  <ReportChart />
</div>
