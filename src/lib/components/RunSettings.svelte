<script lang="ts">
  import { onMount, tick } from 'svelte'
  import RotateCw from '@lucide/svelte/icons/rotate-cw'
  import { ApiError, type api, type Run } from '../api'
  import {
    cabins,
    cabinNames,
    cabinFields,
    seatField,
    seatCount,
    general,
    routeKeys,
    initialValues,
    generateSeed,
    validate,
    type Cabin,
    type Field,
    type Values,
  } from '../settings'
  import AirportField from './AirportField.svelte'
  import CabinMap from './CabinMap.svelte'
  import ArrowRight from '@lucide/svelte/icons/arrow-right'
  import ChevronDown from '@lucide/svelte/icons/chevron-down'
  import LevelField from './LevelField.svelte'
  import FlightTimeline from './FlightTimeline.svelte'
  import Modal from './Modal.svelte'

  let {
    runId,
    status,
    client,
    dirty = $bindable(false),
    busy = $bindable(false),
    onsaved,
    onrun,
    onmissing,
    onstart,
  }: {
    runId: string
    status: Run['status']
    client: Promise<typeof api>
    dirty?: boolean
    busy?: boolean
    onsaved: () => void
    onrun: (run: Run) => void
    onmissing: () => void
    onstart?: () => Promise<void>
  } = $props()
  let values = $state<Values>({})
  let baseline = $state<Values>({})
  let touched = $state<Values>({})
  let submitted = $state(false)
  let loading = $state(true)
  let loadError = $state('')
  let saveError = $state('')
  let startError = $state('')
  let saved = $state(false)
  let blocked = $state(false)
  let starting = $state(false)
  let serverFields = $state<
    Record<string, { message: string; value?: string }>
  >({})
  let loadController: AbortController | undefined
  let resetOpen = $state(false)
  let form: HTMLFormElement | undefined = $state()
  const writable = $derived(status === 'DRAFT' && !blocked)
  const errors = $derived(validate(values))
  function reload() {
    loadController?.abort()
    loadController = new AbortController()
    void load(runId, loadController.signal)
  }
  onMount(() => {
    reload()
    return () => loadController?.abort()
  })
  $effect(() => {
    dirty =
      !loading &&
      !loadError &&
      Object.keys({ ...baseline, ...values }).some(
        (key) =>
          (values[key] ||
            (key.endsWith('.enabled') || key.endsWith('.dynamic_enabled')
              ? 'false'
              : '')) !==
          (baseline[key] ||
            (key.endsWith('.enabled') || key.endsWith('.dynamic_enabled')
              ? 'false'
              : '')),
      )
  })

  async function load(id: string, signal: AbortSignal) {
    loading = true
    loadError = ''
    try {
      const current = await client
      try {
        const data = await current.settings(id, signal)
        if (!signal.aborted) {
          saved = true
          baseline = data
          reset()
        }
      } catch (error) {
        if (signal.aborted) return
        if (!(error instanceof ApiError && error.status === 404)) throw error
        const fresh = await current.get(id, signal)
        if (!signal.aborted) {
          onrun(fresh)
          saved = false
          baseline = initialValues()
          reset()
        }
      }
    } catch (error) {
      if (signal.aborted) return
      if (error instanceof ApiError && error.status === 404) onmissing()
      else
        loadError =
          error instanceof Error
            ? error.message
            : 'Не удалось загрузить настройки.'
    } finally {
      if (!signal.aborted) loading = false
    }
  }
  function reset() {
    values = { ...baseline }
    touched = {}
    submitted = false
    saveError = ''
    startError = ''
    serverFields = {}
    resetOpen = false
  }
  function errorFor(key: string) {
    const issue = serverFields[key]
    if (issue && issue.value === values[key]) return issue.message
    return submitted || touched[key] ? errors[key] : undefined
  }
  function openCabin(cabin: Cabin) {
    const details = document.getElementById('cabin-' + cabin)
    if (!(details instanceof HTMLDetailsElement)) return
    details.open = true
    details.querySelector('summary')?.focus({ preventScroll: true })
    details.scrollIntoView({ block: 'start' })
  }

  function setInterval(key: string, value: string) {
    values[key] = value
    touched[key] = 'yes'
  }

  async function focusFirstError() {
    await tick()
    const first = form?.querySelector<HTMLElement>(
      '[aria-invalid="true"], [data-invalid="true"]:not(:disabled)',
    )
    for (
      let node = first?.parentElement;
      node;
      node = node.parentElement ?? undefined
    ) {
      if (node instanceof HTMLDetailsElement) node.open = true
    }
    first?.scrollIntoView({ block: 'center' })
    first?.focus({ preventScroll: true })
  }

  async function showFieldIssues(error: unknown) {
    if (!(error instanceof ApiError) || !error.fieldErrors?.length) return
    serverFields = Object.fromEntries(
      error.fieldErrors.map(({ field, message }) => {
        const key = field.replace(/^(?:(?:request|settings|body)\.)+/, '')
        return [key, { message, value: values[key] }]
      }),
    )
    await focusFirstError()
  }

  export function launchState() {
    return {
      enabled: !!onstart && writable && !busy && !loading && !loadError,
      starting,
      saveFirst: dirty || !saved,
    }
  }

  export async function launch() {
    if (!onstart || !launchState().enabled) return
    const saveFirst = dirty || !saved
    if (saveFirst && !(await save())) return
    if (!writable) return
    if (!saveFirst && Object.keys(errors).length) {
      submitted = true
      await focusFirstError()
      return
    }
    busy = starting = true
    startError = ''
    serverFields = {}
    try {
      await onstart()
    } catch (error) {
      busy = false
      startError =
        error instanceof Error ? error.message : 'Не удалось запустить прогон.'
      await showFieldIssues(error)
      if (error instanceof ApiError && error.status === 409) {
        try {
          onrun(await (await client).get(runId))
        } catch {
          /* A retry still uses the same run ID. */
        }
      }
    } finally {
      busy = starting = false
    }
  }

  export async function save(): Promise<boolean> {
    if (!writable || busy || loading) return false
    saveError = ''
    serverFields = {}
    submitted = true
    if (Object.keys(errors).length) {
      await focusFirstError()
      return false
    }
    busy = true
    try {
      const current = await client
      baseline = await current.saveSettings(runId, { ...values })
      saved = true
      reset()
      dirty = false
      onsaved()
      return true
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        blocked = true
        saveError =
          'Статус прогона изменился. Введённые значения остались на экране.'
        try {
          onrun(await (await client).get(runId))
        } catch {
          /* Keep the form visible. */
        }
      } else {
        saveError =
          error instanceof Error
            ? error.message
            : 'Не удалось сохранить настройки.'
        if (error instanceof ApiError && error.status === 404) {
          blocked = true
          saveError = 'Прогон не найден. Введённые значения остались на экране.'
        }
        busy = false
        await showFieldIssues(error)
      }
      return false
    } finally {
      busy = false
    }
  }
