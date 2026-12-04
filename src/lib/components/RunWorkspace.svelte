<script lang="ts">
  import { onDestroy } from 'svelte'
  import Play from '@lucide/svelte/icons/play'
  import LoaderCircle from '@lucide/svelte/icons/loader-circle'
  import { ApiError, type api, type Run, type RunStatus } from '../api'
  import { isActive, simulationApi, type TerminalStatus } from '../simulation'
  import { clock, date } from '../simulation-format'
  import RunSettings from './RunSettings.svelte'
  import RunSimulation from './RunSimulation.svelte'

  let {
    run,
    client,
    preview,
    settingsSelected,
    simulationHref,
    settingsHref,
    dirty = $bindable(false),
    busy = $bindable(false),
    onsaved,
    onrun,
    onmissing,
    onnavigate,
  }: {
    run: Run
    client: Promise<typeof api>
    preview: boolean
    settingsSelected: boolean
    simulationHref: string
    settingsHref: string
    dirty?: boolean
    busy?: boolean
    onsaved: () => void
    onrun: (run: Run) => void
    onmissing: () => void
    onnavigate: (event: MouseEvent, href: string) => void
  } = $props()

  let panel: RunSettings | undefined = $state()
  const launch = $derived(panel?.launchState())
  const active = $derived(isActive(run.status))
  const reportPreview = $derived(preview && run.id === 'preview-finished')
  const lifetime = new AbortController()
  onDestroy(() => lifetime.abort())

  export async function save(): Promise<boolean> {
    return (await panel?.save()) ?? false
  }

  function applyStatus(status: RunStatus) {
    if (run.status !== status) onrun({ ...run, status })
  }

  async function start() {
    const result = await simulationApi.start(run.id)
    applyStatus(result.status)
  }

  async function finish(status: TerminalStatus) {
    const id = run.id
    applyStatus(status)
    try {
      const current = await (await client).get(id, lifetime.signal)
      if (!lifetime.signal.aborted && current.status === status) onrun(current)
    } catch (error) {
      if (
        !lifetime.signal.aborted &&
        error instanceof ApiError &&
        error.status === 404
      )
        onmissing()
    }
  }
</script>

{#if !reportPreview}<div class="run-summary">
    <section class="detail-description" aria-label="Описание">
      <p class="prose" class:no-description={!run.description}>
        {run.description || 'Описание пока не добавлено.'}
      </p>
    </section>
    {#if run.status === 'DRAFT' && !preview}
      <button
        class="btn run-launch"
        type="button"
        disabled={!launch?.enabled}
        onclick={() => panel?.launch()}
      >
        {#if launch?.starting}<LoaderCircle size={16} class="spin" />Запуск…
        {:else}<Play size={15} />{launch?.saveFirst
            ? 'Сохранить и запустить'
            : 'Запустить прогон'}{/if}
      </button>
    {/if}
  </div>{/if}

{#if (active && !preview) || reportPreview}
  <nav class="run-tabs" aria-label="Разделы прогона">
    <a
      href={simulationHref}
      aria-current={!settingsSelected ? 'page' : undefined}
      onclick={(event) => onnavigate(event, simulationHref)}
      >{reportPreview ? 'Отчёт' : 'Симуляция'}</a
    >
    <a
      href={settingsHref}
      aria-current={settingsSelected ? 'page' : undefined}
      onclick={(event) => onnavigate(event, settingsHref)}>Настройки</a
    >
  </nav>
{/if}

{#if active && !preview}
  <div hidden={settingsSelected}>
    <RunSimulation
      runId={run.id}
      {client}
      onstatus={applyStatus}
      onterminal={finish}
    />
  </div>
{/if}

{#if import.meta.env.DEV && reportPreview && !settingsSelected}
  {#await import('./RunReportPreview.svelte') then { default: RunReportPreview }}
    <RunReportPreview />
  {/await}
{:else if run.status === 'DRAFT' || preview || (active && settingsSelected)}
  <RunSettings
    runId={run.id}
    status={run.status}
    {client}
    bind:this={panel}
    bind:dirty
    bind:busy
    {onsaved}
    {onrun}
    {onmissing}
    onstart={preview ? undefined : start}
  />
{:else if !active}
  <section class="simulation-result" aria-labelledby="result-heading">
    {#if run.status === 'FINISHED'}
      <h2 id="result-heading">Отчёт</h2>
      <p>Симуляция завершена. Подробности отчёта появятся здесь.</p>
      {#if run.finishedAt && Number.isFinite(Date.parse(run.finishedAt))}
        {@const finished = new Date(run.finishedAt)}
        <time datetime={run.finishedAt}
          >{date.format(finished)} · {clock.format(finished)} UTC</time
        >
      {/if}
    {:else if run.status === 'CANCELLED'}
      <h2 id="result-heading">Прогон отменён</h2>
      <p>
        Симуляция остановлена. Можно создать новый прогон с нужными настройками.
      </p>
    {:else}
      <h2 id="result-heading">Симуляция остановилась</h2>
      <p>При выполнении этого прогона произошла ошибка.</p>
    {/if}
  </section>
{/if}
