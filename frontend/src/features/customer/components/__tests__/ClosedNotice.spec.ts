import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import ClosedNotice from '../ClosedNotice.vue'
import type { ShopStatus } from '../../stores/shop-status'

vi.mock('../../opening', () => ({ describeNextOpening: () => 'i morgen kl. 09:00' }))

const status = (overrides: Partial<ShopStatus>): ShopStatus => ({
  shopName: 'Frisørsalong',
  privacyContact: '',
  openingHours: {} as ShopStatus['openingHours'],
  isOpen: false,
  acceptsWalkIns: false,
  closesAt: null,
  joinUntil: null,
  nextOpening: null,
  ...overrides,
})

describe('ClosedNotice', () => {
  it('says when a closed salon opens again', () => {
    const wrapper = mount(ClosedNotice, {
      props: { status: status({ nextOpening: { date: '2026-02-10', weekday: 'tuesday', time: '09:00' } }) },
    })
    expect(wrapper.find('h2').text()).toBe('Salongen er stengt nå')
    expect(wrapper.text()).toContain('Vi åpner i morgen kl. 09:00. Velkommen da!')
  })

  it('explains that the queue has closed for the day while the salon is still open', () => {
    const wrapper = mount(ClosedNotice, { props: { status: status({ isOpen: true, closesAt: '17:00' }) } })
    expect(wrapper.find('h2').text()).toBe('Køen er stengt for i dag')
    expect(wrapper.text()).toContain('Vi tar ikke imot flere i køen i dag.')
  })

  it('points to the salon when no opening is planned', () => {
    const wrapper = mount(ClosedNotice, { props: { status: status({}) } })
    expect(wrapper.text()).toContain('Se oppslag i salongen')
  })
})
