import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { AxiosError, AxiosHeaders } from 'axios'
import api from '@/lib/api'
import { useServicesStore } from '../services'
import type { Service } from '../services'

// Test data
const createMockService = (overrides: Partial<Service> = {}): Service => ({
  id: '1',
  name: 'Haircut',
  description: 'Basic haircut',
  duration: 30,
  price: '300',
  isActive: true,
  createdAt: '2023-01-01',
  updatedAt: '2023-01-01',
  ...overrides,
});

vi.mock('@/lib/api', () => ({ default: { get: vi.fn() } }))

const mockGet = vi.mocked(api.get)

// Helper functions
const mockFetchSuccess = (response: Service[] = []) => {
  mockGet.mockResolvedValue({ data: response })
}

const mockFetchError = (message: string) => {
  mockGet.mockRejectedValue(
    new AxiosError('Request failed', 'ERR_BAD_RESPONSE', undefined, undefined, {
      data: { message },
      status: 500,
      statusText: 'Internal Server Error',
      headers: {},
      config: { headers: new AxiosHeaders() },
    }),
  )
}

const mockNetworkError = () => {
  mockGet.mockRejectedValue(new AxiosError('Network Error', 'ERR_NETWORK'))
}

const waitForInitialFetch = () => new Promise((resolve) => setImmediate(resolve));

describe('Services Store', () => {
  let store: ReturnType<typeof useServicesStore>;
  const mockService = createMockService();

  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
    mockFetchSuccess([]); // Default to empty services list
    store = useServicesStore();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('has correct empty initial state', async () => {
    // Stub queueMicrotask to prevent auto-fetch from running before assertions
    const originalQueueMicrotask = globalThis.queueMicrotask;
    globalThis.queueMicrotask = vi.fn();

    // Create a fresh store with auto-fetch suppressed
    setActivePinia(createPinia());
    mockFetchSuccess([]);
    const freshStore = useServicesStore();

    // Initial state should show loading (before auto-fetch)
    expect(freshStore.isLoading).toBeTruthy();
    expect(freshStore.services).toEqual([]);
    expect(freshStore.error).toBeNull();
    expect(freshStore.selectedService).toBeNull();

    // Restore queueMicrotask and manually run fetch
    globalThis.queueMicrotask = originalQueueMicrotask;
    await freshStore.fetchServices();

    // After fetch completes
    expect(freshStore.isLoading).toBeFalsy();
    expect(freshStore.services).toEqual([]);
    expect(freshStore.error).toBeNull();
    expect(freshStore.selectedService).toBeNull();
  });

  it('fetches services successfully', async () => {
    mockFetchSuccess([mockService]);
    await store.fetchServices();

    expect(mockGet).toHaveBeenCalledWith('/services');
    expect(store.services).toEqual([mockService]);
    expect(store.isLoading).toBeFalsy();
    expect(store.error).toBeNull();
  });

  it('handles fetch error', async () => {
    mockFetchError('Failed to fetch services');
    await store.fetchServices();

    expect(store.services).toEqual([]);
    expect(store.isLoading).toBeFalsy();
    expect(store.error).toBe('Failed to fetch services');
  });

  it('handles network error', async () => {
    mockNetworkError();
    await store.fetchServices();

    expect(store.services).toEqual([]);
    expect(store.isLoading).toBeFalsy();
    expect(store.error).toBe('Kunne ikke hente tjenester');
  });

  it('selects a service', async () => {
    await waitForInitialFetch();

    store.selectService(mockService);
    expect(store.selectedService).toEqual(mockService);
  });

  it('clears selected service', async () => {
    await waitForInitialFetch();

    // First select a service
    store.selectService(mockService);
    expect(store.selectedService).toEqual(mockService);

    // Then clear it
    store.clearSelection();
    expect(store.selectedService).toBeNull();
  });
});
