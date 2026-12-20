import { describe, it, expect } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import { defineComponent } from 'vue'
import App from '../App.vue'

describe('App', () => {
  it('renders the matched route', async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/', component: defineComponent({ template: '<p class="home">hjem</p>' }) },
        { path: '/annen', component: defineComponent({ template: '<p class="other">annen</p>' }) },
      ],
    })
    await router.push('/')
    await router.isReady()

    const wrapper = mount(App, { global: { plugins: [router] } })
    expect(wrapper.find('.home').text()).toBe('hjem')

    await router.push('/annen')
    await flushPromises()
    expect(wrapper.find('.other').text()).toBe('annen')
  })
})
