import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { must } from '@/__tests__/must'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createTestingPinia } from '@pinia/testing'
import EmployeesView from '../EmployeesView.vue'
import BaseButton from '@/components/base/BaseButton.vue'
import { useEmployeesStore } from '../../stores/employees'
import type { Employee } from '@/types'

vi.mock('@/lib/api', () => ({
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}))

const employee = (id: string, firstName: string, overrides: Partial<Employee> = {}): Employee =>
  ({
    id,
    isActive: true,
    specializations: ['Klipp', 'Farge'],
    availability: {},
    createdAt: '',
    updatedAt: '',
    user: { id: `u-${id}`, firstName, lastName: 'Nordmann', email: `${firstName.toLowerCase()}@salong.no`, role: 'employee' },
    ...overrides,
  })

type EmployeesStore = ReturnType<typeof useEmployeesStore>

function mountView(state: { employees?: Employee[]; loading?: boolean; error?: string | null } = {}) {
  const pinia = createTestingPinia({
    createSpy: vi.fn,
    initialState: {
      employees: {
        employees: state.employees ?? [employee('e1', 'Ola'), employee('e2', 'Kari', { isActive: false })],
        loading: state.loading ?? false,
        error: state.error ?? null,
      },
    },
  })
  const store: EmployeesStore = useEmployeesStore(pinia)
  const wrapper = mount(EmployeesView, { global: { plugins: [pinia] } })
  return { wrapper, store }
}

const buttons = (wrapper: VueWrapper, label: string) =>
  wrapper.findAll('button').filter((b) => b.text() === label)

const button = (wrapper: VueWrapper, label: string, index = 0) => buttons(wrapper, label)[index]

const modalTitle = (wrapper: VueWrapper) => wrapper.find('h2').text()

const fillForm = async (wrapper: VueWrapper, values: { first?: string; last?: string; email?: string; specs?: string; active?: boolean }) => {
  const inputs = wrapper.findAll('form input')
  if (values.first !== undefined) await inputs[0].setValue(values.first)
  if (values.last !== undefined) await inputs[1].setValue(values.last)
  if (values.email !== undefined) await inputs[2].setValue(values.email)
  if (values.specs !== undefined) await inputs[3].setValue(values.specs)
  if (values.active !== undefined) await wrapper.find('form select').setValue(values.active ? 'true' : 'false')
}

