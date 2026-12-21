import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { must } from '@/__tests__/must'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createTestingPinia } from '@pinia/testing'
import OrdersView from '../OrdersView.vue'
import OrdersChart from '../../components/OrdersChart.vue'
import { useOrdersStore } from '../../stores/orders'
import { useEmployeesStore } from '../../stores/employees'
import type { Employee, Order } from '@/types'

vi.mock('@/lib/api', () => ({
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}))

const TODAY = '2024-06-01'

/** Local noon on the calendar day the view derives from a yyyy-mm-dd string. */
const localNoon = (dateStr: string) => {
  const d = new Date(dateStr)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12, 0).toISOString()
}

const employee = (id: string, firstName: string, isActive = true): Employee =>
  ({ id, isActive, specializations: [], user: { id: `u-${id}`, firstName, lastName: 'Nordmann' } }) as unknown as Employee

const order = (
  id: string,
  overrides: { employeeId?: string; completedAt?: string; totalAmount?: string; notes?: string } = {},
): Order =>
  ({
    id,
    completedAt: overrides.completedAt ?? localNoon(TODAY),
    totalAmount: overrides.totalAmount ?? '100.00',
    notes: overrides.notes ?? '',
    booking: {
      customer: { firstName: 'Kunde', lastName: id },
      employee: {
        id: overrides.employeeId ?? 'e1',
        user: { firstName: overrides.employeeId === 'e2' ? 'Kari' : 'Ola', lastName: 'Nordmann' },
      },
      service: { name: 'Standard Klipp', duration: 30 },
    },
  }) as unknown as Order

function mountView(
  state: { orders?: Order[]; loading?: boolean; error?: string | null; employees?: Employee[] } = {},
) {
  const pinia = createTestingPinia({
    createSpy: vi.fn,
    initialState: {
      orders: { orders: state.orders ?? [], loading: state.loading ?? false, error: state.error ?? null },
      employees: { employees: state.employees ?? [] },
    },
  })
  const ordersStore = useOrdersStore(pinia)
  const employeesStore = useEmployeesStore(pinia)
  const wrapper = mount(OrdersView, {
    global: { plugins: [pinia], stubs: { OrdersChart: true } },
  })
  return { wrapper, ordersStore, employeesStore }
}

const button = (wrapper: VueWrapper, label: string) =>
  must(wrapper.findAll('button').find((b) => b.text() === label))

const chartOrders = (wrapper: VueWrapper) =>
  (wrapper.findComponent(OrdersChart).props('orders') as Order[]).map((o) => o.id)

