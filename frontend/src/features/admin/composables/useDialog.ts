import { nextTick, onBeforeUnmount, watch, type Ref, type WatchSource } from 'vue'

/**
 * Shared behaviour for the admin modal dialogs: when the dialog opens, focus
 * moves to its panel, Tab and Shift+Tab cycle inside it, and Escape closes it;
 * when it closes, focus goes back to the control that opened it (if that
 * control is still on the page).
 */
export function useDialog(
  isOpen: WatchSource<boolean>,
  panel: Ref<HTMLElement | null>,
  onClose: () => void,
) {
  let opener: HTMLElement | null = null

  const onKeydown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') onClose()
    else if (event.key === 'Tab' && panel.value) trapTab(event, panel.value)
  }

  watch(
    isOpen,
    async (open) => {
      if (open) {
        opener = document.activeElement as HTMLElement | null
        document.addEventListener('keydown', onKeydown)
        await nextTick()
        panel.value?.focus()
      } else {
        document.removeEventListener('keydown', onKeydown)
        if (opener?.isConnected) opener.focus()
        opener = null
      }
    },
    { immediate: true },
  )

  onBeforeUnmount(() => { document.removeEventListener('keydown', onKeydown); })
}

const FOCUSABLE = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',')

/** Keeps Tab focus inside the panel: wraps from the last control to the first and back. */
function trapTab(event: KeyboardEvent, panel: HTMLElement): void {
  const focusable = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE))
  const first = focusable.at(0)
  const last = focusable.at(-1)
  if (first === undefined || last === undefined) {
    event.preventDefault()
    panel.focus()
    return
  }

  const active = document.activeElement

  const wrapsBackward = event.shiftKey && (active === first || active === panel)
  const wrapsForward = !event.shiftKey && active === last
  if (wrapsBackward) {
    event.preventDefault()
    last.focus()
  } else if (!panel.contains(active) || wrapsForward) {
    event.preventDefault()
    first.focus()
  }
}
