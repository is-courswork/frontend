<script lang="ts">
  import { onMount } from 'svelte'
  import LoaderCircle from '@lucide/svelte/icons/loader-circle'
  import Pause from '@lucide/svelte/icons/pause'
  import Play from '@lucide/svelte/icons/play'
  import Square from '@lucide/svelte/icons/square'
  import { ApiError, type api } from '../api'
  import { cabins, cabinNames } from '../settings'
  import { formatCount, formatMoney } from '../simulation-format'
  import {
    observeSimulation,
    simulationApi,
    type Command,
    type Connection,
    type LiveStatus,
    type Phase,
    type Snapshot,
    type Speed,
    type TerminalStatus,
  } from '../simulation'
  import SimulationTimeline from './SimulationTimeline.svelte'
  import SimulationChart from './SimulationChart.svelte'
  import SimulationCabin from './SimulationCabin.svelte'
  import Modal from './Modal.svelte'

  let {
    runId,
    client,
    onstatus,
    onterminal,
  }: {
    runId: string
    client: Promise<typeof api>
    onstatus: (status: LiveStatus) => void
    onterminal: (status: TerminalStatus) => void
  } = $props()

  const phases: Record<Phase, string> = {
    PREPARING: 'Подготовка',
    SALES: 'Продажа билетов',
    CHECK_IN: 'Регистрация',
    CHECK_IN_CLOSED: 'Регистрация закрыта',
  }
  const speeds: { mode: Speed; label: string }[] = [
    { mode: 'X1', label: '×1' },
    { mode: 'X10', label: '×10' },
    { mode: 'X100', label: '×100' },
    { mode: 'MAX', label: 'Макс.' },
  ]

  let snapshot = $state.raw<Snapshot | null>(null)
  let connection = $state<Connection>('connecting')
  let actionError = $state('')
  let cancelOpen = $state(false)
  let busy = $state(false)
  let pending = $state<{ command: Command; key: string } | null>(null)
  const lifetime = new AbortController()

  const registration = $derived(
    snapshot?.phase === 'CHECK_IN' || snapshot?.phase === 'CHECK_IN_CLOSED',
  )

  onMount(() => {
    const stop = observeSimulation(runId, {
      readStatus: async (signal) =>
        (await (await client).get(runId, signal)).status,
      onConnection: (state) => (connection = state),
      onSnapshot: (state) => {
        snapshot = state
        onstatus(state.status)
      },
      onTerminal: onterminal,
    })
    return () => {
      stop()
      lifetime.abort()
    }
  })

  function send(command: Command) {
    if (busy || pending) return
    pending = { command, key: crypto.randomUUID() }
    void submit()
  }

  async function submit() {
    if (busy || !pending) return
    const { command, key } = pending
    busy = true
    actionError = ''
    try {
      await simulationApi.command(runId, command, key, lifetime.signal)
      pending = null
    } catch (error) {
      if (lifetime.signal.aborted) return
      if (
        error instanceof ApiError &&
        (error.status === 0 || error.status >= 500)
      ) {
        actionError =
          'Подтверждение команды задерживается. Можно повторить запрос.'
      } else {
        pending = null
        actionError =
          error instanceof Error
            ? error.message
            : 'Не удалось выполнить команду.'
      }
    } finally {
      busy = false
    }
  }
</script>

