<script lang="ts">
  import type { Timeline } from '../simulation'
  import { clock } from '../simulation-format'

  let {
    timeline,
    now,
    phase,
    paused,
  }: { timeline: Timeline; now: string; phase: string; paused: boolean } =
    $props()

  const stages = [
    { key: 'salesStart', label: 'Начало продаж', short: 'Продажи' },
    { key: 'opensAt', label: 'Открытие регистрации', short: 'Рег. открыта' },
    { key: 'refundsUntil', label: 'Окончание возвратов', short: 'Возвраты до' },
    { key: 'closesAt', label: 'Закрытие регистрации', short: 'Рег. закрыта' },
    { key: 'departure', label: 'Вылет', short: 'Вылет' },
  ] as const
  const day = new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  })
  const ordered = $derived(
    stages
      .map((stage) => ({ ...stage, at: Date.parse(timeline[stage.key]) }))
      .sort((a, b) => a.at - b.at),
  )
  const moment = $derived(Date.parse(now))
  const current = $derived(
    Math.max(
      0,
      ordered.findLastIndex(({ at }) => at <= moment),
    ),
  )
  const position = $derived.by(() => {
    const from = ordered[current].at
    const to = ordered[current + 1]?.at
    const part =
      to > from ? Math.min(1, Math.max(0, (moment - from) / (to - from))) : 0
    return ((current + part) / (ordered.length - 1)) * 100
  })
</script>

<div class="simulation-timeline" style:--progress={`${position}%`}>
  <div class="sim-track">
    <div class="sim-rail" aria-hidden="true"><span></span></div>
    <div class="sim-moment" class:paused>
      <div class="sim-moment-label">
        <span>{phase}</span>
        <time datetime={now}
          ><strong>{clock.format(moment)}</strong>
          {day.format(moment)} · UTC</time
        >
      </div>
      <i class="sim-moment-marker" aria-hidden="true"></i>
    </div>
  </div>
  <ol class="sim-stops" aria-label="Этапы рейса">
    {#each ordered as stage, index (stage.key)}
      <li class:passed={index < current}>
        <span class="sim-stop-label" title={stage.label}>
          <span class="sim-stop-full">{stage.label}</span>
          <span class="sim-stop-short" aria-hidden="true">{stage.short}</span>
        </span>
        <time datetime={timeline[stage.key]}>
          <strong>{clock.format(stage.at)}</strong><small
            >{day.format(stage.at)}</small
          >
        </time>
      </li>
    {/each}
  </ol>
</div>
