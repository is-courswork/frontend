<script lang="ts">
  import ArrowRight from '@lucide/svelte/icons/arrow-right'
  import ChevronDown from '@lucide/svelte/icons/chevron-down'
  import {
    cabinMetrics,
    money,
    percent,
    reportAudiences,
    reportDate,
    share as barWidth,
    sum,
    type Report,
  } from '../report'
  import type { Snapshot } from '../simulation'
  import ReportChart from './ReportChart.svelte'
  import SimulationCabin from './SimulationCabin.svelte'
  import '../../report.css'

  let { report, demo = false }: { report: Report; demo?: boolean } = $props()
  let segment = $state(0)
  const analytics = $derived(
    report.analytics?.version === 1 ? report.analytics : null,
  )
  const audiences = $derived(analytics ? reportAudiences(analytics) : [])
  const audience = $derived(audiences[segment])
  const groups = $derived(
    (audience?.preferences ?? []).map(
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
  const summary = $derived(report.summary.total)
  const gross = $derived(summary.gross_sales)
  const profit = $derived(summary.profit)
  const activeCabins = $derived(cabinMetrics(report))
  const moneyRows = [
    {
      name: 'Возвраты стоимости билетов',
      value: (c: (typeof activeCabins)[number]) => -c.refundTotal,
    },
    {
      name: 'Компенсации',
      value: (c: (typeof activeCabins)[number]) => -c.compensation,
    },
    {
      name: 'Расходы на пассажиров',
      value: (c: (typeof activeCabins)[number]) => -c.costs,
    },
  ]
  const outcomes = [
    { label: 'Купили эконом', color: '#356d60' },
    { label: 'Купили бизнес', color: '#854d8c' },
    { label: 'Цена выше бюджета', color: '#ac6346' },
    { label: 'Лимиты продаж исчерпаны', color: '#837d71' },
  ]
  const expenseItems = $derived([
    {
      name: 'Постоянные расходы',
      amount: summary.fixed_flight_cost,
      color: '#8b6554',
    },
    {
      name: 'Обслуживание пассажиров',
      amount: summary.passenger_costs,
      color: '#647a68',
    },
    {
      name: 'Возвраты стоимости билетов',
      amount: summary.ticket_refund_amount,
      color: '#bd845f',
    },
    { name: 'Компенсации', amount: summary.compensations, color: '#8e628e' },
  ])
  const expenseTotal = $derived(sum(expenseItems.map((item) => item.amount)))
  const ring = $derived.by(() => {
    if (!expenseTotal) return '#e7e1d6'
    let angle = 0
    return `conic-gradient(${expenseItems
      .map(({ amount, color }) => {
        const start = angle
        angle += (amount / expenseTotal) * 360
        return `${color} ${start}deg ${angle}deg`
      })
      .join(', ')})`
  })
  const seatStates = $derived.by(() => {
    const classes: Snapshot['classes'] = { ECONOMY: null, BUSINESS: null }
    for (const cabin of activeCabins) {
      classes[cabin.key === 'economy' ? 'ECONOMY' : 'BUSINESS'] = {
        capacity: cabin.seats,
        salesLimit: cabin.limit,
        activeTickets: cabin.flown,
        checkedIn: cabin.flown,
        deniedBoarding: cabin.denied,
        noShows: cabin.noShows,
        lastOfferedPrice: null,
      }
    }
    return classes
  })
</script>

<div class="run-report">
  <header class="report-hero">
    <div class="report-meta">
      <span class="report-route"
        >{report.config['flight.departure_airport']}
        <ArrowRight size={15} />
        {report.config['flight.arrival_airport']}</span
      >
      <span>{reportDate(report.config['timing.departure'] + 'Z')}</span>
      {#if demo}<span class="report-demo">Демонстрационные данные</span>{/if}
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

  {#if audience}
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
            <div class="report-cohort {index === 0 ? 'economy' : 'business'}">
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
            <strong
              >{count} · {percent(count, sum(audiences[0].arrivals))}</strong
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
              <h4 class={cabin === 0 ? 'economy' : 'business'}>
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
            {#each ['Эконом', 'Бизнес'] as name, index (name)}
              {@const budget = audience.budgets[index]}
              <div class="report-profile-row">
                <span class={index === 0 ? 'economy' : 'business'}>{name}</span
                ><strong>{budget == null ? '—' : money(budget)}</strong>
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
  {:else}
    <section class="report-panel">
      <h3>Аудитория и конверсия</h3>
      <p class="report-finance-note">
        Для этого прогона данные об аудитории и динамике не собирались.
      </p>
    </section>
  {/if}
  <section class="report-panel">
    <div class="report-section-heading"><h3>Продажи и перевозка</h3></div>
    <div class="report-preferences">
      {#each activeCabins as cabin (cabin.key)}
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
          ><th scope="col">Показатель</th
          >{#each activeCabins as cabin (cabin.key)}<th
              scope="col"
              class={cabin.key}>{cabin.name}</th
            >{/each}</tr
        ></thead
      >
      <tbody>
        {#each [{ label: 'Продано билетов', key: 'sold' }, { label: 'Средняя цена продажи', key: 'gross' }, { label: 'Добровольные возвраты', key: 'returns' }, { label: 'Неявки', key: 'noShows' }, { label: 'Отказы в посадке', key: 'denied' }] as row (row.key)}
          {@const key = row.key as
            'sold' | 'gross' | 'returns' | 'noShows' | 'denied'}
          <tr
            ><th scope="row">{row.label}</th
            >{#each activeCabins as cabin (cabin.key)}<td
                >{key === 'gross'
                  ? cabin.averagePrice == null
                    ? '—'
                    : money(cabin.averagePrice)
                  : cabin[key]}</td
              >{/each}</tr
          >
        {/each}
      </tbody>
    </table>
    <details class="report-details">
      <summary>Показать итоговую рассадку <ChevronDown size={16} /></summary>
      <SimulationCabin seats={report.seats} classes={seatStates} />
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
          {@const contribution =
            cabin.gross - cabin.refundTotal - cabin.compensation - cabin.costs}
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
  {#if analytics}<ReportChart {analytics} cabins={activeCabins} />{/if}
</div>
