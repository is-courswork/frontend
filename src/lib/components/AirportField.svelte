<script lang="ts">
  import type { api } from '../api'
  import type { Airport } from '../settings'

  let {
    id,
    label,
    code,
    error,
    disabled,
    client,
    onchoose,
    onblur,
  }: {
    id: string
    label: string
    code: string
    error?: string
    disabled: boolean
    client: typeof api
    onchoose: (value: string) => void
    onblur: () => void
  } = $props()
  let query = $state('')
  let selected = $state<Airport>()
  let open = $state(false)
  let loading = $state(false)
  let failed = $state(false)
  let items = $state<Airport[]>([])
  let active = $state(-1)
  let retry = $state(0)
  let input: HTMLInputElement
  const caption = (a: Airport) => a.city + ' · ' + a.iataCode

  $effect(() => {
    const current = code
    if (!current) {
      selected = undefined
      return
    }
    const controller = new AbortController()
    void client
      .airport(current, controller.signal)
      .then((airport) => {
        if (!controller.signal.aborted) selected = airport
      })
      .catch(() => {})
    return () => controller.abort()
  })
  $effect(() => {
    const search = query.trim()
    void retry
    if (!open || disabled) return
    const controller = new AbortController()
    items = []
    active = -1
    failed = false
    loading = true
    void client
      .airports(search, controller.signal)
      .then((found) => {
        if (!controller.signal.aborted) items = found.slice(0, 12)
      })
      .catch(() => {
        if (!controller.signal.aborted) failed = true
      })
      .finally(() => {
        if (!controller.signal.aborted) loading = false
      })
    return () => controller.abort()
  })
  function choose(airport: Airport) {
    selected = airport
    query = ''
    onchoose(airport.iataCode)
    open = false
    onblur()
  }
  function keydown(event: KeyboardEvent) {
    if (event.key === 'Escape' && open) {
      event.preventDefault()
      open = false
      return
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (!open) {
        query = ''
        open = true
        return
      }
      if (!items.length) return
      active =
        active < 0
          ? event.key === 'ArrowDown'
            ? 0
            : items.length - 1
          : (active + (event.key === 'ArrowDown' ? 1 : -1) + items.length) %
            items.length
      document
        .getElementById(id + '-option-' + active)
        ?.scrollIntoView({ block: 'nearest' })
    }
    if (event.key === 'Enter' && open) {
      event.preventDefault()
      if (items[active]) choose(items[active])
    }
  }
</script>

<div
  class="field airport-field"
  onfocusout={(event) => {
    if (
      event.relatedTarget instanceof Node &&
      event.currentTarget.contains(event.relatedTarget)
    )
      return
    open = false
    onblur()
  }}
>
  <label for={id}>{label}</label>
  <input
    {id}
    bind:this={input}
    role="combobox"
    aria-expanded={open}
    aria-controls={open ? id + '-results' : undefined}
    aria-autocomplete="list"
    aria-activedescendant={open && active >= 0
      ? id + '-option-' + active
      : undefined}
    aria-invalid={!!error}
    aria-describedby={error ? id + '-error' : undefined}
    autocomplete="off"
    placeholder="Город, аэропорт или IATA"
    value={open
      ? query
      : code
        ? selected?.iataCode === code
          ? caption(selected)
          : code
        : ''}
    {disabled}
    onfocus={() => {
      query = ''
      open = true
    }}
    onclick={() => {
      if (!open) {
        query = ''
        open = true
      }
    }}
    oninput={(event) => {
      query = event.currentTarget.value
      open = true
    }}
    onkeydown={keydown}
  />
  {#if code && !disabled}
    <button
      class="airport-clear"
      type="button"
      aria-label={'Очистить: ' + label}
      onclick={() => {
        onchoose('')
        query = ''
        open = true
        input.focus()
      }}>×</button
    >
  {/if}
  {#if open && !disabled}
    <div class="airport-popover">
      <ul id={id + '-results'} role="listbox" aria-label="Аэропорты">
        {#each items as item, index (item.iataCode)}
          <li role="presentation">
            <button
              type="button"
              role="option"
              tabindex="-1"
              id={id + '-option-' + index}
              aria-selected={index === active}
              onpointerdown={(event) => event.preventDefault()}
              onclick={() => choose(item)}
            >
              <strong>{caption(item)}</strong><small
                >{item.name} · {item.country}</small
              >
            </button>
          </li>
        {/each}
      </ul>
      {#if loading}<p role="status">Ищем аэропорты…</p>
      {:else if failed}
        <p role="status">Не удалось загрузить аэропорты.</p>
        <button
          type="button"
          class="btn secondary"
          onclick={() => {
            input.focus()
            retry++
          }}>Повторить</button
        >
      {:else if !items.length}<p role="status">Аэропорты не найдены</p>{/if}
    </div>
  {/if}
  {#if error}<small class="error-text" id={id + '-error'}>{error}</small>{/if}
</div>
