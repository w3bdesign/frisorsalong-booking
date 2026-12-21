import { describe, it, expect, vi, beforeEach } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { ref } from 'vue'
import { AxiosError } from 'axios'
import BookingForm from '../BookingForm.vue'
import { useServicesStore } from '../../stores/services'
import { useBookingStore } from '../../stores/booking'
import { useDisplayStore } from '../../stores/display'
import { useQueueStore } from '../../stores/queue'
import { getPaymentMode } from '@/lib/app-config'

// Mock vue-router
const mockRouter = {
  push: vi.fn(),
}
vi.mock('vue-router', () => ({
  useRouter: () => mockRouter,
}))

vi.mock('@/lib/app-config', () => ({ getPaymentMode: vi.fn() }))

vi.mock('../../stores/queue', () => ({ useQueueStore: vi.fn() }))

// A ref, as in the real store, so storeToRefs picks it up.
const shopStatusStore = { status: ref<unknown>(null), fetchStatus: vi.fn() }
vi.mock('../../stores/shop-status', () => ({ useShopStatusStore: () => shopStatusStore }))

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

const queueStore = {
  isJoining: false,
  error: null as string | null,
  joinQueue: vi.fn(),
}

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

    // Online payment unless a test says otherwise, as before the queue existed.
    vi.mocked(getPaymentMode).mockResolvedValue('online')
    vi.mocked(useQueueStore).mockReturnValue(queueStore as unknown as ReturnType<typeof useQueueStore>)
    queueStore.isJoining = false
    queueStore.error = null
    queueStore.joinQueue.mockReset()
    shopStatusStore.status.value = null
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
    await flushPromises()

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
    await flushPromises()

    expect(mockSetPendingBooking).toHaveBeenCalledWith({
      serviceId: mockService.id,
      firstName: 'Test Customer',
      phoneNumber: 'invalid',
    })
    expect(mockRouter.push).toHaveBeenCalledWith({ name: 'payment' })

    // Test valid phone number
    await input.setValue('+4712345678')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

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

  it('shows the same wait as the front page and the TV', () => {
    vi.mocked(useDisplayStore).mockReturnValueOnce({
      waitingSlots: [],
      waitingCount: null,
      estimatedWaitForNewCustomer: 25,
      activeEmployees: [{ id: '1', name: 'Employee 1' }],
    } as unknown as ReturnType<typeof useDisplayStore>)

    const wrapper = mount(BookingForm)

    expect(wrapper.text()).toContain('25 minutter')
    expect(wrapper.text()).toContain('0 personer venter')
    expect(wrapper.text()).toContain('1 frisører på jobb')
  })

  it('shows zero minutes while the wait is unknown', () => {
    const wrapper = mount(BookingForm)
    expect(wrapper.text()).toContain('0 minutter')
  })

  it('omits an empty phone number and ignores submits without a name', async () => {
    const mockSetPendingBooking = vi.fn()
    vi.mocked(useBookingStore).mockReturnValue({
      setPendingBooking: mockSetPendingBooking,
    } as unknown as ReturnType<typeof useBookingStore>)

    const wrapper = mount(BookingForm)

    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(mockSetPendingBooking).not.toHaveBeenCalled()
    expect(mockRouter.push).not.toHaveBeenCalled()

    await wrapper.find('input[type="text"]').setValue('Kari')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(mockSetPendingBooking).toHaveBeenCalledWith({
      serviceId: mockService.id,
      firstName: 'Kari',
      phoneNumber: undefined,
    })
  })

  describe('when customers pay in the salon', () => {
    beforeEach(() => {
      vi.mocked(getPaymentMode).mockResolvedValue('in_salon')
    })

    it('offers to join the queue and says payment happens at the counter', async () => {
      const wrapper = mount(BookingForm)
      await flushPromises()

      expect(wrapper.find('button[type="submit"]').text()).toBe('Still meg i køen')
      expect(wrapper.text()).toContain('Du betaler i salongen når det er din tur.')
    })

    it('joins the queue and shows the ticket', async () => {
      const mockSetPendingBooking = vi.fn()
      vi.mocked(useBookingStore).mockReturnValue({
        setPendingBooking: mockSetPendingBooking,
      } as unknown as ReturnType<typeof useBookingStore>)
      queueStore.joinQueue.mockResolvedValue({ id: 'booking-7' })
      const wrapper = mount(BookingForm)

      await wrapper.find('input[type="text"]').setValue('Kari')
      await wrapper.find('form').trigger('submit')
      await flushPromises()

      expect(queueStore.joinQueue).toHaveBeenCalledWith({
        serviceId: mockService.id,
        firstName: 'Kari',
        phoneNumber: undefined,
      })
      expect(mockRouter.push).toHaveBeenCalledWith({ name: 'queue-ticket', params: { id: 'booking-7' } })
      expect(mockSetPendingBooking).not.toHaveBeenCalled()
    })

    it('shows why joining failed and stays on the form', async () => {
      queueStore.joinQueue.mockImplementation(() => {
        queueStore.error = 'Dagens grense for bestillinger er nådd'
        return Promise.resolve(null)
      })
      const wrapper = mount(BookingForm)

      await wrapper.find('input[type="text"]').setValue('Kari')
      await wrapper.find('form').trigger('submit')
      await flushPromises()

      expect(wrapper.find('[role="alert"]').text()).toBe('Dagens grense for bestillinger er nådd')
      expect(mockRouter.push).not.toHaveBeenCalled()
    })

    it('disables the button while joining', async () => {
      queueStore.isJoining = true
      const wrapper = mount(BookingForm)
      await wrapper.find('input[type="text"]').setValue('Kari')

      const button = wrapper.find('button[type="submit"]')
      expect(button.text()).toBe('Setter deg i køen...')
      expect(button.attributes('disabled')).toBeDefined()
    })
  })

  it('uses a neutral label until the payment mode is known, and retries it on submit', async () => {
    vi.mocked(getPaymentMode).mockRejectedValueOnce(new AxiosError('Network Error')).mockRejectedValueOnce(new AxiosError('Network Error'))
    const wrapper = mount(BookingForm)
    await flushPromises()
    expect(wrapper.find('button[type="submit"]').text()).toBe('Fortsett')

    await wrapper.find('input[type="text"]').setValue('Kari')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(wrapper.find('[role="alert"]').text()).toBe('Fikk ikke kontakt med salongen. Prøv igjen.')
    expect(mockRouter.push).not.toHaveBeenCalled()
  })

  it('labels the button for online payment', async () => {
    const wrapper = mount(BookingForm)
    await flushPromises()
    expect(wrapper.find('button[type="submit"]').text()).toBe('Fortsett til betaling')
  })

  it('shows the closed notice instead of the form when the salon does not take walk-ins', async () => {
    shopStatusStore.status.value = { isOpen: false, acceptsWalkIns: false, nextOpening: null }
    const wrapper = mount(BookingForm, { global: { mocks: { $router: mockRouter } } })
    await flushPromises()

    expect(shopStatusStore.fetchStatus).toHaveBeenCalled()
    expect(wrapper.find('form').exists()).toBe(false)
    expect(wrapper.text()).toContain('Salongen er stengt nå')
    await wrapper.find('button').trigger('click')
    expect(mockRouter.push).toHaveBeenCalledWith('/')
  })
})
