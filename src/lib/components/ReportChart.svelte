<script lang="ts">
  import {
    cabinColors,
    reportDate,
    reportNumber,
    money,
    type Analytics,
    type ReportCabin,
    type ReportPoint,
  } from '../report'
  import { cabinNames } from '../settings'

  let { analytics, cabins }: { analytics: Analytics; cabins: ReportCabin[] } =
    $props()
  const labels = ['Цена билета', 'Продажи', 'Выручка после выплат']
  let mode = $state(0)
  let position = $state(0)
  let hidden = $state<string[]>([])
  let canvas: HTMLCanvasElement = $state()!
  let width = $state(0)
  const height = 220
  const top = 14
  const bottom = height - 23
  const left = 64
  const rightInset = 13
  const format = (value: number) =>
    mode === 1 ? `${reportNumber.format(value)} бил.` : money(value)
  const parse = (points: ReportPoint[]) =>
    points.map(({ at, value }) => ({
      at: Date.parse(at),
      value: value ?? null,
    }))
  const series = $derived(
    mode === 2
      ? [{ name: 'Рейс', color: '#9e5534', values: parse(analytics.revenue) }]
      : analytics.cabins.map((series) => ({
          name: cabinNames[series.cabinClass],
          color: cabinColors[series.cabinClass],
          values: parse(mode === 0 ? series.prices : series.sales),
        })),
  )
  const selected = $derived(
    series.filter((item) => !hidden.includes(item.name)),
  )
  const times = $derived(
    [
      ...new Set(
        series.flatMap((item) => item.values.map((point) => point.at)),
      ),
    ].sort((a, b) => a - b),
  )
  const first = $derived(times[0])
  const last = $derived(times.length - 1)
  const span = $derived(Math.max(1, times[last] - first))
  const time = $derived(times[position])
  const x = (at: number) =>
    left + ((at - first) / span) * (width - left - rightInset)
  const dateLabel = new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  })

  function select(index: number) {
    mode = index
    hidden = []
    position = 0
  }

  function toggle(name: string) {
    if (hidden.includes(name)) hidden = hidden.filter((item) => item !== name)
    else if (selected.length > 1) hidden = [...hidden, name]
  }

  function lowerBound<T>(
    points: T[],
    target: number,
    timeOf: (point: T) => number,
  ) {
    let low = 0
    let high = points.length
    while (low < high) {
      const middle = Math.floor((low + high) / 2)
      if (timeOf(points[middle]) < target) low = middle + 1
      else high = middle
    }
    return low
  }

  function valueAt(points: { at: number; value: number | null }[]) {
    const index = lowerBound(points, time + 1, (point) => point.at) - 1
    return points[index]?.value ?? null
  }

  function inspect(event: PointerEvent | MouseEvent) {
    const bounds = canvas.getBoundingClientRect()
    const target =
      first +
      ((event.clientX - bounds.left - left) / (width - left - rightInset)) *
        span
    const index = Math.min(
      last,
      lowerBound(times, target, (at) => at),
    )
    position =
      index > 0 &&
      Math.abs(times[index - 1] - target) < Math.abs(times[index] - target)
        ? index - 1
        : index
  }

  function navigate(event: KeyboardEvent) {
    const next = {
      ArrowLeft: position - 1,
      ArrowRight: position + 1,
      Home: 0,
      End: last,
    }[event.key]
    if (next === undefined) return
    event.preventDefault()
    position = Math.max(0, Math.min(last, next))
  }

  const scale = $derived.by(() => {
    let minimum = 0
    let maximum = 0
    for (const item of series)
      for (const { value } of item.values) {
        if (value !== null) {
          minimum = Math.min(minimum, value)
          maximum = Math.max(maximum, value)
        }
      }
    const magnitude =
      10 ** Math.floor(Math.log10(Math.max(1, maximum - minimum) / 4))
    const step = Math.max(
      1,
      Math.ceil((maximum - minimum) / 4 / magnitude) * magnitude,
    )
    const low = Math.floor(minimum / step) * step
    return {
      low,
      high: Math.max(low + step, Math.ceil(maximum / step) * step),
      step,
    }
  })
  const y = (value: number) =>
    bottom - ((value - scale.low) / (scale.high - scale.low)) * (bottom - top)

  $effect(() => {
    const ctx = canvas?.getContext('2d')
    if (!ctx || width < 100 || !times.length) return
    const ratio = window.devicePixelRatio || 1
    canvas.width = width * ratio
    canvas.height = height * ratio
    ctx.scale(ratio, ratio)
    const right = width - rightInset
    ctx.font = '11px Arial'
    ctx.textAlign = 'right'
    ctx.textBaseline = 'middle'
    ctx.lineWidth = 1
    for (let value = scale.low; value <= scale.high; value += scale.step) {
      ctx.strokeStyle = '#e6e1d7'
      ctx.beginPath()
      ctx.moveTo(left, y(value))
      ctx.lineTo(right, y(value))
      ctx.stroke()
      ctx.fillStyle = '#6e6961'
      ctx.fillText(reportNumber.format(value), left - 8, y(value), left - 10)
    }
    ctx.textAlign = 'left'
    ctx.fillText(dateLabel.format(first), left, bottom + 15)
    ctx.textAlign = 'right'
    ctx.fillText(dateLabel.format(times[last]), right, bottom + 15)
    for (const item of selected) {
      ctx.strokeStyle = item.color
      ctx.lineWidth = 2.5
      ctx.lineJoin = 'round'
      ctx.lineCap = 'round'
      if (item.name === 'Бизнес') ctx.setLineDash([6, 4])
      ctx.beginPath()
      let previous: (typeof item.values)[number] | null = null
      for (const point of item.values) {
        if (previous?.value != null && point.value != null) {
          const middle = (x(previous.at) + x(point.at)) / 2
          ctx.bezierCurveTo(
            middle,
            y(previous.value),
            middle,
            y(point.value),
            x(point.at),
            y(point.value),
          )
        } else if (point.value != null) ctx.moveTo(x(point.at), y(point.value))
        previous = point
      }
      ctx.stroke()
      ctx.setLineDash([])
    }
  })
