import { describe, it, expect, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import { defineComponent } from 'vue'
import PublicLayout from '../PublicLayout.vue'

vi.mock('@/features/customer/components/WaitingTimeDisplay.vue', () => ({
  default: defineComponent({ name: 'WaitingTimeDisplay', template: '<div data-test="waiting-time" />' }),
}))

describe('PublicLayout', () => {
  it('renders the header links, the waiting time and the child route', async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/', component: defineComponent({ template: '<p class="child">tjenester</p>' }) },
        { path: '/tv-display', component: defineComponent({ template: '<p>tv</p>' }) },
        { path: '/personvern', component: defineComponent({ template: '<p>personvern</p>' }) },
      ],
    })
    await router.push('/')
    await router.isReady()

    const wrapper = mount(PublicLayout, { global: { plugins: [router] } })
    await flushPromises()

    const links = wrapper.findAll('header a')
    expect(links.map((a) => [a.text(), a.attributes('href')])).toEqual([
      ['Frisørsalong', '/'],
      ['TV-visning', '/tv-display'],
    ])
    expect(wrapper.find('footer a').attributes('href')).toBe('/personvern')
    expect(wrapper.find('[data-test="waiting-time"]').exists()).toBe(true)
    expect(wrapper.find('.child').text()).toBe('tjenester')
  })
})
