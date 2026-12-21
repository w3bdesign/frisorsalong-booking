import { describe, it, expect, vi, afterEach } from 'vitest'
import { must } from '@/__tests__/must'
import { mount } from '@vue/test-utils'
import { defineComponent, h, nextTick, ref } from 'vue'
import { useDialog } from '../useDialog'

const open = ref(false)
const onClose = vi.fn()

const Harness = (withPanel: boolean, buttons: string[] = []) =>
  defineComponent({
    setup() {
      const panel = ref<HTMLElement | null>(null)
      useDialog(() => open.value, panel, onClose)
      return () =>
        open.value && withPanel
          ? h(
              'div',
              { ref: panel, tabindex: -1, id: 'panel' },
              buttons.map((id) => h('button', { id }, id)),
            )
          : h('span')
    },
  })

const press = (key: string, init: KeyboardEventInit = {}) => {
  const event = new KeyboardEvent('keydown', { key, cancelable: true, ...init })
  document.dispatchEvent(event)
  return event
}

const openDialog = async (buttons: string[] = []) => {
  const wrapper = mount(Harness(true, buttons), { attachTo: document.body })
  open.value = true
  await nextTick()
  await nextTick()
  return wrapper
}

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

  it('wraps Tab from the last control to the first and Shift+Tab back', async () => {
    const wrapper = await openDialog(['first', 'middle', 'last'])
    const byId = (id: string) => must(document.getElementById(id))

    // Shift+Tab on the panel itself goes to the last control
    expect(press('Tab', { shiftKey: true }).defaultPrevented).toBe(true)
    expect(document.activeElement?.id).toBe('last')

    expect(press('Tab').defaultPrevented).toBe(true)
    expect(document.activeElement?.id).toBe('first')

    expect(press('Tab', { shiftKey: true }).defaultPrevented).toBe(true)
    expect(document.activeElement?.id).toBe('last')

    // In the middle the browser moves focus as usual
    byId('middle').focus()
    expect(press('Tab').defaultPrevented).toBe(false)
    expect(press('Tab', { shiftKey: true }).defaultPrevented).toBe(false)
    wrapper.unmount()
  })

  it('pulls focus back into the panel when it has escaped', async () => {
    const outside = document.createElement('button')
    document.body.appendChild(outside)
    const wrapper = await openDialog(['only'])
    outside.focus()

    expect(press('Tab').defaultPrevented).toBe(true)
    expect(document.activeElement?.id).toBe('only')
    wrapper.unmount()
  })

  it('keeps focus on a panel without controls', async () => {
    const wrapper = await openDialog()
    expect(press('Tab').defaultPrevented).toBe(true)
    expect(document.activeElement?.id).toBe('panel')
    wrapper.unmount()
  })

  it('ignores Tab while the panel element is missing', async () => {
    const wrapper = mount(Harness(false), { attachTo: document.body })
    open.value = true
    await nextTick()
    expect(press('Tab').defaultPrevented).toBe(false)
    wrapper.unmount()
  })

  it('does not focus an opener that has left the page', async () => {
    const opener = document.createElement('button')
    document.body.appendChild(opener)
    opener.focus()
    const wrapper = await openDialog()
    opener.remove()

    open.value = false
    await nextTick()
    expect(document.activeElement).not.toBe(opener)
    wrapper.unmount()
  })
})