{#if snapshot}
  <div class="simulation-dashboard">
    <div class="simulation-overview">
      <section
        class="simulation-panel sim-balance"
        aria-labelledby="sim-balance-heading"
      >
        <h3 id="sim-balance-heading">Выручка авиакомпании</h3>
        <p data-testid="simulation-balance">
          {formatMoney(snapshot.airlineBalance)}
        </p>
      </section>
      <section class="simulation-panel live-timeline" aria-label="Время рейса">
        <div class="sim-timeline-header">
          <div class="simulation-controls">
            <div
              class="simulation-speed"
              role="group"
              aria-label="Скорость симуляции"
            >
              {#each speeds as option (option.mode)}
                <button
                  type="button"
                  aria-pressed={snapshot.speed === option.mode}
                  disabled={!!pending}
                  onclick={() => send({ action: 'speed', mode: option.mode })}
                  >{option.label}</button
                >
              {/each}
            </div>
            <div class="simulation-actions">
              <button
                type="button"
                class="btn sim-play"
                disabled={!!pending}
                onclick={() =>
                  send({
                    action: snapshot?.status === 'PAUSED' ? 'resume' : 'pause',
                  })}
              >
                {#if busy && (pending?.command.action === 'pause' || pending?.command.action === 'resume')}
                  <LoaderCircle size={15} class="spin" />
                {:else if snapshot.status === 'PAUSED'}<Play size={15} />
                {:else}<Pause size={15} />{/if}
                {snapshot.status === 'PAUSED' ? 'Продолжить' : 'Пауза'}
              </button>
              <button
                type="button"
                class="btn secondary icon-btn sim-stop"
                title="Отменить прогон"
                aria-label="Отменить прогон"
                disabled={!!pending}
                onclick={() => (cancelOpen = true)}
              >
                <Square size={14} />
              </button>
            </div>
          </div>
        </div>
        {#if connection === 'reconnecting'}
          <p class="simulation-connection" role="status">
            <LoaderCircle size={14} class="spin" />Восстанавливаем связь ·
            показаны последние данные
          </p>
        {/if}
        {#if actionError}
          <div class="simulation-action-error">
            <p role="alert">{actionError}</p>
            {#if pending}<button
                class="btn secondary"
                type="button"
                disabled={busy}
                onclick={submit}>Повторить запрос</button
              >{/if}
          </div>
        {:else if busy && (pending?.command.action === 'speed' || pending?.command.action === 'cancel')}
          <p class="simulation-connection" role="status">
            <LoaderCircle size={14} class="spin" />{pending.command.action ===
            'cancel'
              ? 'Отменяем прогон…'
              : 'Меняем скорость…'}
          </p>
        {/if}
        <SimulationTimeline
          timeline={snapshot.timeline}
          now={snapshot.now}
          phase={phases[snapshot.phase]}
          paused={snapshot.status === 'PAUSED'}
        />
      </section>
    </div>

    <section
      class="simulation-panel sim-sales"
      aria-labelledby="sim-sales-heading"
    >
      <div class="sim-section-heading">
        <h3 id="sim-sales-heading">
          {registration ? 'Регистрация' : 'Продажи'}
        </h3>
      </div>
      <div class="simulation-classes">
        {#each cabins as cabin (cabin)}
          {@const data = snapshot.classes[cabin]}
          {#if data}
            <div class="simulation-class {cabin}">
              <h4><i aria-hidden="true"></i>{cabinNames[cabin]}</h4>
              {#if registration}
                <dl>
                  <div>
                    <dt>Назначенные кресла</dt>
                    <dd>
                      {formatCount(data.checkedIn)}
                      <small>/ {formatCount(data.capacity)}</small>
                    </dd>
                  </div>
                  <div>
                    <dt>Отказано в посадке</dt>
                    <dd>{formatCount(data.deniedBoarding)}</dd>
                  </div>
                  {#if data.noShows !== null}<div>
                      <dt>Не явились</dt>
                      <dd>{formatCount(data.noShows)}</dd>
                    </div>{/if}
                </dl>
              {/if}
              <div class="simulation-charts">
                <SimulationChart
                  label="Текущая цена"
                  value={data.lastOfferedPrice === null
                    ? '—'
                    : formatMoney(data.lastOfferedPrice)}
                  {cabin}
                  points={snapshot.series[cabin]?.offeredPrice ?? []}
                  start={snapshot.timeline.salesStart}
                  end={snapshot.timeline.departure}
                  now={snapshot.now}
                  currency
                  showTime={false}
                />
                <SimulationChart
                  label="Проданные билеты"
                  value={formatCount(data.activeTickets)}
                  limit={snapshot.phase === 'SALES'
                    ? data.salesLimit
                    : undefined}
                  {cabin}
                  points={snapshot.series[cabin]?.activeTickets ?? []}
                  start={snapshot.timeline.salesStart}
                  end={snapshot.timeline.departure}
                  now={snapshot.now}
                />
              </div>
            </div>
          {/if}
        {/each}
      </div>
    </section>

    <SimulationCabin seats={snapshot.seats} classes={snapshot.classes} />
  </div>
{:else}
  <div class="state-message" role="status">
    <LoaderCircle size={18} class="spin" />
    {connection === 'reconnecting'
      ? 'Восстанавливаем связь с симулятором…'
      : 'Подключаемся к симуляции…'}
  </div>
{/if}

{#if cancelOpen}
  <Modal titleId="cancel-simulation" onclose={() => (cancelOpen = false)}>
    <div class="dialog-heading">
      <h2 id="cancel-simulation">Отменить прогон?</h2>
    </div>
    <p class="dialog-intro">
      Продолжить этот прогон после отмены будет невозможно.
    </p>
    <div class="dialog-actions">
      <button
        type="button"
        class="btn secondary"
        onclick={() => (cancelOpen = false)}>Оставить прогон</button
      >
      <button
        type="button"
        class="btn danger"
        onclick={() => {
          cancelOpen = false
          send({ action: 'cancel' })
        }}>Отменить прогон</button
      >
    </div>
  </Modal>
{/if}
