<script lang="ts">
  import {
    cabins,
    cabinNames,
    cabinFields,
    seatField,
    seatCount,
    type Cabin,
    type Values,
  } from '../settings'
  let { values, onopen }: { values: Values; onopen: (cabin: Cabin) => void } =
    $props()
  let wanted = $state<Cabin>('ECONOMY')
  const layout = $derived(
    [...cabins].reverse().map((cabin) => ({
      cabin,
      count: seatCount(values[seatField(cabin).key]),
      perRow: cabin === 'BUSINESS' ? 4 : 6,
    })),
  )
  const selected = $derived(
    layout.find((item) => item.cabin === wanted && item.count) ??
      layout.find((item) => item.count),
  )
  const total = $derived(
    layout.reduce((sum, item) => sum + (item.count ?? 0), 0),
  )
  const complete = $derived(layout.every((item) => item.count !== null))
  const detailed = $derived(total <= 240)
  const fields = $derived(selected && cabinFields(selected.cabin))
  function format(value = '') {
    const [whole, fraction] = value.trim().split(/[.,]/)
    const integer = whole.replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0')
    return fraction ? integer + ',' + fraction : integer
  }
  const money = (value?: string) =>
    format(value) ? format(value) + ' ₽' : 'Не указано'
</script>

<div class="cabin-map">
  <div class="map-header">
    <div>
      <strong>Вместимость салона</strong>
      <p>
        {complete
          ? 'Всего мест · ' + format(String(total))
          : 'Укажите вместимость обоих классов'}
      </p>
    </div>
    <div class="map-legend" aria-label="Класс салона">
      {#each layout as item (item.cabin)}
        <button
          type="button"
          class={item.cabin}
          disabled={!item.count}
          aria-pressed={selected?.cabin === item.cabin}
          onclick={() => (wanted = item.cabin)}
        >
          <span>{cabinNames[item.cabin]}</span><b
            >{item.count === null ? '—' : format(String(item.count))}</b
          >
        </button>
      {/each}
    </div>
  </div>
  {#if selected}
    {#if !detailed}
      <div class="capacity-meter" aria-label="Распределение мест по классам">
        {#each layout as item}
          {#if item.count}<button
              type="button"
              class={item.cabin}
              style:width={(item.count / total) * 100 + '%'}
              aria-label={cabinNames[item.cabin] + ', мест: ' + item.count}
              aria-pressed={selected.cabin === item.cabin}
              onclick={() => (wanted = item.cabin)}
            ></button>{/if}
        {/each}
      </div>
      <p class="map-scale-note">
        Длина каждой зоны соответствует доле мест класса.
      </p>
    {:else}
      <!-- svelte-ignore a11y_no_noninteractive_tabindex (keyboard scrolling) -->
      <div
        class="map-scroll"
        tabindex="0"
        role="region"
        aria-label="Расположение кресел"
      >
        <div class="fuselage">
          <span class="cockpit" aria-hidden="true"></span>
          {#each layout as item (item.cabin)}
            {#if item.count}
              {@const visible = item.count}
              {@const half = item.perRow / 2}
              <button
                type="button"
                tabindex="-1"
                class={'seat-zone ' + item.cabin}
                aria-hidden="true"
                class:chosen={selected.cabin === item.cabin}
                onclick={() => (wanted = item.cabin)}
              >
                {#each Array(Math.ceil(visible / item.perRow)) as _, row (row)}
                  <span class="seat-row">
                    {#each Array(item.perRow) as _, column (column)}
                      <i
                        class:across={column === half}
                        class:empty-seat={row * item.perRow + column >= visible}
                      ></i>
                    {/each}
                  </span>
                {/each}
              </button>
            {/if}
          {/each}
        </div>
      </div>
      <p class="map-scale-note">Одно кресло на схеме — одно место.</p>
    {/if}
  {:else}
    <p class="map-empty">
      {layout.some((item) => item.count === null)
        ? 'Задайте вместимость в секциях «Эконом» и «Бизнес».'
        : 'В салоне пока нет мест.'}
    </p>
  {/if}
  {#if selected && fields}
    {@const extra =
      values[fields.overKey] === 'true'
        ? seatCount(values[fields.extra[0].key])
        : 0}
    <div class="map-summary">
      <dl>
        <div>
          <dt>Вместимость</dt>
          <dd>{format(String(selected.count))} мест</dd>
        </div>
        <div>
          <dt>Базовая цена</dt>
          <dd>{money(values[fields.base.key])}</dd>
        </div>
        {#if values[fields.dynamicKey] === 'true'}
          <div>
            <dt>Диапазон цен</dt>
            <dd>
              {values[fields.dynamic[0].key] && values[fields.dynamic[1].key]
                ? format(values[fields.dynamic[0].key]) +
                  '–' +
                  money(values[fields.dynamic[1].key])
                : 'Не указано'}
            </dd>
          </div>
        {/if}
        <div>
          <dt>Лимит продажи</dt>
          <dd>
            {extra === null
              ? 'Не указано'
              : 'До ' +
                format(String((selected.count ?? 0) + extra)) +
                ' билетов'}
          </dd>
        </div>
        {#if values[fields.overKey] === 'true'}
          <div>
            <dt>Компенсация</dt>
            <dd>{money(values[fields.extra[1].key])}</dd>
          </div>
        {/if}
      </dl>
      <button
        type="button"
        class="quiet-link"
        onclick={() => selected && onopen(selected.cabin)}
        >{selected.cabin === 'ECONOMY'
          ? 'К настройкам эконома'
          : 'К настройкам бизнеса'} ↓</button
      >
    </div>
  {/if}
</div>
