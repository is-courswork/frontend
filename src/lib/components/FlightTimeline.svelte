<script lang="ts">
  import { tick } from 'svelte'
  import {
    dates,
    intervals,
    dateUtc,
    type Field,
    type Values,
  } from '../settings'

  let {
    values,
    editable,
    errorFor,
    onchange,
  }: {
    values: Values
    editable: boolean
    errorFor: (key: string) => string | undefined
    onchange: (key: string, value: string) => void
  } = $props()
  const stages = [dates[0], intervals[2], intervals[0], intervals[1], dates[1]]
  const clock = new Intl.DateTimeFormat('ru-RU', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'UTC',
  })
  const day = new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  })
  const departure = $derived(Date.parse(dateUtc(values[dates[1].key])))
  const ordered = $derived.by(() =>
    stages
      .map((stage) => {
        const raw = values[stage.key] ?? ''
        const stamp =
          stage.kind === 'date'
            ? Date.parse(dateUtc(raw))
            : /^-?\d+$/.test(raw)
              ? departure - Number(raw) * 60000
              : NaN
        return { stage, stamp }
      })
      .sort((a, b) =>
        Number.isFinite(a.stamp) && Number.isFinite(b.stamp)
          ? a.stamp - b.stamp
          : Number.isFinite(b.stamp)
            ? 1
            : Number.isFinite(a.stamp)
              ? -1
              : 0,
      ),
  )

  let editing = $state('')
  let draft = $state('')
  let timeInput: HTMLInputElement | undefined = $state()
  async function editTime(key: string, stamp: number) {
    editing = key
    draft = Number.isFinite(stamp) ? clock.format(stamp) : ''
    await tick()
    timeInput?.focus()
  }
  function update(
    stage: Field,
    stamp: number,
    part: 'date' | 'time',
    value: string,
  ) {
    if (!editable || !value) return
    const base = Number.isFinite(stamp)
      ? stamp
      : Number.isFinite(departure)
        ? departure
        : Date.now()
    const iso = new Date(base).toISOString()
    const date = part === 'date' ? value : iso.slice(0, 10)
    const time =
      part === 'time'
        ? value
        : Number.isFinite(stamp) || Number.isFinite(departure)
          ? iso.slice(11, 16)
          : '00:00'
    const next = date + 'T' + time
    const ms = Date.parse(dateUtc(next))
    if (!Number.isFinite(ms)) return
    onchange(
      stage.key,
      stage.kind === 'date'
        ? next
        : String(Math.round((departure - ms) / 60000)),
    )
  }
  function finish(stage: Field, stamp: number) {
    if (editing !== stage.key) return
    editing = ''
    update(stage, stamp, 'time', draft)
  }
  async function focusClock(key: string) {
    await tick()
    document.getElementById(key + '-clock')?.focus()
  }
</script>

<ol class="journey">
  {#each ordered as event (event.stage.key)}
    {@const key = event.stage.key}
    {@const valid = Number.isFinite(event.stamp)}
    {@const enabled =
      editable && (event.stage.kind === 'date' || Number.isFinite(departure))}
    {@const issue =
      values[key]?.startsWith('-') && event.stage.kind !== 'date'
        ? 'Выберите время до вылета.'
        : errorFor(key)}
    <li class:current={editing === key} class:invalid={!!issue}>
      <div class="stage-values">
        <span class="stop-name">{event.stage.label}</span>
        {#if enabled && editing === key}
          <input
            type="time"
            class="inline-clock"
            aria-label={'Время: ' + event.stage.label}
            bind:this={timeInput}
            bind:value={draft}
            onblur={() => finish(event.stage, event.stamp)}
            onkeydown={(e) => {
              if (e.key === 'Escape' || e.key === 'Enter') {
                e.preventDefault()
                if (e.key === 'Enter') finish(event.stage, event.stamp)
                else editing = ''
                void focusClock(key)
              }
            }}
          />
        {:else}
          <button
            type="button"
            class="stop-clock"
            id={key + '-clock'}
            disabled={!enabled}
            aria-label={'Время: ' + event.stage.label}
            data-invalid={!!issue}
            aria-describedby={issue ? key + '-error' : undefined}
            onclick={() => editTime(key, event.stamp)}
            >{valid ? clock.format(event.stamp) : '––:––'}</button
          >
        {/if}
        <label class="stop-date" class:editable={enabled}>
          <span>{valid ? day.format(event.stamp) : 'Выбрать дату'}</span>
          {#if enabled}
            <input
              type="date"
              aria-label={'Дата: ' + event.stage.label}
              value={valid
                ? new Date(event.stamp).toISOString().slice(0, 10)
                : ''}
              onclick={(e) => {
                try {
                  e.currentTarget.showPicker?.()
                } catch {
                  /* Native date segments remain editable. */
                }
              }}
              onchange={(e) =>
                update(event.stage, event.stamp, 'date', e.currentTarget.value)}
            />
          {/if}
        </label>
        {#if issue}<small class="error-text" id={key + '-error'}>{issue}</small
          >{/if}
      </div>
    </li>
  {/each}
</ol>
{#if editable && !Number.isFinite(departure)}
  <p class="schedule-help">
    Укажите вылет, чтобы задать время регистрации и окончания возвратов.
  </p>
{/if}
