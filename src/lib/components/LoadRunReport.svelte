<script lang="ts">
  import type { api } from '../api'
  import RunReport from './RunReport.svelte'

  let {
    runId,
    client,
    demo,
  }: { runId: string; client: Promise<typeof api>; demo: boolean } = $props()
  let attempt = $state(0)
  let result = $state<Awaited<ReturnType<typeof api.report>> | null>(null)
  let error = $state('')

  $effect(() => {
    const id = runId
    const source = client
    void attempt
    const controller = new AbortController()
    result = null
    error = ''
    void source
      .then((api) => api.report(id, controller.signal))
      .then(
        (report) => {
          if (!controller.signal.aborted) result = report
        },
        (failure: unknown) => {
          if (!controller.signal.aborted)
            error =
              failure instanceof Error
                ? failure.message
                : 'Не удалось загрузить отчёт.'
        },
      )
    return () => controller.abort()
  })
</script>

{#if result}
  <RunReport report={result} {demo} />
{:else if error}
  <section class="simulation-result">
    <h2>Не удалось загрузить отчёт</h2>
    <p role="alert">{error}</p>
    <button class="btn secondary" type="button" onclick={() => (attempt += 1)}
      >Повторить</button
    >
  </section>
{:else}
  <div class="state-message" role="status">Загружаем отчёт…</div>
{/if}
