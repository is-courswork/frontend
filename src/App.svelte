<script lang="ts">
  import { onMount } from 'svelte'
  import Plus from '@lucide/svelte/icons/plus'
  import ArrowRight from '@lucide/svelte/icons/arrow-right'
  import ArrowLeft from '@lucide/svelte/icons/arrow-left'
  import Pencil from '@lucide/svelte/icons/pencil'
  import Trash2 from '@lucide/svelte/icons/trash-2'
  import LoaderCircle from '@lucide/svelte/icons/loader-circle'
  import RotateCw from '@lucide/svelte/icons/rotate-cw'
  import ExternalLink from '@lucide/svelte/icons/external-link'
  import Copy from '@lucide/svelte/icons/copy'
  import { api, ApiError, type Run, type RunInput } from './lib/api'
  import StatusBadge from './lib/components/StatusBadge.svelte'
  import RunForm from './lib/components/RunForm.svelte'
  import Modal from './lib/components/Modal.svelte'
  import RunWorkspace from './lib/components/RunWorkspace.svelte'
  import LogoMark from './lib/components/LogoMark.svelte'
  import { isActive } from './lib/simulation'

  let path = $state(window.location.pathname)
  let refresh = $state(0)
  let listRetry = $state(0)
  const preview =
    import.meta.env.DEV &&
    (window.location.pathname === '/preview' ||
      window.location.pathname.startsWith('/preview/'))
  const homePath = preview ? '/preview' : '/'
  const runsPath = preview ? '/preview/runs' : '/runs'
  const comparePath = preview ? '/preview/compare' : '/compare'
  const comparing = $derived(path === comparePath || path === `${comparePath}/`)
  let compareInitial = $state<string | null>(null)
  const client = preview
    ? import('./lib/preview').then(({ previewApi }) => previewApi)
    : Promise.resolve(api)
  const runId = $derived(
    path.match(
      preview
        ? /^\/preview\/runs\/([^/]+)(?:\/settings)?\/?$/
        : /^\/runs\/([^/]+)(?:\/settings)?\/?$/,
    )?.[1] ?? null,
  )
  const inRuns = $derived(
    path === runsPath || path === `${runsPath}/` || !!runId || comparing,
  )
  let runs = $state<Run[]>([])
  let listLoading = $state(false)
  let listError = $state('')
  let run = $state<Run | null>(null)
  let loading = $state(false)
  let error = $state('')
  let notFound = $state(false)
  let formOpen = $state(false)
  let editing = $state<Run | null>(null)
  let deleteOpen = $state(false)
  let deleting = $state(false)
  let cloning = $state(false)
  let deleteError = $state('')
  let toast = $state('')
  let workspace: RunWorkspace | undefined = $state()
  let settingsDirty = $state(false)
  let settingsBusy = $state(false)
  let pendingNavigation: (() => void) | null = $state(null)
  let historyIndex = 0
  let restoringHistory = false
  let allowHistory = false
  let toastTimer: ReturnType<typeof setTimeout>

  onMount(() => {
    window.history.replaceState({ airlineIndex: historyIndex }, '')
    const pop = (event: PopStateEvent) => {
      if (restoringHistory) {
        restoringHistory = false
        return
      }
      const next = event.state?.airlineIndex ?? historyIndex
      const delta = next - historyIndex
      if (!allowHistory && (settingsDirty || settingsBusy) && delta) {
        restoringHistory = true
        window.history.go(-delta)
        if (!settingsBusy)
          pendingNavigation = () => {
            allowHistory = true
            window.history.go(delta)
          }
        return
      }
      allowHistory = false
      historyIndex = next
      path = window.location.pathname
    }
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (settingsDirty || settingsBusy) event.preventDefault()
    }
    window.addEventListener('beforeunload', beforeUnload)
    window.addEventListener('popstate', pop)
    return () => {
      window.removeEventListener('popstate', pop)
      window.removeEventListener('beforeunload', beforeUnload)
      clearTimeout(toastTimer)
    }
  })
  $effect(() => {
    const active = inRuns
    void listRetry
    void refresh
    if (!active) return
    const controller = new AbortController()
    void loadList(controller.signal)
    return () => controller.abort()
  })
  $effect(() => {
    const id = runId
    void refresh
    if (!id) {
      run = null
      loading = false
      error = ''
      notFound = false
      return
    }
    const controller = new AbortController()
    void loadRun(id, controller.signal)
    return () => controller.abort()
  })

  async function loadList(signal: AbortSignal) {
    listLoading = true
    listError = ''
    try {
      runs = await (await client).all(signal)
    } catch (e) {
      if (!signal.aborted)
        listError =
          e instanceof Error ? e.message : 'Не удалось загрузить список.'
    } finally {
      if (!signal.aborted) listLoading = false
    }
  }
  async function loadRun(id: string, signal: AbortSignal) {
    loading = true
    error = ''
    notFound = false
    run = null
    try {
      const loaded = await (await client).get(id, signal)
      if (!signal.aborted) run = loaded
    } catch (e) {
      if (signal.aborted) return
      notFound = e instanceof ApiError && e.status === 404
      error = e instanceof Error ? e.message : 'Не удалось загрузить прогон.'
    } finally {
      if (!signal.aborted) loading = false
    }
  }
  function applyRun(fresh: Run) {
    if (runId === fresh.id) {
      const launched = fresh.status !== 'DRAFT' && run?.status === 'DRAFT'
      const completed =
        fresh.status === 'FINISHED' && run && isActive(run.status)
      if (launched || completed) {
        settingsDirty = settingsBusy = false
        if (/\/settings\/?$/.test(path)) {
          path = `${runsPath}/${fresh.id}`
          window.history.replaceState({ airlineIndex: historyIndex }, '', path)
        }
      }
      run = fresh
    }
    runs = runs.map((item) => (item.id === fresh.id ? fresh : item))
  }
  function go(target: string) {
    if (target !== path)
      window.history.pushState({ airlineIndex: ++historyIndex }, '', target)
    path = target
    window.scrollTo({ top: 0 })
  }
  function navigate(event: MouseEvent, target: string) {
    if (
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      event.altKey ||
      event.button !== 0
    )
      return
    event.preventDefault()
    if (target !== path) protectNavigation(() => go(target))
  }
  function protectNavigation(action: () => void) {
    if (settingsBusy) return
    if (settingsDirty) pendingNavigation = action
    else action()
  }
  function leaveSettings() {
    const next = pendingNavigation
    pendingNavigation = null
    next?.()
  }
  $effect(() => {
    if (!run || run.id !== runId) {
      settingsDirty = false
      settingsBusy = false
    }
  })
  function notify(message: string) {
    toast = message
    clearTimeout(toastTimer)
    toastTimer = setTimeout(() => (toast = ''), 3500)
  }
  function openForm(existing: Run | null = null) {
    editing = existing
    formOpen = true
  }
  async function save(input: RunInput) {
    const updating = !!editing
    const saved = editing
      ? await (await client).update(editing.id, input)
      : await (await client).create(input)
    formOpen = false
    if (updating) {
      run = saved
      runs = runs.map((item) => (item.id === saved.id ? saved : item))
    } else {
      refresh += 1
      go(`${runsPath}/${saved.id}`)
    }
    notify(updating ? 'Изменения сохранены' : 'Прогон создан')
  }
  async function remove() {
    if (!run || deleting || isActive(run.status)) return
    deleting = true
    deleteError = ''
    try {
      await (await client).delete(run.id)
      deleteOpen = false
      refresh += 1
      go(runsPath)
      notify('Прогон удалён')
    } catch (e) {
      deleteError =
        e instanceof Error ? e.message : 'Не удалось удалить прогон.'
    } finally {
      deleting = false
    }
  }
  async function cloneRun(id: string) {
    if (cloning) return
    protectNavigation(() => void copyRun(id))
  }

  async function copyRun(id: string) {
    cloning = true
    try {
      const copy = await (await client).clone(id)
      refresh += 1
      go(`${runsPath}/${copy.id}/settings`)
      notify('Создан черновик с копией настроек')
    } catch (error) {
      notify(
        error instanceof Error
          ? error.message
          : 'Не удалось клонировать прогон.',
      )
    } finally {
      cloning = false
    }
  }
