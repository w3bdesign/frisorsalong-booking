import { describe, it, expect, beforeEach, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { AxiosError, type AxiosResponse } from 'axios'
import api from '@/lib/api'
import { useAuthStore } from '../../stores/auth'
import PasswordView from '../PasswordView.vue'

vi.mock('@/lib/api', () => ({ default: { patch: vi.fn() } }))
const mockPatch = vi.mocked(api.patch)

const fill = async (current: string, next: string, repeat = next) => {
  const wrapper = mount(PasswordView)
  await wrapper.find('#password-current').setValue(current)
  await wrapper.find('#password-new').setValue(next)
  await wrapper.find('#password-repeat').setValue(repeat)
  await wrapper.find('form').trigger('submit')
  await flushPromises()
  return wrapper
}

describe('PasswordView', () => {
  beforeEach(() => {
    mockPatch.mockReset()
    localStorage.clear()
    setActivePinia(createPinia())
  })

  it('changes the password and clears the form', async () => {
    mockPatch.mockResolvedValue({ data: { token: 'new-token' } })

    const wrapper = await fill('gammeltpassord', 'nyttpassord1')

    expect(mockPatch).toHaveBeenCalledWith('/auth/password', {
      currentPassword: 'gammeltpassord',
      newPassword: 'nyttpassord1',
    })
    expect(wrapper.find('output').text()).toBe('Passordet er endret. Andre enheter er logget ut.')
    // The old token stops working, so the session continues on the new one.
    expect(useAuthStore().token).toBe('new-token')
    expect(localStorage.getItem('admin_token')).toBe('new-token')
    expect((wrapper.find('#password-current').element as HTMLInputElement).value).toBe('')
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    expect(wrapper.find('button[type="submit"]').text()).toBe('Bytt passord')
  })

  it('stops when the new passwords differ', async () => {
    const wrapper = await fill('gammeltpassord', 'nyttpassord1', 'nyttpassord2')

    expect(mockPatch).not.toHaveBeenCalled()
    expect(wrapper.find('[role="alert"]').text()).toBe('De nye passordene er ikke like')
  })

  it('shows the server’s message when it refuses', async () => {
    mockPatch.mockRejectedValue(
      new AxiosError('Bad Request', '400', undefined, undefined, {
        status: 400,
        data: { message: 'Det nåværende passordet er feil' },
      } as AxiosResponse),
    )

    const wrapper = await fill('feilpassord', 'nyttpassord1')

    expect(wrapper.find('[role="alert"]').text()).toBe('Det nåværende passordet er feil')
    expect(wrapper.find('output').text()).toBe('')
  })

  it('shows "Lagrer..." while saving', async () => {
    let finish: () => void = () => undefined
    mockPatch.mockReturnValue(
      new Promise((resolve) => {
        finish = () => {
          resolve({ data: { token: 'new-token' } })
        }
      }),
    )

    const wrapper = mount(PasswordView)
    await wrapper.find('#password-new').setValue('nyttpassord1')
    await wrapper.find('#password-repeat').setValue('nyttpassord1')
    await wrapper.find('form').trigger('submit')

    expect(wrapper.find('button[type="submit"]').text()).toBe('Lagrer...')
    finish()
    await flushPromises()
    expect(wrapper.find('button[type="submit"]').text()).toBe('Bytt passord')
  })
})