</script>

{#snippet field(item: Field, hint = item.hint)}
  {@const err = errorFor(item.key)}
  {#if item.key === 'simulation.demand_multiplier' || item.key.endsWith('_weight')}
    <LevelField
      field={item}
      value={values[item.key] ?? ''}
      editable={writable && !busy}
      error={err}
      onchange={(text) => (values[item.key] = text)}
      onblur={() => (touched[item.key] = 'yes')}
    />
  {:else}
    <div class="field">
      <label for={item.key}>{item.label}</label>
      <div class="field-control">
        <input
          id={item.key}
          type={item.kind === 'date' ? 'datetime-local' : 'text'}
          step={item.kind === 'date' ? 'any' : undefined}
          inputmode={item.kind === 'date'
            ? undefined
            : item.kind === 'decimal' || item.kind === 'seed'
              ? 'decimal'
              : 'numeric'}
          value={values[item.key] ?? ''}
          readonly={!writable}
          disabled={busy}
          class:with-unit={!!item.unit}
          aria-invalid={!!err}
          aria-describedby={err || hint ? item.key + '-note' : undefined}
          oninput={(event) => (values[item.key] = event.currentTarget.value)}
          onblur={() => (touched[item.key] = 'yes')}
        />
        {#if item.unit}<span class="field-unit">{item.unit}</span>{/if}
        {#if item.kind === 'seed' && writable}
          <button
            type="button"
            class="seed-button"
            disabled={busy}
            title="Сгенерировать seed"
            aria-label="Сгенерировать seed"
            onclick={() => (values[item.key] = generateSeed())}
            ><RotateCw size={16} /></button
          >
        {/if}
      </div>
      {#if err || hint}<small id={item.key + '-note'} class:error-text={!!err}
          >{err || hint}</small
        >{/if}
    </div>
  {/if}
{/snippet}

{#snippet toggle(key: string, label: string)}
  <label class="setting-toggle">
    <input
      type="checkbox"
      role="switch"
      checked={values[key] === 'true'}
      disabled={!writable || busy}
      onchange={(event) => (values[key] = String(event.currentTarget.checked))}
    />
    {label}
  </label>
{/snippet}

{#if loading}
  <div class="settings-skeleton" role="status" aria-label="Загружаем настройки">
    <i></i><i></i><i></i>
  </div>
{:else if loadError}
  <div class="settings-notice">
    <p role="alert">{loadError}</p>
    <button class="btn secondary" onclick={reload}>Повторить</button>
  </div>
{:else if !writable && !saved && !blocked}
  <p class="settings-notice">Настройки не сохранены.</p>
{:else}
  <form
    class="settings-form"
    novalidate
    bind:this={form}
    onsubmit={(event) => {
      event.preventDefault()
      void save()
    }}
  >
    {#if !writable && !blocked}<p class="settings-notice">
        Настройки доступны для просмотра.
      </p>
    {:else if !saved && !blocked}<p class="settings-notice">
        Настройте параметры прогона.
      </p>{/if}
    {#if startError}<p class="error-banner run-start-error" role="alert">
        {startError}
      </p>{/if}
    <section class="settings-section" aria-labelledby="flight-heading">
      <h2 id="flight-heading">Рейс</h2>
      <div class="flight-layout">
        <div class="route-controls">
          <div class="route-fields">
            {#await client then current}
              {#each routeKeys as key, index}
                {#if index === 1}<ArrowRight
                    size={17}
                    class="route-direction"
                    aria-hidden="true"
                  />{/if}
                <AirportField
                  id={key}
                  label={index === 0 ? 'Откуда' : 'Куда'}
                  code={values[key] ?? ''}
                  error={errorFor(key)}
                  disabled={!writable || busy}
                  client={current}
                  onchoose={(code) => (values[key] = code)}
                  onblur={() => (touched[key] = 'yes')}
                />
              {/each}
            {/await}
          </div>
          <details class="settings-fold flight-more">
            <summary
              ><span>Общие параметры</span><ChevronDown
                size={16}
                aria-hidden="true"
              /></summary
            >
            <div class="settings-grid">
              {#each [general[0], general[2], general[1]] as item}
                {@render field(item)}
              {/each}
            </div>
          </details>
        </div>
        <CabinMap {values} onopen={openCabin} />
      </div>
    </section>
    <section class="settings-section" aria-labelledby="timing-heading">
      <div class="settings-heading">
        <h2 id="timing-heading">Расписание</h2>
        <span>Время указано в UTC</span>
      </div>
      <FlightTimeline
        {values}
        editable={writable && !busy}
        {errorFor}
        onchange={setInterval}
      />
    </section>
    <section
      class="settings-section cabins-settings"
      aria-label="Классы обслуживания"
    >
      {#each cabins as cabin}
        {@const count = seatCount(values[seatField(cabin).key])}
        {@const fields = cabinFields(cabin)}
        <details class="settings-fold cabin-fold" id={'cabin-' + cabin}>
          <summary>
            <span class="cabin-fold-name">{cabinNames[cabin]}</span>
            <span class={'cabin-label ' + cabin}
              >{count === null ? 'Места не заданы' : count + ' мест'}</span
            >
            <ChevronDown size={16} aria-hidden="true" />
          </summary>
          <div class="settings-grid">
            {@render field(seatField(cabin))}
            {#if count}{@render field(fields.cost)}{/if}
          </div>
          {#if count}
            <div class="setting-group">
              {@render toggle(
                fields.dynamicKey,
                'Динамическое ценообразование',
              )}
              <div class="settings-grid price-levels">
                {#if values[fields.dynamicKey] === 'true'}{@render field(
                    fields.dynamic[0],
                  )}{/if}
                {@render field(fields.base)}
                {#if values[fields.dynamicKey] === 'true'}{@render field(
                    fields.dynamic[1],
                  )}{/if}
              </div>
              {#if values[fields.dynamicKey] === 'true'}
                <div class="settings-grid">
                  {#each fields.dynamic.slice(2) as item}{@render field(
                      item,
                    )}{/each}
                </div>
              {/if}
            </div>
            <div class="setting-group">
              {@render toggle(fields.overKey, 'Овербукинг')}
              {#if values[fields.overKey] === 'true'}
                {@const extra = seatCount(values[fields.extra[0].key])}
                <div class="settings-grid">
                  {@render field(
                    fields.extra[0],
                    extra === null
                      ? ''
                      : 'Лимит продажи — ' +
                          (count + extra) +
                          ' билетов на ' +
                          count +
                          ' мест.',
                  )}
                  {@render field(fields.extra[1])}
                </div>
              {/if}
            </div>
          {/if}
        </details>
      {/each}
    </section>
    {#if writable || saveError}
      <div class="settings-save">
        {#if saveError}<p class="error-banner" role="alert">{saveError}</p>{/if}
        {#if writable}
          <div class="settings-save-actions">
            <span
              >{dirty
                ? 'Есть изменения'
                : saved
                  ? 'Настройки сохранены'
                  : ''}</span
            >
            {#if dirty}<button
                type="button"
                class="btn secondary"
                disabled={busy}
                onclick={() => (resetOpen = true)}>Отменить изменения</button
              >{/if}
            <button
              type="submit"
              class="btn"
              disabled={(saved && !dirty) || busy}
              >{busy ? 'Сохранение…' : 'Сохранить'}</button
            >
          </div>
        {/if}
      </div>
    {/if}
  </form>
{/if}

{#if resetOpen}
  <Modal titleId="settings-reset" onclose={() => (resetOpen = false)}>
    <div class="dialog-heading">
      <h2 id="settings-reset">Отменить изменения?</h2>
    </div>
    <div class="dialog-actions">
      <button class="btn secondary" onclick={() => (resetOpen = false)}
        >Остаться</button
      >
      <button class="btn" onclick={reset}>Отменить изменения</button>
    </div>
  </Modal>
{/if}