</script>

<svelte:head
  ><title
    >{run
      ? `${run.name} — Airlines`
      : inRuns
        ? 'Прогоны — Airlines'
        : 'Airlines'}</title
  ><meta
    name="description"
    content="Система проверки гипотез для авиакомпаний"
  /></svelte:head
>

{#if path === homePath}
  <div class="landing-shell">
    <main>
      <section class="landing-content">
        <div class="landing-symbol">
          <LogoMark size={76} />
        </div>
        <h1>Airlines</h1>
        <p class="landing-description">
          Система проверки гипотез<br class="desktop-break" /> для авиакомпаний
        </p>
        <a
          class="section-link"
          href={runsPath}
          onclick={(e) => navigate(e, runsPath)}
          >Прогоны<ArrowRight size={16} /></a
        >
      </section>
    </main>
    <footer class="landing-footer">
      <a
        class="quiet-link"
        href="https://airlines.arhr.tech/info"
        target="_blank"
        rel="noopener noreferrer">О проекте<ExternalLink size={13} /></a
      >
      {#if import.meta.env.DEV}
        <a class="quiet-link" href={preview ? '/' : '/preview/runs'}
          >{preview ? 'Выйти из примеров' : 'Примеры прогонов'}</a
        >
      {/if}
    </footer>
  </div>
{:else if inRuns}
  <div class="workspace" class:has-selection={!!runId || comparing}>
    <aside class="run-sidebar">
      <a
        href={homePath}
        class="brand"
        onclick={(e) => navigate(e, homePath)}
        aria-label="Airlines — главная"><LogoMark />Airlines</a
      >
      <div class="sidebar-heading">
        <h1>Прогоны</h1>
        <span class="run-count" aria-label="Всего прогонов"
          >{listLoading ? '…' : runs.length}</span
        >
        <button
          class="create-run"
          onclick={() =>
            protectNavigation(() => {
              if (runId) go(runsPath)
              openForm()
            })}
          aria-label="Новый прогон"
          title="Новый прогон"><Plus size={19} strokeWidth={1.6} /></button
        >
      </div>
      <nav class="run-navigation" aria-label="Список прогонов">
        {#if listLoading && !runs.length}<div
            class="sidebar-state"
            role="status"
          >
            <LoaderCircle size={16} class="spin" />Загружаем прогоны…
          </div>
        {:else if listError}<div class="sidebar-state sidebar-error">
            <p role="alert">{listError}</p>
            <button class="btn secondary" onclick={() => (listRetry += 1)}
              ><RotateCw size={14} />Попробовать снова</button
            >
          </div>
        {:else if runs.length}
          {#each runs as item (item.id)}<a
              class="run-entry"
              href="{runsPath}/{item.id}"
              aria-current={runId === item.id ? 'page' : undefined}
              title={item.name}
              onclick={(e) => navigate(e, `${runsPath}/${item.id}`)}
              ><span class="run-name">{item.name}</span><StatusBadge
                status={item.status}
              /></a
            >{/each}
        {:else}<p class="sidebar-empty">
            Пока нет прогонов.<br />Создайте первый, чтобы начать.
          </p>{/if}
      </nav>
      <footer class="sidebar-footer">
        {#if !listError}
          <a
            class="quiet-link"
            href={comparePath}
            aria-current={comparing ? 'page' : undefined}
            onclick={(event) => {
              compareInitial = null
              navigate(event, comparePath)
            }}>Сравнение прогонов<ArrowRight size={13} /></a
          >
        {/if}
        {#if preview}<div class="preview-note">
            <span>Примеры прогонов</span><a href="/runs">Выйти</a>
          </div>{/if}
        <a
          class="quiet-link"
          href="https://airlines.arhr.tech/info"
          target="_blank"
          rel="noopener noreferrer">О проекте<ExternalLink size={13} /></a
        >
      </footer>
    </aside>
    <main class="run-content">
      <div class="mobile-detail-header">
        <a href={runsPath} class="back" onclick={(e) => navigate(e, runsPath)}
          ><ArrowLeft size={16} />Все прогоны</a
        ><a
          href={homePath}
          class="mobile-home"
          aria-label="Airlines — главная"
          onclick={(e) => navigate(e, homePath)}><LogoMark size={28} /></a
        >
      </div>
      {#if comparing}
        {#await import('./lib/components/CompareRuns.svelte') then { default: CompareRuns }}
          <CompareRuns
            {runs}
            {client}
            demo={preview}
            {listLoading}
            {listError}
            onretrylist={() => (listRetry += 1)}
            initial={compareInitial}
            onclone={cloneRun}
          />
        {/await}
      {:else if !runId}
        <section class="welcome">
          <h2>
            {!listLoading && !listError && !runs.length
              ? 'Ваш первый прогон'
              : 'Выберите прогон'}
          </h2>
          <p>
            {!listLoading && !listError && !runs.length
              ? 'Создайте прогон, задайте имя и добавьте описание.'
              : 'Откройте прогон в списке слева или создайте новый.'}
          </p>
          <button
            class="btn secondary"
            onclick={() =>
              protectNavigation(() => {
                if (runId) go(runsPath)
                openForm()
              })}><Plus size={16} />Создать прогон</button
          >
        </section>
      {:else if loading}
        <div class="state-message" role="status">
          <LoaderCircle size={19} class="spin" />Загружаем прогон…
        </div>
      {:else if notFound}
        <section class="welcome">
          <h1>Прогон не найден</h1>
          <p>Возможно, он был удалён. Выберите другой прогон в списке.</p>
          <a
            class="btn secondary"
            href={runsPath}
            onclick={(e) => navigate(e, runsPath)}>К списку прогонов</a
          >
        </section>
      {:else if error}
        <section class="welcome">
          <h2>Не удалось загрузить прогон</h2>
          <p role="alert">{error}</p>
          <button class="btn secondary" onclick={() => (refresh += 1)}
            ><RotateCw size={16} />Попробовать снова</button
          >
        </section>
      {:else if run && run.id === runId}
        <article class="run-detail">
          <div class="detail-header">
            <div class="run-title-line">
              <h1>{run.name}</h1>
              <StatusBadge status={run.status} />
            </div>
            <div class="detail-actions">
              {#if run.status === 'FINISHED'}
                {@const id = run.id}
                <a
                  class="btn secondary"
                  href={comparePath}
                  onclick={(event) => {
                    compareInitial = id
                    navigate(event, comparePath)
                  }}>Сравнить</a
                >
                <button
                  class="btn secondary"
                  type="button"
                  disabled={cloning || settingsBusy}
                  onclick={() => cloneRun(id)}
                  ><Copy size={15} />Клонировать</button
                >
              {/if}
              <button
                class="btn secondary"
                disabled={settingsBusy}
                onclick={() => openForm(run)}
                ><Pencil size={15} />Изменить</button
              ><button
                class="btn tertiary icon-btn"
                onclick={() => {
                  deleteError = ''
                  deleteOpen = true
                }}
                disabled={settingsBusy || isActive(run.status)}
                title={isActive(run.status)
                  ? 'Сначала остановите прогон'
                  : undefined}
                aria-label="Удалить прогон"><Trash2 size={17} /></button
              >
            </div>
          </div>
          {#key run.id}
            <RunWorkspace
              {run}
              {client}
              {preview}
              simulationHref={`${runsPath}/${run.id}`}
              settingsHref={`${runsPath}/${run.id}/settings`}
              settingsSelected={/\/settings\/?$/.test(path)}
              bind:this={workspace}
              bind:dirty={settingsDirty}
              bind:busy={settingsBusy}
              onsaved={() => notify('Настройки сохранены')}
              onrun={applyRun}
              onnavigate={navigate}
              onmissing={() => {
                notFound = true
                run = null
              }}
            />
          {/key}
        </article>
      {/if}
    </main>
  </div>
{:else}
  <main class="welcome unknown-page">
    <h1>Страница не найдена</h1>
    <a
      class="btn secondary"
      href={homePath}
      onclick={(e) => navigate(e, homePath)}>На главную</a
    >
  </main>
{/if}

{#if pendingNavigation}
  <Modal
    titleId="leave-settings"
    busy={settingsBusy}
    onclose={() => (pendingNavigation = null)}
  >
    <div class="dialog-heading">
      <h2 id="leave-settings">Сохранить изменения перед выходом?</h2>
    </div>
    <div class="dialog-actions settings-dialog-actions">
      <button
        class="btn secondary"
        disabled={settingsBusy}
        onclick={() => (pendingNavigation = null)}>Остаться</button
      >
      <button
        class="btn secondary"
        disabled={settingsBusy}
        onclick={() => {
          settingsDirty = false
          leaveSettings()
        }}>Выйти без сохранения</button
      >
      {#if run?.status === 'DRAFT'}
        <button
          class="btn"
          disabled={settingsBusy}
          onclick={async () => {
            const saved = await workspace?.save()
            if (saved) leaveSettings()
            else pendingNavigation = null
          }}>{settingsBusy ? 'Сохранение…' : 'Сохранить и перейти'}</button
        >
      {/if}
    </div>
  </Modal>
{/if}
{#if formOpen}<RunForm
    run={editing}
    onsave={save}
    onclose={() => (formOpen = false)}
  />{/if}
{#if deleteOpen && run}
  <Modal
    titleId="delete-title"
    onclose={() => (deleteOpen = false)}
    busy={deleting}
  >
    <div class="dialog-heading"><h2 id="delete-title">Удалить прогон?</h2></div>
    <p class="dialog-intro">
      Прогон «{run.name}» будет удалён. Это действие нельзя отменить.
    </p>
    {#if deleteError}<p class="error-banner" role="alert">{deleteError}</p>{/if}
    <div class="dialog-actions">
      <button
        class="btn secondary"
        onclick={() => (deleteOpen = false)}
        disabled={deleting}>Отмена</button
      ><button class="btn danger" onclick={remove} disabled={deleting}
        >{#if deleting}<LoaderCircle
            size={16}
            class="spin"
          />Удаление…{:else}Удалить прогон{/if}</button
      >
    </div>
  </Modal>
{/if}
<div class="toast" role="status" aria-live="polite" hidden={!toast}>
  {toast}
</div>
