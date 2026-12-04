<script lang="ts">
  import Copy from '@lucide/svelte/icons/copy'
  import {
    compareLimit,
    compareReport,
    comparisonFields,
    money,
    percent,
    reportNumber as number,
    type ComparisonRun,
  } from '../report'
  import type { Run, api } from '../api'
  import '../../report.css'
  import '../../compare.css'

  let {
    runs,
    client,
    demo,
    listLoading,
    listError,
    onretrylist,
    initial,
    onclone,
  }: {
    runs: Run[]
    client: Promise<typeof api>
    demo: boolean
    listLoading: boolean
    listError: string
    onretrylist: () => void
    initial: string | null
    onclone: (id: string) => void
  } = $props()
  const available = $derived(runs.filter((item) => item.status === 'FINISHED'))
  let chosen = $state<string[] | null>(null)
  const initialIds = $derived(
    [
      ...new Set([
        ...(initial ? [initial] : []),
        ...available.map((run) => run.id),
      ]),
    ].slice(0, 3),
  )
  const picked = $derived(
    available.filter((item) => (chosen ?? initialIds).includes(item.id)),
  )
  let selected = $state<ComparisonRun[]>([])
  let onlyDifferences = $state(true)
  let loading = $state(false)
  let loadError = $state('')
  let retry = $state(0)
  const colors = ['#356d60', '#945737', '#805285', '#4b6884']
  const cache = new Map<string, ComparisonRun>()

  $effect(() => {
    const source = client
    const rows = picked
    const isDemo = demo
    void retry
    selected = []
    loadError = ''
    loading = rows.length >= 2
    if (rows.length < 2) return
    const controller = new AbortController()
    void source
      .then(async (api) => {
        const examples =
          isDemo && import.meta.env.DEV
            ? (await import('../compare-preview')).scenarios
            : []
        return Promise.all(
          rows.map(async (run) => {
            const saved = cache.get(run.id)
            if (saved) return { ...saved, name: run.name }
            const fixture = examples.find((item) => item.id === run.id)
            const result = fixture
              ? {
                  ...fixture,
                  name: run.name,
                  config: await api.settings(run.id, controller.signal),
                }
              : compareReport(
                  run.name,
                  await api.report(run.id, controller.signal),
                )
            if (!controller.signal.aborted) cache.set(run.id, result)
            return result
          }),
        )
      })
      .then((results) => {
        if (!controller.signal.aborted) selected = results
      })
      .catch((failure: unknown) => {
        if (!controller.signal.aborted)
          loadError =
            failure instanceof Error
              ? failure.message
              : 'Не удалось загрузить отчёты.'
      })
      .finally(() => {
        if (!controller.signal.aborted) loading = false
      })
    return () => controller.abort()
  })
  const maxProfit = $derived(
    Math.max(0, ...selected.map((item) => item.profit)),
  )
  const minProfit = $derived(
    Math.min(0, ...selected.map((item) => item.profit)),
  )
  const span = $derived(maxProfit - minProfit || 1)
  function formatSetting(value: string | undefined) {
    if (value === 'true') return 'Включено'
    if (value === 'false') return 'Выключено'
    return value?.replace(/^(\d{4}-\d{2}-\d{2})T/, '$1 ') ?? '—'
  }
  const settings = $derived(
    comparisonFields
      .map(({ key, label }) => {
        const values = selected.map((item) => formatSetting(item.config[key]))
        return { label, values, differs: new Set(values).size > 1 }
      })
      .filter((row) => !onlyDifferences || row.differs),
  )
  const reportCabins = $derived(
    (
      [
        { key: 'economy', name: 'Эконом' },
        { key: 'business', name: 'Бизнес' },
      ] as const
    ).filter(({ key }) => selected.some((item) => item[key]?.capacity)),
  )
  const resultRows = [
    {
      label: 'Продано билетов',
      format: (c: NonNullable<ComparisonRun['economy']>) => String(c.sold),
    },
    {
      label: 'Заполненность',
      format: (c: NonNullable<ComparisonRun['economy']>) =>
        percent(c.flown, c.capacity),
    },
    {
      label: 'Отказы в посадке',
      format: (c: NonNullable<ComparisonRun['economy']>) => String(c.denied),
    },
  ]
  function toggle(id: string) {
    const ids = picked.map((item) => item.id)
    if (ids.includes(id)) chosen = ids.filter((item) => item !== id)
    else if (ids.length < compareLimit) chosen = [...ids, id]
  }
</script>

