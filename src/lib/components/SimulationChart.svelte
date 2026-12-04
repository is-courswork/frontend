<script lang="ts">
  import { cabinNames, type Cabin } from '../settings'
  import { clock, formatCount, formatMoney } from '../simulation-format'
  import type { Point } from '../simulation'

  let {
    label,
    value,
    limit,
    cabin,
    points,
    start,
    end,
    now,
    currency = false,
    showTime = true,
  }: {
    label: string
    value: string
    limit?: number
    cabin: Cabin
    points: Point[]
    start: string
    end: string
    now: string
    currency?: boolean
    showTime?: boolean
  } = $props()

  const height = 74
  const width = 400
  const minTime = $derived(Date.parse(start))
  const maxTime = $derived(Date.parse(end))
  const currentTime = $derived(Date.parse(now))
  const peak = $derived(
    points.reduce((max, point) => Math.max(max, Number(point.value)), 0),
  )
  const step = $derived.by(() => {
    const rough = peak / 2 || 1
    const magnitude = 10 ** Math.floor(Math.log10(rough))
    const rounded =
      ([1, 2, 2.5, 5, 10].find((amount) => amount >= rough / magnitude) ?? 10) *
      magnitude
    return currency ? Math.max(0.01, rounded) : Math.max(1, Math.ceil(rounded))
  })
  const axis = $derived([2 * step, step, 0])
  const ticks = new Intl.NumberFormat('ru-RU', {
    notation: 'compact',
    maximumFractionDigits: 2,
  })
  const axisDate = new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  })
  const dateLabels = $derived([minTime, (minTime + maxTime) / 2, maxTime])
  const showClock = $derived(maxTime - minTime <= 36 * 3600_000)
  let cursor = $state<number | null>(null)

  function x(at: number) {
    return (
      width *
      Math.max(0, Math.min(1, (at - minTime) / Math.max(1, maxTime - minTime)))
    )
  }
  function y(value: number) {
    return height - 4 - ((height - 8) * value) / (2 * step)
  }
  function trace() {
    const [first, ...rest] = points
    if (!first) return ''
    let left = x(Date.parse(first.at))
    let top = y(Number(first.value))
    let path = `M ${left} ${top}`
    for (const point of rest) {
      const right = x(Date.parse(point.at))
      const bottom = y(Number(point.value))
      const middle = (left + right) / 2
      // Horizontal tangents smooth the line while keeping it within each pair of measurements.
      path +=
        right === left
          ? ` V ${bottom}`
          : ` C ${middle} ${top}, ${middle} ${bottom}, ${right} ${bottom}`
      left = right
      top = bottom
    }
    return path + ` H ${x(currentTime)}`
  }
  function readAt(at: number) {
    const point = points.findLast((point) => Date.parse(point.at) <= at)
    if (!point) return '—'
    return currency
      ? formatMoney(String(point.value))
      : formatCount(Number(point.value))
  }
  function hover(event: PointerEvent) {
    const bounds = (event.currentTarget as HTMLElement).getBoundingClientRect()
    const percent = Math.max(
      0,
      Math.min(1, (event.clientX - bounds.left) / bounds.width),
    )
    cursor = Math.min(currentTime, minTime + percent * (maxTime - minTime))
  }
</script>

<figure class="simulation-chart">
  <figcaption>
    <span>{label}</span>
    <strong class="chart-value"
      >{value}{#if limit !== undefined}
        <small title="Лимит продаж"> / {formatCount(limit)}</small>{/if}</strong
    >
  </figcaption>
  <div class="chart-scaffold">
    <div class="chart-y" aria-hidden="true">
      {#each axis as tick (tick)}<span
          >{ticks.format(tick)}{currency ? ' ₽' : ''}</span
        >{/each}
    </div>
    <div
      class="chart-plot"
      role="presentation"
      onpointermove={hover}
      onpointerleave={() => (cursor = null)}
    >
      <svg
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        role="img"
        aria-label={`${label} · ${cabinNames[cabin]}`}
      >
        {#each axis as tick (tick)}
          <line
            class="chart-grid"
            x1="0"
            x2={width}
            y1={y(tick)}
            y2={y(tick)}
            vector-effect="non-scaling-stroke"
          />
        {/each}
        {#if points.length}
          {@const last = points[points.length - 1]}
          <path class={cabin} d={trace()} vector-effect="non-scaling-stroke" />
          <circle
            class={cabin}
            cx={x(currentTime)}
            cy={y(Number(last.value))}
            r="2.6"
          />
        {/if}
        {#if cursor !== null}
          <line
            class="chart-cursor"
            x1={x(cursor)}
            x2={x(cursor)}
            y1="4"
            y2={height - 4}
            vector-effect="non-scaling-stroke"
          />
        {/if}
      </svg>
      {#if cursor !== null && points.length}
        <div
          class="chart-tooltip"
          class:near-end={x(cursor) > width / 2}
          aria-hidden="true"
        >
          <strong>{axisDate.format(cursor)}, {clock.format(cursor)} UTC</strong>
          <span>{label} <b>{readAt(cursor)}</b></span>
        </div>
      {/if}
    </div>
    {#if showTime}<div class="chart-x" aria-hidden="true">
        {#each dateLabels as at (at)}
          <span
            >{axisDate.format(at)}{showClock
              ? ' ' + clock.format(at)
              : ''}</span
          >
        {/each}
      </div>{/if}
  </div>
</figure>
