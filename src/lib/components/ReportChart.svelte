<script lang="ts">
  import { chartModes, dateLabels, reportCabins } from '../report-preview'

  let modeIndex = $state(0)
  let position = $state(0)
  let hidden = $state<string[]>([])
  let canvas: HTMLCanvasElement = $state()!
  let width = $state(0)
  const height = 220
  const left = 52
  const rightInset = 14
  const hours = [0, 57.5, 115, 172.5, 230, 287.5, 345, 402.5, 460, 533, 535]
  const number = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 })
  const mode = $derived(chartModes[modeIndex])
  const last = $derived(mode.series[0].values.length - 1)
  const selected = $derived(
    mode.series.filter((series) => !hidden.includes(series.name)),
  )

  function select(index: number) {
    modeIndex = index
    hidden = []
    position = 0
  }

  function toggle(name: string) {
    if (hidden.includes(name)) hidden = hidden.filter((item) => item !== name)
    else if (selected.length > 1) hidden = [...hidden, name]
  }

  function inspect(event: PointerEvent | MouseEvent) {
    const bounds = canvas.getBoundingClientRect()
    const time =
      ((event.clientX - bounds.left - left) / (width - left - rightInset)) *
      hours[last]
    let closest = 0
    for (let index = 1; index <= last; index++) {
      if (Math.abs(hours[index] - time) < Math.abs(hours[closest] - time))
        closest = index
    }
    position = closest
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

  $effect(() => {
    const ctx = canvas?.getContext('2d')
    if (!ctx || width < 100) return
    const ratio = window.devicePixelRatio || 1
    canvas.width = width * ratio
    canvas.height = height * ratio
    ctx.scale(ratio, ratio)
    const right = width - rightInset
    const bottom = height - 23
    const top = 14
    const peak = [12000, 60, 480000][modeIndex]
    const x = (index: number) =>
      left + (hours[index] / hours[last]) * (right - left)
    const y = (value: number) => bottom - (value / peak) * (bottom - top)
    ctx.font = '11px Arial'
    ctx.textAlign = 'right'
    ctx.textBaseline = 'middle'
    ctx.lineWidth = 1
    for (let tick = 0; tick <= 4; tick++) {
      const value = (peak * tick) / 4
      ctx.strokeStyle = '#e6e1d7'
      ctx.beginPath()
      ctx.moveTo(left, y(value))
      ctx.lineTo(right, y(value))
      ctx.stroke()
      ctx.fillStyle = '#6e6961'
      ctx.fillText(number.format(value), left - 8, y(value))
    }
    ctx.textAlign = 'left'
    ctx.fillText('20 нояб.', left, bottom + 15)
    ctx.textAlign = 'right'
    ctx.fillText(
      modeIndex === 2 ? 'Вылет' : 'Закрытие продаж',
      right,
      bottom + 15,
    )
    ctx.strokeStyle = '#a49a8c'
    ctx.setLineDash([3, 4])
    ctx.beginPath()
    ctx.moveTo(x(position), top)
    ctx.lineTo(x(position), bottom)
    ctx.stroke()
    ctx.setLineDash([])
    for (const series of selected) {
      ctx.strokeStyle = series.color
      ctx.lineWidth = 2.5
      ctx.lineJoin = 'round'
      ctx.lineCap = 'round'
      if (series.name === 'Бизнес') ctx.setLineDash([6, 4])
      ctx.beginPath()
      let previous: number | null = null
      series.values.forEach((value, index) => {
        if (previous !== null && value !== null) {
          const middle = (x(index - 1) + x(index)) / 2
          ctx.bezierCurveTo(
            middle,
            y(previous),
            middle,
            y(value),
            x(index),
            y(value),
          )
        } else if (value !== null) ctx.moveTo(x(index), y(value))
        previous = value
      })
      ctx.stroke()
      ctx.setLineDash([])
      const value = series.values[position]
      if (value !== null) {
        ctx.fillStyle = series.color
        ctx.beginPath()
        ctx.arc(x(position), y(value), 4, 0, Math.PI * 2)
        ctx.fill()
      }
    }
  })
</script>

<section class="report-panel" aria-label="Динамика прогона">
  <div class="report-section-heading">
    <h3>Динамика прогона</h3>
    <div class="report-switches" role="group" aria-label="Показатель графика">
      {#each chartModes as item, index (item.label)}
        <button
          type="button"
          aria-pressed={modeIndex === index}
          onclick={() => select(index)}>{item.label}</button
        >
      {/each}
    </div>
  </div>
  <div class="report-chart-readout">
    <strong>{dateLabels[position]} МСК</strong>
    {#each mode.series as series (series.name)}
      <button
        type="button"
        style:--series={series.color}
        aria-pressed={!hidden.includes(series.name)}
        disabled={selected.length === 1 && !hidden.includes(series.name)}
        onclick={() => toggle(series.name)}
      >
        <i></i>{series.name}
      </button>
    {/each}
  </div>
  <div class="report-plot" bind:clientWidth={width}>
    <canvas bind:this={canvas} aria-hidden="true"></canvas>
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
    {#each selected as series (series.name)}
      {@const cabin = reportCabins.find((item) => item.name === series.name)}
      <span
        >{series.name}
        <strong
          >{series.values[position] === null
            ? `Достигнут лимит продаж${cabin ? ` · ${cabin.limit} билетов на ${cabin.seats} мест` : ''}`
            : `${number.format(series.values[position]!)} ${mode.unit}`}</strong
        ></span
      >
    {/each}
  </div>
  {#if modeIndex === 0}
    <div class="report-price-change">
      {#each selected as series (series.name)}
        {@const first = series.values[0] ?? 0}
        {@const end =
          series.values.findLast((value) => value !== null) ?? first}
        {@const change = end - first}
        <div style:--series={series.color}>
          <strong>{series.name}</strong>
          <span>{number.format(first)} ₽ → {number.format(end)} ₽</span>
          <b>{change > 0 ? '+' : ''}{number.format(change)} ₽</b>
        </div>
      {/each}
      <small
        >От первой до последней доступной цены. После исчерпания лимита
        предложения по классу прекращаются.</small
      >
    </div>
  {:else if modeIndex === 2}
    <p class="report-finance-note">
      Продажи за вычетом возвратов стоимости билетов и компенсаций.
    </p>
  {/if}
</section>
