import { describe, it, expect } from 'vitest'
import { formatPrice } from '../format'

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
