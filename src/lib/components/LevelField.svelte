<script lang="ts">
  import ChevronDown from '@lucide/svelte/icons/chevron-down'
  import type { Field } from '../settings'

  let {
    field,
    value,
    editable,
    error,
    onchange,
    onblur,
  }: {
    field: Field
    value: string
    editable: boolean
    error?: string
    onchange: (text: string) => void
    onblur: () => void
  } = $props()

  const presets = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2]
  const demand = [
    'Очень низкий',
    'Низкий',
    'Пониженный',
    'Базовый',
    'Повышенный',
    'Высокий',
    'Очень высокий',
  ]
  const weight = [
    'Очень слабое',
    'Слабое',
    'Пониженное',
    'Базовое',
    'Повышенное',
    'Сильное',
    'Очень сильное',
  ]
  const names = $derived(
    field.key === 'simulation.demand_multiplier' ? demand : weight,
  )
  const numeric = $derived(
    /^\d+(?:[.,]\d+)?$/.test(value.trim())
      ? Number(value.replace(',', '.'))
      : NaN,
  )
  const level = $derived(
    Number.isNaN(numeric)
      ? -1
      : numeric === 1
        ? 3
        : numeric < 0.375
          ? 0
          : numeric < 0.625
            ? 1
            : numeric < 1
              ? 2
              : numeric < 1.375
                ? 4
                : numeric < 1.75
                  ? 5
                  : 6,
  )
  let open = $state(false)
  let active = $state(-1)
  let original = ''
  let input: HTMLInputElement
  function expand() {
    if (!editable || open) return
    original = value
    active = -1
    open = true
  }
  function choose(index: number) {
    onchange(String(presets[index]).replace('.', ','))
    open = false
    active = -1
  }
  function keys(e: KeyboardEvent) {
    if (!editable) return
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      expand()
      const delta = e.key === 'ArrowDown' ? 1 : -1
      active =
        active < 0
          ? delta > 0
            ? 0
            : presets.length - 1
          : (active + delta + presets.length) % presets.length
      document
        .getElementById(field.key + '-level-' + active)
        ?.scrollIntoView({ block: 'nearest' })
    } else if (e.key === 'Escape' && open) {
      e.preventDefault()
      onchange(original)
      open = false
    } else if (e.key === 'Enter') {
      e.preventDefault()
      if (open && active >= 0) choose(active)
      else open = false
      onblur()
    }
  }
</script>

<div class="field level-field" data-level={level}>
  <label for={field.key}>{field.label}</label>
  <div class="level-control">
    <i aria-hidden="true"></i>
    <input
      id={field.key}
      bind:this={input}
      role="combobox"
      aria-expanded={open && editable}
      aria-controls={open && editable ? field.key + '-levels' : undefined}
      aria-activedescendant={open && active >= 0
        ? field.key + '-level-' + active
        : undefined}
      aria-autocomplete="list"
      aria-invalid={!!error}
      aria-describedby={field.key + '-description'}
      autocomplete="off"
      inputmode="decimal"
      readonly={!editable}
      {value}
      onfocus={expand}
      onclick={expand}
      onkeydown={keys}
      oninput={(e) => {
        expand()
        active = -1
        onchange(e.currentTarget.value)
      }}
      onblur={() => {
        open = false
        onblur()
      }}
    />
    <span class="level-caption"
      >{names[level] ?? ''}{#if editable}<ChevronDown size={14} />{/if}</span
    >
    {#if open && editable}
      <ul
        role="listbox"
        id={field.key + '-levels'}
        aria-label={field.label}
        class="level-list"
      >
        {#each presets as preset, index}
          <li role="presentation">
            <button
              type="button"
              role="option"
              tabindex="-1"
              id={field.key + '-level-' + index}
              aria-selected={numeric === preset}
              class:active={active === index}
              data-level={index}
              onpointerdown={(e) => e.preventDefault()}
              onclick={() => choose(index)}
            >
              <i aria-hidden="true"></i><span>{names[index]}</span><b
                >{String(preset).replace('.', ',')}</b
              >
            </button>
          </li>
        {/each}
      </ul>
    {/if}
  </div>
  <small id={field.key + '-description'} class:error-text={!!error}
    >{error || field.hint || ''}</small
  >
</div>
