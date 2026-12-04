const integer = new Intl.NumberFormat('ru-RU')

export const date = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
})

export const clock = new Intl.DateTimeFormat('ru-RU', {
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'UTC',
})

export const formatCount = (value: number) => integer.format(value)

export function formatMoney(value: string) {
  const negative = value.startsWith('-')
  const [whole, fraction] = value.replace(/^-/, '').split('.')
  return `${negative ? '−' : ''}${integer.format(BigInt(whole))}${fraction && fraction !== '00' ? ',' + fraction : ''} ₽`
}
