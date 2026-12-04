<script lang="ts">
  import ArrowLeft from '@lucide/svelte/icons/arrow-left'
  import ArrowRight from '@lucide/svelte/icons/arrow-right'
  import { cabins, cabinNames, type Cabin } from '../settings'
  import type { Seat, Snapshot } from '../simulation'

  let { seats, classes }: { seats: Seat[]; classes: Snapshot['classes'] } =
    $props()
  let filter = $state<Cabin | null>(null)
  let page = $state(0)
  const pageSize = 180
  const order = new Intl.Collator('ru', { numeric: true })
  const all = $derived(
    [...seats].sort((a, b) =>
      a.cabinClass === b.cabinClass
        ? order.compare(a.seatNumber, b.seatNumber)
        : a.cabinClass === 'BUSINESS'
          ? -1
          : 1,
    ),
  )
  const filtered = $derived(
    filter ? all.filter((seat) => seat.cabinClass === filter) : all,
  )
  const shown = $derived(filtered.slice(page * pageSize, (page + 1) * pageSize))
  const layout = $derived(
    [...cabins].reverse().map((cabin) => {
      const items = shown.filter((seat) => seat.cabinClass === cabin)
      const width = cabin === 'BUSINESS' ? 4 : 6
      const rows = Array.from(
        { length: Math.ceil(items.length / width) },
        (_, row) => items.slice(row * width, (row + 1) * width),
      )
      return { cabin, rows, aisle: width / 2 }
    }),
  )

  function select(cabin: Cabin) {
    filter = filter === cabin ? null : cabin
    page = 0
  }
</script>

<section
  class="simulation-panel live-cabin"
  aria-labelledby="live-cabin-heading"
>
  <div class="sim-section-heading">
    <h3 id="live-cabin-heading">Салон</h3>
    <div class="map-legend" aria-label="Показать класс обслуживания">
      {#each cabins as cabin (cabin)}
        {#if classes[cabin]}<button
            type="button"
            class={cabin}
            aria-pressed={filter === cabin}
            onclick={() => select(cabin)}
          >
            {cabinNames[cabin]}
          </button>{/if}
      {/each}
    </div>
  </div>
  {#if shown.length}
    <!-- svelte-ignore a11y_no_noninteractive_tabindex (keyboard scrolling) -->
    <div
      class="map-scroll"
      tabindex="0"
      role="region"
      aria-label="Схема кресел"
    >
      <div class="fuselage">
        <span class="cockpit" aria-hidden="true"></span>
        {#each layout as section (section.cabin)}
          {#if section.rows.length}
            <div class="seat-zone {section.cabin}">
              {#each section.rows as row (row[0].seatId)}
                <span class="seat-row">
                  {#each row as seat, column (seat.seatId)}
                    <i
                      class:across={column === section.aisle}
                      class:occupied={seat.occupied}
                      data-seat-number={seat.seatNumber}
                      title={`${seat.seatNumber} · ${seat.occupied ? 'занято' : 'свободно'}`}
                    ></i>
                  {/each}
                </span>
              {/each}
            </div>
          {/if}
        {/each}
      </div>
    </div>
    <div class="cabin-footnote">
      <span><i></i> Свободно</span><span><i class="occupied"></i> Занято</span>
      {#if filtered.length > pageSize}
        <div class="cabin-pages">
          <button
            type="button"
            aria-label="Предыдущие места"
            disabled={!page}
            onclick={() => page--}><ArrowLeft size={14} /></button
          >
          <span
            >{page * pageSize + 1}–{Math.min(
              filtered.length,
              (page + 1) * pageSize,
            )} из {filtered.length}</span
          >
          <button
            type="button"
            aria-label="Следующие места"
            disabled={(page + 1) * pageSize >= filtered.length}
            onclick={() => page++}><ArrowRight size={14} /></button
          >
        </div>
      {/if}
    </div>
  {:else}
    <p class="simulation-muted">В салоне пока нет мест.</p>
  {/if}
</section>
