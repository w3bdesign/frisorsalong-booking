import { describe, it, expect } from 'vitest'
import { mount, RouterLinkStub } from '@vue/test-utils'
import PrivacyView from '../PrivacyView.vue'

describe('PrivacyView', () => {
  it('explains what is stored, why, for how long and the customer’s rights', () => {
    const wrapper = mount(PrivacyView, { global: { stubs: { RouterLink: RouterLinkStub } } })

    expect(wrapper.find('h1').text()).toBe('Personvern')
    expect(wrapper.findAll('h2').map((h) => h.text())).toEqual([
      'Hva vi lagrer',
      'Hvorfor',
      'Hvor lenge',
      'Dine rettigheter',
    ])
    expect(wrapper.text()).toContain('Etter 30 dager')
    expect(wrapper.text()).toContain('Datatilsynet')
    expect(wrapper.findComponent(RouterLinkStub).props('to')).toBe('/')
  })
})