<article class="run-detail run-report compare-page">
  <header class="report-hero">
    {#if demo}<div class="report-meta">
        <span class="report-demo">Демонстрационные данные</span>
      </div>{/if}
    <h2>Сравнение прогонов</h2>
    <p>Выберите от 2 до {compareLimit} завершённых прогонов.</p>
    <div class="compare-picker" role="group" aria-label="Прогоны для сравнения">
      {#each available as item (item.id)}
        {@const checked = picked.some((scenario) => scenario.id === item.id)}
        <button
          type="button"
          aria-pressed={checked}
          disabled={!checked && picked.length >= compareLimit}
          onclick={() => toggle(item.id)}
        >
          <span aria-hidden="true">{checked ? '✓' : '+'}</span>{item.name}
        </button>
      {/each}
    </div>
    <small aria-live="polite">Выбрано {picked.length} из {compareLimit}</small>
  </header>

  {#if listError}
    <section class="report-panel">
      <p role="alert">{listError}</p>
      <button class="btn secondary" type="button" onclick={onretrylist}
        >Повторить</button
      >
    </section>
  {:else if listLoading || loading}
    <section class="report-panel">
      <p role="status">Загружаем данные прогонов…</p>
    </section>
  {:else if loadError}
    <section class="report-panel">
      <p role="alert">{loadError}</p>
      <button class="btn secondary" type="button" onclick={() => (retry += 1)}
        >Повторить</button
      >
    </section>
  {:else if picked.length < 2}
    <section class="report-panel">
      <p>
        Выберите ещё {picked.length ? 'один прогон' : 'два прогона'}, чтобы
        увидеть сравнение.
      </p>
    </section>
  {:else}
    <section class="report-panel">
      <div class="report-section-heading"><h3>Прибыль рейса</h3></div>
      <div class="compare-bars">
        {#each selected as item, index (item.id)}
          <div class="compare-profit-row">
            <span>{item.name}</span>
            <div
              class="compare-profit-track"
              aria-hidden="true"
              style:--zero={`${(-minProfit / span) * 100}%`}
            >
              <i
                style:background={colors[index]}
                style:left={`${((Math.min(0, item.profit) - minProfit) / span) * 100}%`}
                style:width={`${(Math.abs(item.profit) / span) * 100}%`}
              ></i>
            </div>
            <strong>{money(item.profit)}</strong>
          </div>
        {/each}
      </div>
    </section>

    {#snippet columns()}
      <thead
        ><tr
          ><th scope="col">Показатель</th>
          {#each selected as item, index (item.id)}
            <th scope="col"
              ><i style:background={colors[index]}></i>{item.name}</th
            >
          {/each}
        </tr></thead
      >
    {/snippet}

    <section class="report-panel">
      <div class="report-section-heading">
        <h3>Настройки прогонов</h3>
        <label class="compare-differences"
          ><input type="checkbox" bind:checked={onlyDifferences} /> Только различия</label
        >
      </div>
      {#if settings.length}
        <div
          class="compare-table-wrap"
          role="region"
          aria-label="Таблица настроек"
        >
          <table class="compare-table">
            {@render columns()}
            <tbody
              >{#each settings as row (row.label)}
                <tr class:differs={row.differs}
                  ><th scope="row">{row.label}</th>
                  {#each row.values as value, index (selected[index].id)}<td
                      >{value}</td
                    >{/each}
                </tr>
              {/each}</tbody
            >
          </table>
        </div>
      {:else}
        <p>Настройки выбранных прогонов совпадают.</p>
      {/if}
    </section>

    <section class="report-panel">
      <div class="report-section-heading">
        <h3>Спрос и результаты по классам</h3>
      </div>
      <div
        class="compare-table-wrap"
        role="region"
        aria-label="Таблица результатов"
      >
        <table class="compare-table">
          {@render columns()}
          <tbody>
            <tr
              ><th scope="row">Потенциальные покупатели</th
              >{#each selected as item (item.id)}<td
                  >{item.audience == null
                    ? '—'
                    : number.format(item.audience)}</td
                >{/each}</tr
            >
            <tr
              ><th scope="row">Конверсия в покупку</th
              >{#each selected as item (item.id)}<td
                  >{percent(
                    (item.economy?.sold ?? 0) + (item.business?.sold ?? 0),
                    item.audience ?? 0,
                  )}</td
                >{/each}</tr
            >
          </tbody>
          {#each reportCabins as cabin (cabin.key)}
            <tbody>
              <tr class="compare-cabin {cabin.key}"
                ><th scope="rowgroup" colspan={selected.length + 1}
                  >{cabin.name}</th
                ></tr
              >
              {#each resultRows as row (row.label)}
                <tr
                  ><th scope="row">{row.label}</th
                  >{#each selected as item (item.id)}
                    {@const metrics =
                      cabin.key === 'economy' ? item.economy : item.business}
                    <td>{metrics?.capacity ? row.format(metrics) : '—'}</td>
                  {/each}</tr
                >
              {/each}
            </tbody>
          {/each}
          <tfoot
            ><tr
              ><th scope="row">Повторить сценарий</th>
              {#each selected as item (item.id)}
                <td
                  ><button
                    class="btn secondary"
                    type="button"
                    aria-label={`Клонировать прогон ${item.name}`}
                    onclick={() => onclone(item.id)}
                    ><Copy size={14} />Клонировать</button
                  ></td
                >
              {/each}
            </tr></tfoot
          >
        </table>
      </div>
    </section>
  {/if}
</article>
