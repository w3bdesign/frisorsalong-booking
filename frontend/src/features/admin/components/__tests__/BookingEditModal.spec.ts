import { describe, it, expect, vi } from 'vitest'
import { must } from '@/__tests__/must'
import { mount } from '@vue/test-utils'
import BookingEditModal from '../BookingEditModal.vue'
import type { BookingView } from '@/types'

const booking = (overrides: Partial<BookingView> = {}): BookingView => ({
  id: 'b1',
  customerName: 'Kari Nordmann',
  employeeName: 'Ola Frisør',
  serviceName: 'Standard Klipp',
  startTime: '2024-06-01T10:30:00Z',
  status: 'PENDING',
  notes: 'Kort på sidene',
  ...overrides,
})

describe('BookingEditModal', () => {
  it('renders nothing when closed', () => {
    const wrapper = mount(BookingEditModal, { props: { isOpen: false, booking: booking() } })

    expect(wrapper.text()).toBe('')
  })

  it('shows empty defaults when no booking is selected', () => {
    const wrapper = mount(BookingEditModal, { props: { isOpen: true, booking: null } })

    expect(wrapper.text()).toContain('Rediger bestilling')
    expect((wrapper.find('select').element as HTMLSelectElement).value).toBe('PENDING')
    expect((wrapper.find('input').element as HTMLInputElement).value).toBe('')
    expect((wrapper.find('textarea').element as HTMLTextAreaElement).value).toBe('')
  })

  it('prefills the form from the booking and normalises the status', () => {
    const wrapper = mount(BookingEditModal, {
      props: { isOpen: true, booking: booking({ status: 'confirmed' as BookingView['status'] }) },
    })

    expect((wrapper.find('select').element as HTMLSelectElement).value).toBe('CONFIRMED')
    expect((wrapper.find('input').element as HTMLInputElement).value).toBe('2024-06-01T10:30')
    expect((wrapper.find('textarea').element as HTMLTextAreaElement).value).toBe('Kort på sidene')
  })

  it('updates the form when a different booking is passed in', async () => {
    const wrapper = mount(BookingEditModal, { props: { isOpen: true, booking: booking() } })
    await wrapper.setProps({ booking: booking({ notes: 'Ny notat', status: 'CANCELLED' }) })

    expect((wrapper.find('textarea').element as HTMLTextAreaElement).value).toBe('Ny notat')
    expect((wrapper.find('select').element as HTMLSelectElement).value).toBe('CANCELLED')
  })

  it('shows an empty date when the start time is invalid', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const wrapper = mount(BookingEditModal, {
      props: { isOpen: true, booking: booking({ startTime: 'not-a-date' }) },
    })

    expect((wrapper.find('input').element as HTMLInputElement).value).toBe('')
    expect(consoleError).toHaveBeenCalled()
    consoleError.mockRestore()
  })

  it('emits the edited booking on save', async () => {
    const wrapper = mount(BookingEditModal, { props: { isOpen: true, booking: booking() } })

    await wrapper.find('select').setValue('COMPLETED')
    await wrapper.find('input').setValue('2024-07-02T12:15')
    await wrapper.find('textarea').setValue('Endret')
    const saveButton = wrapper.findAll('button').find((b) => b.text() === 'Lagre endringer')
    await must(saveButton).trigger('click')

    expect(wrapper.emitted('save')).toEqual([
      [
        expect.objectContaining({
          id: 'b1',
          status: 'COMPLETED',
          startTime: '2024-07-02T12:15',
          notes: 'Endret',
        }),
      ],
    ])
  })

  it('emits close from the cancel and close buttons', async () => {
    const wrapper = mount(BookingEditModal, { props: { isOpen: true, booking: booking() } })

    const buttons = wrapper.findAll('button')
    await must(buttons.find((b) => b.text() === 'Avbryt')).trigger('click')
    await wrapper.find('button[aria-label="Lukk"]').trigger('click')

    expect(wrapper.emitted('close')).toHaveLength(2)
  })

  it('is a labelled modal dialog with labelled fields that closes on Escape', () => {
    const wrapper = mount(BookingEditModal, { props: { isOpen: true, booking: booking() } })
    const dialog = wrapper.find('[role="dialog"]')

    expect(dialog.attributes('aria-modal')).toBe('true')
    expect(wrapper.find(`#${dialog.attributes('aria-labelledby')}`).text()).toBe('Rediger bestilling')
    for (const label of wrapper.findAll('label')) {
      expect(wrapper.find(`#${label.attributes('for')}`).exists()).toBe(true)
    }

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(wrapper.emitted('close')).toHaveLength(1)
    wrapper.unmount()
  })
})
