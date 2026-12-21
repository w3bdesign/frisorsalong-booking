const nok = new Intl.NumberFormat('nb-NO', { style: 'currency', currency: 'NOK' })

/** Formats a price from the API (number or numeric string) as Norwegian kroner. */
export function formatPrice(value: number | string | null | undefined): string {
  const amount = typeof value === 'number' ? value : Number.parseFloat(value ?? '')
  return nok.format(Number.isFinite(amount) ? amount : 0)
}

const osloClock = new Intl.DateTimeFormat('nb-NO', {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  timeZone: 'Europe/Oslo',
  hourCycle: 'h23',
})

/** Wall-clock time in the salon's time zone, e.g. "14:05:09". */
export function formatClock(date: Date): string {
  return osloClock.format(date)
}

/** "1 frisør på jobb", "2 frisører på jobb". */
export function staffOnDuty(count: number): string {
  return `${count} ${count === 1 ? 'frisør' : 'frisører'} på jobb`
}