describe('OrdersView', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
    vi.setSystemTime(new Date(`${TODAY}T12:00:00Z`))
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('fetches orders and employees on mount and refreshes every 5 minutes', async () => {
    const { ordersStore, employeesStore, wrapper } = mountView()
    await flushPromises()

    expect(ordersStore.fetchOrders).toHaveBeenCalledTimes(1)
    expect(employeesStore.fetchEmployees).toHaveBeenCalledTimes(1)

    vi.advanceTimersByTime(300000)
    expect(ordersStore.fetchOrders).toHaveBeenCalledTimes(2)
    expect(employeesStore.fetchEmployees).toHaveBeenCalledTimes(2)

    wrapper.unmount()
    vi.advanceTimersByTime(300000)
    expect(ordersStore.fetchOrders).toHaveBeenCalledTimes(2)
  })

  it('unmounts cleanly before the refresh interval is set up', () => {
    const { wrapper, ordersStore } = mountView()
    wrapper.unmount()
    vi.advanceTimersByTime(300000)

    expect(ordersStore.fetchOrders).toHaveBeenCalledTimes(1)
  })

  it('force-refreshes data from the refresh button', async () => {
    const { wrapper, ordersStore, employeesStore } = mountView()
    await flushPromises()

    await button(wrapper, 'Oppdater').trigger('click')

    expect(ordersStore.fetchOrders).toHaveBeenLastCalledWith(true)
    expect(employeesStore.fetchEmployees).toHaveBeenCalledTimes(2)
  })

  it('shows the loading state', () => {
    const { wrapper } = mountView({ loading: true })

    expect(wrapper.text()).toContain('Laster data...')
    expect(wrapper.find('table').exists()).toBe(false)
  })

  it('shows the error in the banner and in place of the table', () => {
    const { wrapper } = mountView({ error: 'Kunne ikke hente ordrer' })

    expect(wrapper.find('[role="alert"]').text()).toBe('Kunne ikke hente ordrer')
    expect(wrapper.find('div.text-red-700').text()).toBe('Kunne ikke hente ordrer')
  })

  it('shows the empty state when no orders match', () => {
    const { wrapper } = mountView({ orders: [order('o1', { completedAt: localNoon('2024-05-01') })] })

    expect(wrapper.text()).toContain('Ingen fullførte bestillinger funnet for valgte filtre.')
    expect(chartOrders(wrapper)).toEqual([])
  })

  it("lists today's orders with totals and lists only active employees", () => {
    const { wrapper } = mountView({
      orders: [
        // 10:00 UTC is 12:00 in Oslo in June (summer time); times are shown in Oslo time.
        order('o1', { totalAmount: '250.00', notes: 'Fornøyd kunde', completedAt: `${TODAY}T10:00:00Z` }),
        order('o2', { totalAmount: '99.50', employeeId: 'e2' }),
        order('o3', { completedAt: localNoon('2024-05-01') }),
      ],
      employees: [employee('e1', 'Ola'), employee('e2', 'Kari'), employee('e3', 'Per', false)],
    })

    const rows = wrapper.findAll('tbody tr')
    expect(rows).toHaveLength(3)
    expect(rows[0].text()).toContain('Kunde o1')
    expect(rows[0].text()).toContain('Ola Nordmann')
    expect(rows[0].text()).toContain('Standard Klipp')
    expect(rows[0].text()).toContain('30 minutter')
    expect(rows[0].text()).toContain('250,00')
    expect(rows[0].text()).toContain('12:00')
    expect(rows[0].text()).toContain('Fornøyd kunde')
    expect(must(rows[1].findAll('td').at(-1)).text()).toBe('-')
    expect(rows[2].text()).toContain('Total')
    expect(rows[2].text()).toContain('349,50')

    const options = wrapper.findAll('select option').map((o) => o.text())
    expect(options).toEqual(['Alle ansatte', 'Ola Nordmann', 'Kari Nordmann'])
    expect(chartOrders(wrapper)).toEqual(['o1', 'o2'])
  })

  it('shows one card per order with notes only when present, then the total', () => {
    const { wrapper } = mountView({
      orders: [
        order('o1', { totalAmount: '250.00', notes: 'Fornøyd kunde' }),
        order('o2', { totalAmount: '99.50' }),
      ],
      employees: [employee('e1', 'Ola')],
    })

    const cards = wrapper.findAll('[data-test="order-cards"] li')
    expect(cards).toHaveLength(3)
    expect(cards[0].text()).toContain('Kunde o1')
    expect(cards[0].text()).toContain('Standard Klipp · 30 minutter')
    expect(cards[0].text()).toContain('Ola Nordmann')
    expect(cards[0].text()).toContain('250,00')
    expect(cards[0].text()).toContain('Fornøyd kunde')
    expect(cards[1].text()).not.toContain('Fornøyd kunde')
    expect(cards[2].text()).toContain('Total')
    expect(cards[2].text()).toContain('349,50')
    expect(wrapper.find('section').attributes('tabindex')).toBeUndefined()
  })

  it('filters by employee and by date, and can show all orders', async () => {
    const { wrapper } = mountView({
      orders: [
        order('o1'),
        order('o2', { employeeId: 'e2' }),
        order('o3', { completedAt: localNoon('2024-05-01') }),
      ],
      employees: [employee('e1', 'Ola'), employee('e2', 'Kari')],
    })

    await wrapper.find('select').setValue('e2')
    expect(chartOrders(wrapper)).toEqual(['o2'])

    await wrapper.find('input[type="date"]').setValue('2024-05-01')
    expect(chartOrders(wrapper)).toEqual([])
    await wrapper.find('select').setValue('')
    expect(chartOrders(wrapper)).toEqual(['o3'])

    await button(wrapper, 'Vis alle ordre').trigger('click')
    expect(chartOrders(wrapper)).toEqual(['o1', 'o2', 'o3'])
    expect((wrapper.find('input[type="date"]').element as HTMLInputElement).value).toBe('')
    expect(console.log).toHaveBeenCalledWith('Filtered orders:', 3)
  })

  it('clears only the date filter', async () => {
    const { wrapper } = mountView({
      orders: [order('o1'), order('o2', { completedAt: localNoon('2024-05-01') })],
    })

    await button(wrapper, 'Fjern dato').trigger('click')

    expect(chartOrders(wrapper)).toEqual(['o1', 'o2'])
  })

  it('shows blank or fallback times for missing or invalid completion dates', async () => {
    const { wrapper } = mountView({
      orders: [order('o1', { completedAt: '' }), order('o2', { completedAt: 'not-a-date' })],
    })
    await button(wrapper, 'Fjern dato').trigger('click')

    const rows = wrapper.findAll('tbody tr')
    expect(rows[0].findAll('td')[5].text()).toBe('')
    expect(rows[1].findAll('td')[5].text()).toBe('Tid ikke tilgjengelig')
    expect(console.error).toHaveBeenCalledWith('Error formatting time:', expect.any(Error))
  })

  it('shows a price fallback when the amount cannot be formatted', () => {
    vi.spyOn(Intl, 'NumberFormat').mockImplementation(function () {
      throw new RangeError('unsupported')
    })
    const { wrapper } = mountView({ orders: [order('o1')] })

    expect(wrapper.findAll('tbody tr')[0].findAll('td')[4].text()).toBe('NOK -')
    expect(console.error).toHaveBeenCalledWith('Error formatting price:', expect.any(RangeError))
  })

  it('associates the filter labels with their controls', () => {
    const { wrapper } = mountView()

    const labels = wrapper.findAll('label')
    expect(labels.map((l) => l.text())).toEqual(['Velg dato', 'Velg ansatt'])
    expect(wrapper.find(`#${labels[0].attributes('for')}`).attributes('type')).toBe('date')
    expect(wrapper.find(`#${labels[1].attributes('for')}`).element.tagName).toBe('SELECT')
  })
})
