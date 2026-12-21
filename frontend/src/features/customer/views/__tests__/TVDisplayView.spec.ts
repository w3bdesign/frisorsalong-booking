import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import TVDisplayView from '../TVDisplayView.vue'
import { useDisplayStore } from '../../stores/display'

vi.mock('axios')
vi.mock('../../stores/display', () => ({
  useDisplayStore: vi.fn(),
}))

// The availability dot sits right before the "N frisører på jobb" label.
const availabilityDot = (wrapper: VueWrapper): Element | null => {
  const label = wrapper.findAll('span').find((span) => span.text().includes('frisører på jobb'))
  return label?.element.previousElementSibling ?? null
}

describe('TVDisplayView', () => {
  const mockEmployees = [
    { id: '1', name: 'Gladys', color: 'bg-sky-400', isActive: true },
    { id: '2', name: 'Veronika', color: 'bg-fuchsia-400', isActive: true },
  ]

  const mockWaitingSlots = [
    {
      id: 'slot-1',
      customerName: 'Vada',
      estimatedTime: 0,
      assignedTo: '1',
    },
    {
      id: 'slot-2',
      customerName: 'Lavinia',
      estimatedTime: 45,
      assignedTo: '2',
    },
  ]

  const createMockStore = (overrides: Record<string, unknown> = {}): ReturnType<typeof useDisplayStore> => ({
    hasAvailableSlot: false,
    activeEmployees: mockEmployees,
    waitingSlots: mockWaitingSlots,
    // 11:00 UTC is 12:00 in Oslo (CET) - the display always shows salon time.
    lastUpdate: new Date('2024-01-01T11:00:00Z'),
    updateLastUpdate: vi.fn(),
    employees: mockEmployees,
    startPolling: vi.fn(),
    stopPolling: vi.fn(),
    cleanup: vi.fn(),
    isLoading: false,
    error: null,
    waitingCount: 2,
    fetchWaitingSlots: vi.fn(),
    ...overrides,
  }) as unknown as ReturnType<typeof useDisplayStore>

  beforeEach(() => {
    setActivePinia(createPinia())
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2024-01-01T12:00:00'))

    // Mock store with default values
    vi.mocked(useDisplayStore).mockReturnValue(createMockStore())
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.clearAllMocks()
  })

  it('displays correct status when slots are available', () => {
    vi.mocked(useDisplayStore).mockReturnValue(createMockStore({
      hasAvailableSlot: true,
    }))

    const wrapper = mount(TVDisplayView)
    expect(wrapper.find('h1').text()).toBe('Ledig')
    expect(wrapper.find('h1').classes()).toContain('text-[#c2ff00]')
  })

  it('displays correct status when no slots are available', () => {
    vi.mocked(useDisplayStore).mockReturnValue(createMockStore({
      hasAvailableSlot: false,
    }))

    const wrapper = mount(TVDisplayView)
    expect(wrapper.find('h1').text()).toBe('Opptatt')
    expect(wrapper.find('h1').classes()).toContain('text-red-500')
  })

  it('renders waiting list correctly', () => {
    const wrapper = mount(TVDisplayView)
    const waitingSlots = wrapper.findAll('.space-y-16 > div')

    expect(waitingSlots).toHaveLength(mockWaitingSlots.length)

    // Check first slot (Vada)
    const firstSlot = waitingSlots[0]
    expect(firstSlot.text()).toContain('Vada')
    expect(firstSlot.text()).toContain('0 min')
    expect(firstSlot.find('.w-8.h-8').classes()).toContain('bg-sky-400')

    // Check second slot (Lavinia)
    const secondSlot = waitingSlots[1]
    expect(secondSlot.text()).toContain('Lavinia')
    expect(secondSlot.text()).toContain('45 min')
    expect(secondSlot.find('.w-8.h-8').classes()).toContain('bg-fuchsia-400')
  })

  it('displays active employees correctly', () => {
    const wrapper = mount(TVDisplayView)
    const employeeElements = wrapper.findAll('[data-testid="employee"]')

    expect(employeeElements).toHaveLength(mockEmployees.length)
    expect(wrapper.text()).toContain('2 frisører på jobb')

    mockEmployees.forEach((employee, index) => {
      expect(index).toBeLessThan(employeeElements.length)
      const element = employeeElements.find((_, i) => i === index)
      expect(element).toBeDefined()
      expect(element?.text()).toContain(employee.name)
      expect(element?.find(`.${employee.color}`).exists()).toBe(true)
    })
  })

  it('formats last update time correctly', () => {
    const wrapper = mount(TVDisplayView)
    expect(wrapper.text()).toContain('12:00:00')
  })

  it('starts polling on mount and cleans up on unmount', () => {
    const mockStartPolling = vi.fn()
    const mockCleanup = vi.fn()
    vi.mocked(useDisplayStore).mockReturnValue(createMockStore({
      startPolling: mockStartPolling,
      cleanup: mockCleanup,
    }))

    const wrapper = mount(TVDisplayView)
    expect(mockStartPolling).toHaveBeenCalled()

    wrapper.unmount()
    expect(mockCleanup).toHaveBeenCalled()
  })
  it('shows the loading spinners while the first fetch is running', () => {
    vi.mocked(useDisplayStore).mockReturnValue(createMockStore({
      isLoading: true,
      hasAvailableSlot: null,
      waitingSlots: [],
    }))

    const wrapper = mount(TVDisplayView)
    expect(wrapper.find('h1').exists()).toBe(false)
    expect(wrapper.findAll('svg.animate-spin')).toHaveLength(2)
    expect(wrapper.text()).toContain('Laster...')
    // No availability indicator until the count is known
    expect(availabilityDot(wrapper)).toBeNull()
  })

  it('keeps showing the status while refreshing with known availability', () => {
    vi.mocked(useDisplayStore).mockReturnValue(createMockStore({
      isLoading: true,
      hasAvailableSlot: true,
    }))

    const wrapper = mount(TVDisplayView)
    expect(wrapper.find('h1').text()).toBe('Ledig')
    // Slots are already present, so the list is rendered instead of a spinner
    expect(wrapper.findAll('svg.animate-spin')).toHaveLength(0)
    expect(wrapper.findAll('.space-y-16 > div')).toHaveLength(mockWaitingSlots.length)
  })

  it('shows the store error instead of the waiting list', () => {
    vi.mocked(useDisplayStore).mockReturnValue(createMockStore({
      error: 'Kunne ikke hente venteliste',
    }))

    const wrapper = mount(TVDisplayView)
    expect(wrapper.find('.text-center.text-red-500').text()).toBe('Kunne ikke hente venteliste')
    expect(wrapper.find('.space-y-16').exists()).toBe(false)
  })

  it('renders unassigned, anonymous and unknown-employee slots', () => {
    vi.mocked(useDisplayStore).mockReturnValue(createMockStore({
      hasAvailableSlot: true,
      waitingSlots: [
        { id: 'slot-a', customerName: 'Uten tid', assignedTo: '1' },
        { id: 'slot-b' },
        { id: 'slot-c', customerName: 'Ukjent', estimatedTime: 5, assignedTo: '99' },
      ],
    }))

    const wrapper = mount(TVDisplayView)
    const slots = wrapper.findAll('.space-y-16 > div')
    expect(slots).toHaveLength(3)

    // Named slot without an estimate shows no "min" label
    expect(slots[0].text()).toBe('Uten tid')

    // Unassigned slot is highlighted and has no name label
    expect(slots[1].find('.w-8.h-8').classes()).toContain('bg-[#c2ff00]')
    expect(slots[1].find('.h-px').classes()).toContain('bg-[#c2ff00]')
    expect(slots[1].text()).toBe('')

    // Slot assigned to an unknown employee falls back to an undefined colour class
    expect(slots[2].find('.w-8.h-8').classes()).toContain('border-white/20')
    expect(slots[2].find('.h-px').classes()).toContain('bg-white/20')
    expect(slots[2].text()).toContain('5 min')

    // Availability indicator reflects the free slot
    expect(availabilityDot(wrapper)?.classList.contains('bg-[#c2ff00]')).toBe(true)
  })

  it('shows a red availability indicator when busy', () => {
    const wrapper = mount(TVDisplayView)
    expect(availabilityDot(wrapper)?.classList.contains('bg-red-500')).toBe(true)
  })
})
