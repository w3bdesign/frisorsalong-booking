import { describe, it, expect, vi, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { defineComponent, h, nextTick, ref } from 'vue'
import { useDialog } from '../useDialog'

const open = ref(false)
const onClose = vi.fn()

const Harness = (withPanel: boolean) =>
  defineComponent({
    setup() {
      const panel = ref<HTMLElement | null>(null)
      useDialog(() => open.value, panel, onClose)
      return () =>
        open.value && withPanel ? h('div', { ref: panel, tabindex: -1, id: 'panel' }) : h('span')
    },
  })

const press = (key: string) => document.dispatchEvent(new KeyboardEvent('keydown', { key }))

describe('useDialog', () => {
  afterEach(() => {
    open.value = false
    onClose.mockReset()
    document.body.innerHTML = ''
  })

  it('focuses the panel on open and returns focus to the opener on close', async () => {
    const opener = document.createElement('button')
    document.body.appendChild(opener)
    opener.focus()
    const wrapper = mount(Harness(true), { attachTo: document.body })

    open.value = true
    await nextTick()
    await nextTick()
    expect(document.activeElement?.id).toBe('panel')

    open.value = false
    await nextTick()
    expect(document.activeElement).toBe(opener)
    wrapper.unmount()
  })

  it('closes on Escape only while open and ignores other keys', async () => {
    const wrapper = mount(Harness(true), { attachTo: document.body })
    press('Escape')
    expect(onClose).not.toHaveBeenCalled()

    open.value = true
    await nextTick()
    press('Enter')
    expect(onClose).not.toHaveBeenCalled()
    press('Escape')
    expect(onClose).toHaveBeenCalledTimes(1)

    wrapper.unmount()
    press('Escape')
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('copes with a missing panel element', async () => {
    const wrapper = mount(Harness(false), { attachTo: document.body })
    open.value = true
    await nextTick()
    await nextTick()
    expect(document.activeElement).toBe(document.body)
    wrapper.unmount()
  })
})
