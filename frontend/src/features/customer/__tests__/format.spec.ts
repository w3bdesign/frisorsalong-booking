import { describe, it, expect } from 'vitest'
import { formatPrice, staffOnDuty } from '../format'

const nok = (value: number) =>
  new Intl.NumberFormat('nb-NO', { style: 'currency', currency: 'NOK' }).format(value)

describe('formatPrice', () => {
  it.each([
    [299, nok(299)],
    ['399.00', nok(399)],
    [null, nok(0)],
    [undefined, nok(0)],
    ['not a number', nok(0)],
  ])('formats %p', (input, expected) => {
    expect(formatPrice(input)).toBe(expected)
  })
})

describe('staffOnDuty', () => {
  it('uses the singular for one hairdresser', () => {
    expect(staffOnDuty(1)).toBe('1 frisør på jobb')
    expect(staffOnDuty(0)).toBe('0 frisører på jobb')
    expect(staffOnDuty(3)).toBe('3 frisører på jobb')
  })
})