describe('EmployeesView', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.useFakeTimers()
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('fetches employees on mount', () => {
    const { store } = mountView()

    expect(store.fetchEmployees).toHaveBeenCalledTimes(1)
  })

  it('shows the loading state', () => {
    const { wrapper } = mountView({ employees: [], loading: true })

    expect(wrapper.text()).toContain('Laster ansatte...')
    expect(wrapper.find('table').exists()).toBe(false)
  })

  it('keeps the table (and its buttons) while an action is loading or has failed', () => {
    const { wrapper } = mountView({ employees: [employee('e1', 'Ola')], loading: true, error: 'Feil' })

    expect(wrapper.text()).not.toContain('Laster ansatte...')
    expect(wrapper.find('table').exists()).toBe(true)
  })

  it('shows the error state', () => {
    const { wrapper } = mountView({ employees: [], error: 'Kunne ikke hente ansatte' })

    expect(wrapper.find('.text-red-700').text()).toBe('Kunne ikke hente ansatte')
  })

  it('lists employees with specialisations and status', () => {
    const { wrapper } = mountView()

    const rows = wrapper.findAll('tbody tr')
    expect(rows).toHaveLength(2)
    expect(rows[0].text()).toContain('Ola Nordmann')
    expect(rows[0].text()).toContain('ola@salong.no')
    expect(rows[0].findAll('td')[2].findAll('span').map((s) => s.text())).toEqual(['Klipp', 'Farge'])
    expect(rows[0].find('span.bg-green-100').text()).toBe('Aktiv')
    expect(rows[1].find('span.bg-red-100').text()).toBe('Inaktiv')
  })

  it('creates an employee and shows the temporary password', async () => {
    const { wrapper, store } = mountView()
    vi.mocked(store.createEmployee).mockResolvedValue({
      employee: employee('e3', 'Per'),
      temporaryPassword: 'Temp123!',
    })
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })

    await button(wrapper, 'Legg til ansatt').trigger('click')
    expect(modalTitle(wrapper)).toBe('Legg til ny ansatt')

    await fillForm(wrapper, { first: 'Per', last: 'Hansen', email: 'per@salong.no', specs: ' Klipp, , Skjegg ', active: false })
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(store.createEmployee).toHaveBeenCalledWith({
      firstName: 'Per',
      lastName: 'Hansen',
      email: 'per@salong.no',
      isActive: false,
      specializations: ['Klipp', 'Skjegg'],
    })
    expect(wrapper.find('form').exists()).toBe(false)
    expect(wrapper.text()).toContain('Ansatt opprettet')
    expect(wrapper.text()).toContain('Dette er det midlertidige passordet for den nye ansatte.')
    expect(wrapper.find('.font-mono').text()).toBe('Temp123!')

    // Copy the password
    await wrapper.find('button[title="Kopier passord"]').trigger('click')
    await flushPromises()
    expect(writeText).toHaveBeenCalledWith('Temp123!')
    expect(wrapper.text()).toContain('Passord kopiert!')
    vi.advanceTimersByTime(2000)
    await flushPromises()
    expect(wrapper.text()).not.toContain('Passord kopiert!')

    // Close the password modal
    await button(wrapper, 'OK').trigger('click')
    expect(wrapper.find('.font-mono').exists()).toBe(false)
    expect(wrapper.find('.fixed.top-4').text()).toContain('Ansatt opprettet')
    vi.advanceTimersByTime(3000)
    await flushPromises()
    expect(wrapper.find('.fixed.top-4').exists()).toBe(false)
  })

  it('closes the add modal without a password screen when none is returned', async () => {
    const { wrapper, store } = mountView()
    vi.mocked(store.createEmployee).mockResolvedValue({
      employee: employee('e3', 'Per'),
      temporaryPassword: '',
    })

    await button(wrapper, 'Legg til ansatt').trigger('click')
    await fillForm(wrapper, { first: 'Per', last: 'Hansen', email: 'per@salong.no' })
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(store.createEmployee).toHaveBeenCalledWith(expect.objectContaining({ specializations: [] }))
    expect(wrapper.find('form').exists()).toBe(false)
    expect(wrapper.find('.font-mono').exists()).toBe(false)
  })

  it('shows a toast when copying the password fails', async () => {
    const { wrapper, store } = mountView()
    vi.mocked(store.resetPassword).mockResolvedValue({ temporaryPassword: 'Ny123!' })
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: vi.fn().mockRejectedValue(new Error('denied')) },
      configurable: true,
    })

    await button(wrapper, 'Tilbakestill passord').trigger('click')
    await flushPromises()
    await wrapper.find('button[title="Kopier passord"]').trigger('click')
    await flushPromises()

    expect(wrapper.find('.fixed.top-4').text()).toContain('Kunne ikke kopiere passord')
    expect(wrapper.text()).not.toContain('Passord kopiert!')
  })

  it('resets a password and shows the reset wording', async () => {
    const { wrapper, store } = mountView()
    vi.mocked(store.resetPassword).mockResolvedValue({ temporaryPassword: 'Ny123!' })

    await button(wrapper, 'Tilbakestill passord', 1).trigger('click')
    await flushPromises()

    expect(store.resetPassword).toHaveBeenCalledWith('e2')
    expect(wrapper.text()).toContain('Nytt passord generert')
    expect(wrapper.text()).toContain('Dette er det nye midlertidige passordet for den ansatte.')
    expect(wrapper.find('.font-mono').text()).toBe('Ny123!')

    await button(wrapper, 'OK').trigger('click')
    expect(wrapper.find('.fixed.top-4').text()).toContain('Passord tilbakestilt')
  })

  it('shows the error message when resetting a password fails', async () => {
    const { wrapper, store } = mountView()
    vi.mocked(store.resetPassword).mockRejectedValue(new Error('Fant ikke ansatt'))

    await button(wrapper, 'Tilbakestill passord').trigger('click')
    await flushPromises()

    expect(wrapper.find('.fixed.top-4').text()).toContain('Fant ikke ansatt')
  })

  it('shows a generic message when resetting fails with a non-error', async () => {
    const { wrapper, store } = mountView()
    vi.mocked(store.resetPassword).mockRejectedValue('nope')

    await button(wrapper, 'Tilbakestill passord').trigger('click')
    await flushPromises()

    expect(wrapper.find('.fixed.top-4').text()).toContain('Kunne ikke tilbakestille passord')
  })

  it('edits an employee', async () => {
    const { wrapper, store } = mountView()
    vi.mocked(store.updateEmployee).mockResolvedValue(employee('e1', 'Ola', { user: { id: 'u-e1', firstName: 'Ola', lastName: 'Hansen', email: 'ola@salong.no', role: 'employee' } }))

    await button(wrapper, 'Rediger').trigger('click')
    expect(modalTitle(wrapper)).toBe('Rediger ansatt')
    const inputs = wrapper.findAll('form input')
    expect((inputs[0].element as HTMLInputElement).value).toBe('Ola')
    expect((inputs[3].element as HTMLInputElement).value).toBe('Klipp, Farge')
    expect(button(wrapper, 'Oppdater').exists()).toBe(true)

    await fillForm(wrapper, { last: 'Hansen' })
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(store.updateEmployee).toHaveBeenCalledWith('e1', {
      firstName: 'Ola',
      lastName: 'Hansen',
      email: 'ola@salong.no',
      isActive: true,
      specializations: ['Klipp', 'Farge'],
    })
    expect(wrapper.find('form').exists()).toBe(false)
    expect(wrapper.find('.fixed.top-4').text()).toContain('Ansatt oppdatert')
  })

  it('keeps the edit modal open and shows the error when saving fails', async () => {
    const { wrapper, store } = mountView()
    vi.mocked(store.updateEmployee).mockRejectedValue(new Error('E-post er allerede i bruk'))

    await button(wrapper, 'Rediger').trigger('click')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(wrapper.find('form').exists()).toBe(true)
    expect(wrapper.find('.fixed.top-4').text()).toContain('E-post er allerede i bruk')
    expect(console.error).toHaveBeenCalledWith('Kunne ikke lagre ansatt:', expect.any(Error))
  })

  it('shows a generic message when creating fails with a non-error', async () => {
    const { wrapper, store } = mountView()
    vi.mocked(store.createEmployee).mockRejectedValue('nope')

    await button(wrapper, 'Legg til ansatt').trigger('click')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(wrapper.find('.fixed.top-4').text()).toContain('Kunne ikke lagre ansatt')
    expect(wrapper.find('form').exists()).toBe(false)
  })

  it('ignores repeat submits and cancel while a save is in progress', async () => {
    const { wrapper, store } = mountView()
    let resolveCreate: (value: { employee: Employee; temporaryPassword: string }) => void = vi.fn()
    vi.mocked(store.createEmployee).mockReturnValue(
      new Promise((resolve) => {
        resolveCreate = resolve
      }),
    )

    await button(wrapper, 'Legg til ansatt').trigger('click')
    await fillForm(wrapper, { first: 'Per' })
    await wrapper.find('form').trigger('submit')
    await wrapper.find('form').trigger('submit')

    expect(store.createEmployee).toHaveBeenCalledTimes(1)
    expect(wrapper.findAll('form input').every((i) => i.attributes('disabled') !== undefined)).toBe(true)

    const cancel = must(wrapper.findAllComponents(BaseButton).find((b) => b.text() === 'Avbryt'))
    expect(cancel.props('disabled')).toBe(true)
    cancel.vm.$emit('click', new MouseEvent('click'))
    await wrapper.vm.$nextTick()
    expect(wrapper.find('form').exists()).toBe(true)
    expect((wrapper.findAll('form input')[0].element as HTMLInputElement).value).toBe('Per')

    resolveCreate({ employee: employee('e3', 'Per'), temporaryPassword: '' })
    await flushPromises()
    expect(wrapper.find('form').exists()).toBe(false)
  })

  it('cancelling the edit modal resets the form', async () => {
    const { wrapper } = mountView()

    await button(wrapper, 'Rediger').trigger('click')
    await button(wrapper, 'Avbryt').trigger('click')
    expect(wrapper.find('form').exists()).toBe(false)

    await button(wrapper, 'Legg til ansatt').trigger('click')
    const inputs = wrapper.findAll('form input')
    expect(inputs.map((i) => (i.element as HTMLInputElement).value)).toEqual(['', '', '', ''])
  })

  it('deletes an employee after confirmation', async () => {
    const { wrapper, store } = mountView()
    vi.mocked(store.deleteEmployee).mockResolvedValue(undefined)

    await button(wrapper, 'Slett', 1).trigger('click')
    expect(wrapper.text()).toContain('Er du sikker på at du vil slette denne ansatte?')

    const deleteButtons = buttons(wrapper, 'Slett')
    await deleteButtons[deleteButtons.length - 1].trigger('click')
    await flushPromises()

    expect(store.deleteEmployee).toHaveBeenCalledWith('e2')
    expect(wrapper.text()).not.toContain('Bekreft sletting')
    expect(wrapper.find('.fixed.top-4').text()).toContain('Ansatt slettet')
  })

  it('closes the delete dialog without deleting on cancel', async () => {
    const { wrapper, store } = mountView()

    await button(wrapper, 'Slett').trigger('click')
    await button(wrapper, 'Avbryt').trigger('click')

    expect(wrapper.text()).not.toContain('Bekreft sletting')
    expect(store.deleteEmployee).not.toHaveBeenCalled()
  })

  it('does not delete when the selection was cleared before confirming', async () => {
    const { wrapper, store } = mountView()

    // Open the delete dialog, then open and cancel the edit form, which clears the selection.
    await button(wrapper, 'Slett').trigger('click')
    await button(wrapper, 'Rediger').trigger('click')
    const cancelEdit = must(wrapper.findAll('form button').find((b) => b.text() === 'Avbryt'))
    await cancelEdit.trigger('click')

    const deleteButtons = buttons(wrapper, 'Slett')
    await deleteButtons[deleteButtons.length - 1].trigger('click')
    await flushPromises()

    expect(store.deleteEmployee).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('Bekreft sletting')
  })

  it('creates instead of updating when the edited employee was deleted meanwhile', async () => {
    const { wrapper, store } = mountView()
    vi.mocked(store.deleteEmployee).mockResolvedValue(undefined)
    vi.mocked(store.createEmployee).mockResolvedValue({ employee: employee('e3', 'Ola'), temporaryPassword: '' })

    await button(wrapper, 'Rediger').trigger('click')
    await button(wrapper, 'Slett').trigger('click')
    const deleteButtons = buttons(wrapper, 'Slett')
    await deleteButtons[deleteButtons.length - 1].trigger('click')
    await flushPromises()

    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(store.updateEmployee).not.toHaveBeenCalled()
    expect(store.createEmployee).toHaveBeenCalledWith(expect.objectContaining({ firstName: 'Ola' }))
  })

  it('renders every dialog as a labelled modal that closes on Escape', async () => {
    const { wrapper, store } = mountView()
    vi.mocked(store.resetPassword).mockResolvedValue({ temporaryPassword: 'Ny123!' })
    const escape = async () => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
      await flushPromises()
    }
    const expectLabelledModal = (selector: string, title: string) => {
      const dialog = wrapper.find(selector)
      expect((dialog.element as HTMLDialogElement).open).toBe(true)
      expect(dialog.attributes('aria-modal')).toBe('true')
      expect(wrapper.find(`#${dialog.attributes('aria-labelledby')}`).text()).toBe(title)
    }

    await button(wrapper, 'Legg til ansatt').trigger('click')
    expectLabelledModal('dialog', 'Legg til ny ansatt')
    for (const label of wrapper.findAll('form label')) {
      expect(wrapper.find(`#${label.attributes('for')}`).exists()).toBe(true)
    }
    await escape()
    expect(wrapper.find('form').exists()).toBe(false)

    await button(wrapper, 'Slett').trigger('click')
    expectLabelledModal('dialog[role="alertdialog"]', 'Bekreft sletting')
    await escape()
    expect(wrapper.find('dialog').exists()).toBe(false)

    await button(wrapper, 'Tilbakestill passord').trigger('click')
    await flushPromises()
    expectLabelledModal('dialog', 'Nytt passord generert')
    await escape()
    expect(wrapper.find('dialog').exists()).toBe(false)
    expect(wrapper.find('.fixed.top-4').text()).toContain('Passord tilbakestilt')
    wrapper.unmount()
  })

  it('labels each row action with the employee name', () => {
    const { wrapper } = mountView()

    expect(button(wrapper, 'Slett', 1).attributes('aria-label')).toBe('Slett Kari Nordmann')
    expect(wrapper.find('section').attributes('aria-label')).toBe('Ansatte')
  })
})
