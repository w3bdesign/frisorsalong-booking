import { describe, expect, it } from 'vitest'
import { describeNextOpening } from '../opening'

// Monday 9 February 2026, 20:00 in Oslo (UTC+1).
const now = new Date('2026-02-09T19:00:00Z')

describe('describeNextOpening', () => {
  it('says today and tomorrow in words', () => {
    expect(describeNextOpening({ date: '2026-02-09', weekday: 'monday', time: '21:00' }, now)).toBe('i dag kl. 21:00')
    expect(describeNextOpening({ date: '2026-02-10', weekday: 'tuesday', time: '09:00' }, now)).toBe('i morgen kl. 09:00')
  })

  it('uses the weekday within a week', () => {
    expect(describeNextOpening({ date: '2026-02-14', weekday: 'saturday', time: '10:00' }, now)).toBe('lørdag kl. 10:00')
  })

  it('adds the date further ahead', () => {
    expect(describeNextOpening({ date: '2026-02-16', weekday: 'monday', time: '09:00' }, now)).toBe('mandag 16. februar kl. 09:00')
  })

  it('uses the Oslo date, which can be a day ahead of UTC', () => {
    // 23:30 UTC is already Tuesday in Oslo.
    const lateEvening = new Date('2026-02-09T23:30:00Z')
    expect(describeNextOpening({ date: '2026-02-10', weekday: 'tuesday', time: '09:00' }, lateEvening)).toBe('i dag kl. 09:00')
  })

  it('defaults to now', () => {
    expect(describeNextOpening({ date: '2099-01-05', weekday: 'monday', time: '09:00' })).toBe('mandag 5. januar kl. 09:00')
  })
})
