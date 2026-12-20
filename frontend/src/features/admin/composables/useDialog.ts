import { nextTick, onBeforeUnmount, watch, type Ref, type WatchSource } from 'vue'

/**
 * Shared behaviour for the admin modal dialogs: when the dialog opens, focus
 * moves to its panel and Escape closes it; when it closes, focus goes back to
 * the control that opened it.
 */
export function useDialog(
  isOpen: WatchSource<boolean>,
  panel: Ref<HTMLElement | null>,
  onClose: () => void,
) {
  let opener: HTMLElement | null = null

  const onKeydown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') onClose()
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
        opener?.focus()
        opener = null
      }
    },
    { immediate: true },
  )

  onBeforeUnmount(() => document.removeEventListener('keydown', onKeydown))
}
