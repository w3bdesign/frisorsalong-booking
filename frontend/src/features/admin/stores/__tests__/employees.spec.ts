import { describe, it, expect, beforeEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { AxiosError, AxiosHeaders } from 'axios'
import api from '@/lib/api'
import type { Employee } from '@/types'
import { useEmployeesStore } from '../employees'

vi.mock('@/lib/api', () => ({
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}))

const mockGet = vi.mocked(api.get)
const mockPost = vi.mocked(api.post)
const mockPatch = vi.mocked(api.patch)
const mockDelete = vi.mocked(api.delete)

const apiError = (status: number, message?: string) =>
  new AxiosError('Request failed', 'ERR_BAD_RESPONSE', undefined, undefined, {
    data: message ? { message } : {},
    status,
    statusText: '',
    headers: {},
    config: { headers: new AxiosHeaders() },
  })

const employee = (id: string, isActive = true): Employee => ({
  id,
  specializations: ['klipp'],
  availability: {},
  isActive,
  createdAt: '2024-01-01T00:00:00Z',
  updatedAt: '2024-01-01T00:00:00Z',
  user: { id: `u${id}`, firstName: `Ansatt ${id}`, lastName: 'Etternavn', email: `${id}@salong.no`, role: 'employee' },
})

/** Returns a promise and a resolver so the in-flight loading state can be asserted. */
const deferred = <T>() => {
  let resolve: (value: T) => void = () => {}
  const promise = new Promise<T>((r) => (resolve = r))
  return { promise, resolve }
}

describe('Employees Store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
  })

  describe('getters', () => {
    it('filters active employees and finds employees by id', () => {
      const store = useEmployeesStore()
      store.employees = [employee('1'), employee('2', false), employee('3')]

      expect(store.getActiveEmployees.map((e) => e.id)).toEqual(['1', '3'])
      expect(store.getEmployeeById('2')?.isActive).toBe(false)
      expect(store.getEmployeeById('404')).toBeUndefined()
    })
  })

  describe('fetchEmployees', () => {
    it('loads employees and toggles loading', async () => {
      const { promise, resolve } = deferred<{ data: Employee[] }>()
      mockGet.mockReturnValue(promise as ReturnType<typeof api.get>)
      const store = useEmployeesStore()
      store.error = 'gammel feil'

      const pending = store.fetchEmployees()
      expect(store.loading).toBe(true)
      expect(store.error).toBeNull()

      resolve({ data: [employee('1')] })
      await pending

      expect(mockGet).toHaveBeenCalledWith('/employees')
      expect(store.employees).toHaveLength(1)
      expect(store.loading).toBe(false)
    })

    it('stores a Norwegian error on failure', async () => {
      mockGet.mockRejectedValue(apiError(500))
      const store = useEmployeesStore()

      await store.fetchEmployees()

      expect(store.error).toBe('Kunne ikke hente ansatte')
      expect(store.loading).toBe(false)
    })
  })

  describe('createEmployee', () => {
    it('posts the data, appends the employee and returns the temporary password', async () => {
      const created = { employee: employee('9'), temporaryPassword: 'midlertidig123' }
      mockPost.mockResolvedValue({ data: created })
      const store = useEmployeesStore()
      store.employees = [employee('1')]

      await expect(store.createEmployee({ specializations: ['farge'] })).resolves.toEqual(created)

      expect(mockPost).toHaveBeenCalledWith('/employees', { specializations: ['farge'] })
      expect(store.employees.map((e) => e.id)).toEqual(['1', '9'])
      expect(store.loading).toBe(false)
    })

    it('stores the backend message and rethrows', async () => {
      const error = apiError(400, 'E-post er allerede i bruk')
      mockPost.mockRejectedValue(error)
      const store = useEmployeesStore()

      await expect(store.createEmployee({})).rejects.toBe(error)

      expect(store.error).toBe('E-post er allerede i bruk')
      expect(store.employees).toEqual([])
      expect(store.loading).toBe(false)
    })

    it('falls back to a Norwegian message', async () => {
      mockPost.mockRejectedValue(apiError(500))
      const store = useEmployeesStore()

      await expect(store.createEmployee({})).rejects.toBeInstanceOf(AxiosError)
      expect(store.error).toBe('Kunne ikke opprette ansatt')
    })
  })

  describe('resetPassword', () => {
    it('returns the new temporary password', async () => {
      mockPost.mockResolvedValue({ data: { temporaryPassword: 'nytt-passord' } })
      const store = useEmployeesStore()

      await expect(store.resetPassword('3')).resolves.toEqual({ temporaryPassword: 'nytt-passord' })

      expect(mockPost).toHaveBeenCalledWith('/employees/3/reset-password')
      expect(store.loading).toBe(false)
    })

    it('stores the error and rethrows', async () => {
      const error = apiError(500)
      mockPost.mockRejectedValue(error)
      const store = useEmployeesStore()

      await expect(store.resetPassword('3')).rejects.toBe(error)

      expect(store.error).toBe('Kunne ikke tilbakestille passord')
      expect(store.loading).toBe(false)
    })
  })

  describe('updateEmployee', () => {
    it('replaces the employee in the list', async () => {
      const updated = { ...employee('2'), specializations: ['skjegg'] }
      mockPatch.mockResolvedValue({ data: updated })
      const store = useEmployeesStore()
      store.employees = [employee('1'), employee('2'), employee('3')]

      await expect(store.updateEmployee('2', { specializations: ['skjegg'] })).resolves.toEqual(updated)

      expect(mockPatch).toHaveBeenCalledWith('/employees/2', { specializations: ['skjegg'] })
      expect(store.employees.map((e) => e.specializations[0])).toEqual(['klipp', 'skjegg', 'klipp'])
      expect(store.loading).toBe(false)
    })

    it('leaves the list alone when the employee is not loaded', async () => {
      const updated = employee('9')
      mockPatch.mockResolvedValue({ data: updated })
      const store = useEmployeesStore()
      store.employees = [employee('1')]

      await expect(store.updateEmployee('9', {})).resolves.toEqual(updated)

      expect(store.employees.map((e) => e.id)).toEqual(['1'])
    })

    it('stores the error and rethrows', async () => {
      const error = apiError(403)
      mockPatch.mockRejectedValue(error)
      const store = useEmployeesStore()

      await expect(store.updateEmployee('2', {})).rejects.toBe(error)

      expect(store.error).toBe('Ingen tilgang: Du har ikke tillatelse til å se denne ressursen')
      expect(store.loading).toBe(false)
    })

    it('falls back to a Norwegian message', async () => {
      mockPatch.mockRejectedValue(apiError(500))
      const store = useEmployeesStore()

      await expect(store.updateEmployee('2', {})).rejects.toBeInstanceOf(AxiosError)
      expect(store.error).toBe('Kunne ikke oppdatere ansatt')
    })
  })

  describe('deleteEmployee', () => {
    it('removes the employee from the list', async () => {
      mockDelete.mockResolvedValue({ data: {} })
      const store = useEmployeesStore()
      store.employees = [employee('1'), employee('2')]

      await store.deleteEmployee('1')

      expect(mockDelete).toHaveBeenCalledWith('/employees/1')
      expect(store.employees.map((e) => e.id)).toEqual(['2'])
      expect(store.loading).toBe(false)
    })

    it('keeps the list, stores the error and rethrows', async () => {
      const error = apiError(500)
      mockDelete.mockRejectedValue(error)
      const store = useEmployeesStore()
      store.employees = [employee('1')]

      await expect(store.deleteEmployee('1')).rejects.toBe(error)

      expect(store.error).toBe('Kunne ikke slette ansatt')
      expect(store.employees).toHaveLength(1)
      expect(store.loading).toBe(false)
    })
  })
})
