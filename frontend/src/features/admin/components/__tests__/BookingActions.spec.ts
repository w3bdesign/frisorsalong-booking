import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import BookingActions from '../BookingActions.vue'
import type { BookingView } from '@/types'

const booking = (status: BookingView['status']): BookingView => ({
  id: 'b1',
  customerName: 'Kari',
  employeeName: 'Ola',
  serviceName: 'Klipp',
  startTime: '2030-01-01T10:00:00Z',
  status,
})

const labels = (wrapper: ReturnType<typeof mount>) =>
  wrapper.findAll('button').map((button) => button.text())

describe('BookingActions', () => {
  it('offers confirm for a pending booking', () => {
    const wrapper = mount(BookingActions, { props: { booking: booking('PENDING') } })
    expect(labels(wrapper)).toEqual(['Bekreft', 'Rediger', 'Kanseller'])
  })

  it('offers complete for a confirmed booking, also when the status is lower-case', () => {
    const wrapper = mount(BookingActions, {
      props: { booking: { ...booking('CONFIRMED'), status: 'confirmed' as BookingView['status'] } },
    })
    expect(labels(wrapper)).toEqual(['Fullfør', 'Rediger', 'Kanseller'])
  })

  it('names the customer in every button label for screen readers', () => {
    const wrapper = mount(BookingActions, { props: { booking: booking('PENDING') } })
    for (const button of wrapper.findAll('button')) {
      expect(button.attributes('aria-label')).toContain('Kari')
    }
  })

  it('emits one event per action', async () => {
    const pending = mount(BookingActions, { props: { booking: booking('PENDING') } })
    const [confirm, edit, cancel] = pending.findAll('button')
    await confirm.trigger('click')
    await edit.trigger('click')
    await cancel.trigger('click')
    expect(Object.keys(pending.emitted())).toEqual(
      expect.arrayContaining(['confirm', 'edit', 'cancel']),
    )

    const confirmed = mount(BookingActions, { props: { booking: booking('CONFIRMED') } })
    await confirmed.findAll('button')[0].trigger('click')
    expect(confirmed.emitted('complete')).toHaveLength(1)
  })

  it('aligns to the start by default and to the end in the table', () => {
    const start = mount(BookingActions, { props: { booking: booking('PENDING') } })
    expect(start.classes()).not.toContain('justify-end')

    const end = mount(BookingActions, { props: { booking: booking('PENDING'), align: 'end' } })
    expect(end.classes()).toContain('justify-end')
  })
})
