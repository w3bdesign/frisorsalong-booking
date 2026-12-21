import { WEEKDAY_LABELS, type Weekday } from '@/lib/weekdays'

export interface NextOpening {
  /** YYYY-MM-DD in Oslo */
  date: string
  weekday: Weekday
  /** HH:MM */
  time: string
}

// en-CA formats dates as YYYY-MM-DD, the same form the API uses.
const osloDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Oslo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})
const dayAndMonth = new Intl.DateTimeFormat('nb-NO', { day: 'numeric', month: 'long', timeZone: 'UTC' })

const toUtcDate = (date: string): Date => {
  const [year, month, day] = date.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day))
}

const addDays = (date: string, days: number): string =>
  new Date(toUtcDate(date).getTime() + days * 86_400_000).toISOString().slice(0, 10)

/**
 * When the salon opens next, in words: "i dag kl. 09:00", "i morgen kl. 09:00",
 * "tirsdag kl. 09:00" within a week, or "fredag 25. desember kl. 09:00".
 */
export function describeNextOpening(next: NextOpening, now: Date = new Date()): string {
  const today = osloDate.format(now)
  const weekday = WEEKDAY_LABELS[next.weekday].toLowerCase()
  if (next.date === today) return `i dag kl. ${next.time}`
  if (next.date === addDays(today, 1)) return `i morgen kl. ${next.time}`
  if (next.date <= addDays(today, 6)) return `${weekday} kl. ${next.time}`
  return `${weekday} ${dayAndMonth.format(toUtcDate(next.date))} kl. ${next.time}`
}
