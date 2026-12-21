import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { ref } from 'vue'
import BookingForm from '../BookingForm.vue'
import { useServicesStore } from '../../stores/services'
import { useBookingStore } from '../../stores/booking'
import { useDisplayStore } from '../../stores/display'

// Mock vue-router
const mockRouter = {
  push: vi.fn(),
}
vi.mock('vue-router', () => ({
  useRouter: () => mockRouter,
}))

// Mock the stores
vi.mock('../../stores/services', () => ({
  useServicesStore: vi.fn(),
}))

vi.mock('../../stores/booking', () => ({
  useBookingStore: vi.fn(),
}))

vi.mock('../../stores/display', () => ({
  useDisplayStore: vi.fn(() => ({
    waitingSlots: [],
    waitingCount: 0,
    activeEmployees: [{ id: '1', name: 'Employee 1' }],
  })),
}))

describe('BookingForm', () => {
  const mockService = {
    id: '1',
    name: 'Haircut',
    duration: 30,
    price: '350',
  }

  beforeEach(() => {
    setActivePinia(createPinia())

    // Reset all mocks
    vi.clearAllMocks()
    mockRouter.push.mockClear()

    // Setup default store mocks
    vi.mocked(useServicesStore).mockReturnValue({
      selectedService: ref(mockService),
    } as unknown as ReturnType<typeof useServicesStore>)

    vi.mocked(useBookingStore).mockReturnValue({
      setPendingBooking: vi.fn(),
    } as unknown as ReturnType<typeof useBookingStore>)
  })

  it('shows message when no service is selected', () => {
    vi.mocked(useServicesStore).mockReturnValue({
      selectedService: ref(null),
    } as unknown as ReturnType<typeof useServicesStore>)

    const wrapper = mount(BookingForm)
    expect(wrapper.text()).toContain('Vennligst velg en tjeneste først')
    expect(wrapper.find('button').text()).toBe('Se tjenester')
  })

  it('displays selected service details', () => {
    const wrapper = mount(BookingForm)

    expect(wrapper.text()).toContain(mockService.name)
    expect(wrapper.text()).toContain(`Varighet: ${mockService.duration} minutter`)
    // The price is formatted using Intl.NumberFormat with nb-NO locale
    const formattedPrice = new Intl.NumberFormat('nb-NO', {
      style: 'currency',
      currency: 'NOK',
    }).format(parseFloat(mockService.price))
    expect(wrapper.text()).toContain(formattedPrice)
  })

  it('handles form submission correctly', async () => {
    const mockSetPendingBooking = vi.fn()
    vi.mocked(useBookingStore).mockReturnValue({
      setPendingBooking: mockSetPendingBooking,
    } as unknown as ReturnType<typeof useBookingStore>)

    const wrapper = mount(BookingForm)

    // Fill in form data
    await wrapper.find('input[type="text"]').setValue('Test Customer')
    await wrapper.find('input[type="tel"]').setValue('+4712345678')

    // Submit form
    await wrapper.find('form').trigger('submit')

    expect(mockSetPendingBooking).toHaveBeenCalledWith({
      serviceId: mockService.id,
      firstName: 'Test Customer',
      phoneNumber: '+4712345678',
    })
    expect(mockRouter.push).toHaveBeenCalledWith({ name: 'payment' })
  })

  it('disables submit button when no name is entered', () => {
    const wrapper = mount(BookingForm)
    const submitButton = wrapper.find('button[type="submit"]')
    expect(submitButton.attributes('disabled')).toBeDefined()
  })

  it('validates phone number format', async () => {
    const mockSetPendingBooking = vi.fn()
    vi.mocked(useBookingStore).mockReturnValue({
      setPendingBooking: mockSetPendingBooking,
    } as unknown as ReturnType<typeof useBookingStore>)

    const wrapper = mount(BookingForm)

    // Fill in name first
    await wrapper.find('input[type="text"]').setValue('Test Customer')

    // Test invalid phone number
    const input = wrapper.find('input[type="tel"]')
    await input.setValue('invalid')
    await wrapper.find('form').trigger('submit')

    expect(mockSetPendingBooking).toHaveBeenCalledWith({
      serviceId: mockService.id,
      firstName: 'Test Customer',
      phoneNumber: 'invalid',
    })
    expect(mockRouter.push).toHaveBeenCalledWith({ name: 'payment' })

    // Test valid phone number
    await input.setValue('+4712345678')
    await wrapper.find('form').trigger('submit')

    expect(mockSetPendingBooking).toHaveBeenCalledWith({
      serviceId: mockService.id,
      firstName: 'Test Customer',
      phoneNumber: '+4712345678',
    })
    expect(mockRouter.push).toHaveBeenCalledWith({ name: 'payment' })
  })
  it('navigates to the service list from the empty state', async () => {
    vi.mocked(useServicesStore).mockReturnValue({
      selectedService: ref(null),
    } as unknown as ReturnType<typeof useServicesStore>)

    const wrapper = mount(BookingForm, {
      global: { mocks: { $router: mockRouter } },
    })
    await wrapper.find('button').trigger('click')

    expect(mockRouter.push).toHaveBeenCalledWith('/')
  })

  it('adds the queue estimates to the selected service duration', () => {
    vi.mocked(useDisplayStore).mockReturnValueOnce({
      waitingSlots: [
        { id: 'slot-1', estimatedTime: 15 },
        { id: 'slot-2' },
      ],
      waitingCount: null,
      activeEmployees: [{ id: '1', name: 'Employee 1' }],
    } as unknown as ReturnType<typeof useDisplayStore>)

    const wrapper = mount(BookingForm)

    // 15 (queue) + 0 (slot without estimate) + 30 (service)
    expect(wrapper.text()).toContain('45 minutter')
    expect(wrapper.text()).toContain('0 personer venter')
    expect(wrapper.text()).toContain('1 frisører på jobb')
  })

  it('omits an empty phone number and ignores submits without a name', async () => {
    const mockSetPendingBooking = vi.fn()
    vi.mocked(useBookingStore).mockReturnValue({
      setPendingBooking: mockSetPendingBooking,
    } as unknown as ReturnType<typeof useBookingStore>)

    const wrapper = mount(BookingForm)

    await wrapper.find('form').trigger('submit')
    expect(mockSetPendingBooking).not.toHaveBeenCalled()
    expect(mockRouter.push).not.toHaveBeenCalled()

    await wrapper.find('input[type="text"]').setValue('Kari')
    await wrapper.find('form').trigger('submit')
    expect(mockSetPendingBooking).toHaveBeenCalledWith({
      serviceId: mockService.id,
      firstName: 'Kari',
      phoneNumber: undefined,
    })
  })
})