</script>

<section class="report-panel" aria-label="Динамика прогона">
  <div class="report-section-heading">
    <h3>Динамика прогона</h3>
    <div class="report-switches" role="group" aria-label="Показатель графика">
      {#each labels as label, index (label)}
        <button
          type="button"
          aria-pressed={mode === index}
          onclick={() => select(index)}>{label}</button
        >
      {/each}
    </div>
  </div>
  {#if times.length}
    <div class="report-chart-readout">
      <strong>{reportDate(time)}</strong>
      {#each series as item (item.name)}
        <button
          type="button"
          style:--series={item.color}
          aria-pressed={!hidden.includes(item.name)}
          disabled={selected.length === 1 && !hidden.includes(item.name)}
          onclick={() => toggle(item.name)}><i></i>{item.name}</button
        >
      {/each}
    </div>
    <div class="report-plot" bind:clientWidth={width}>
      <canvas bind:this={canvas} aria-hidden="true"></canvas>
      <i
        class="report-plot-guide"
        aria-hidden="true"
        style:left={`${x(time)}px`}
      ></i>
      {#each selected as item (item.name)}
        {@const value = valueAt(item.values)}
        {#if value !== null}
          <i
            class="report-plot-dot"
            aria-hidden="true"
            style:left={`${x(time)}px`}
            style:top={`${y(value)}px`}
            style:background={item.color}
          ></i>
        {/if}
      {/each}
      <button
        class="report-plot-hit"
        type="button"
        aria-label="Выбрать момент на графике стрелками влево и вправо"
        onkeydown={navigate}
        onclick={(event) => {
          if (event.detail) inspect(event)
        }}
        onpointermove={(event) => {
          if (event.pointerType === 'mouse') inspect(event)
        }}
      ></button>
    </div>
    <div class="report-chart-values">
      {#each selected as item (item.name)}
        {@const value = valueAt(item.values)}
        <span
          >{item.name}
          <strong>{value === null ? 'Предложения нет' : format(value)}</strong
          ></span
        >
      {/each}
    </div>
  {/if}
  {#if mode === 0}
    <div class="report-price-change">
      {#each selected as item (item.name)}
        {@const start = item.values.find((point) => point.value != null)?.value}
        {@const end = item.values.findLast(
          (point) => point.value != null,
        )?.value}
        {#if start != null && end != null}
          {@const change = Math.round((end - start) * 100) / 100}
          <div style:--series={item.color}>
            <strong>{item.name}</strong><span
              >{money(start)} → {money(end)}</span
            ><b>{change > 0 ? '+' : ''}{money(change)}</b>
          </div>
        {/if}
      {/each}
      <small
        >От первой до последней доступной цены. После исчерпания лимита
        предложения по классу прекращаются.</small
      >
    </div>
  {:else if mode === 1}
    <div class="report-price-change" aria-label="Пик действующих билетов">
      {#each analytics.cabins as history (history.cabinClass)}
        {@const name = cabinNames[history.cabinClass]}
        {@const cabin = cabins.find((item) => item.name === name)}
        {#if cabin && !hidden.includes(name)}
          <div style:--series={cabinColors[history.cabinClass]}>
            <strong>{name}</strong><span>Пик действующих билетов</span><b
              >{history.peakActive} из {cabin.limit}</b
            >
            <small
              >{history.limitReachedAt
                ? `Лимит достигнут ${reportDate(history.limitReachedAt)}`
                : 'Лимит продаж не достигнут'}</small
            >
          </div>
        {/if}
      {/each}
    </div>
  {:else}
    <p class="report-finance-note">
      Продажи за вычетом возвратов стоимости билетов и компенсаций.
    </p>
  {/if}
</section>
