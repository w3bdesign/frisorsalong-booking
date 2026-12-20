import { describe, it, expect } from 'vitest'
import { formatClock } from '../format'

describe('formatClock', () => {
  it('shows salon (Oslo) time regardless of the host time zone', () => {
    expect(formatClock(new Date('2024-01-01T11:05:09Z'))).toBe('12:05:09')
    expect(formatClock(new Date('2024-07-01T10:05:09Z'))).toBe('12:05:09')
  })
})
