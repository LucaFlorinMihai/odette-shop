import { useEffect, type RefObject } from 'react'

/**
 * Comportament comun pentru ferestrele modale: blochează derularea paginii,
 * mută focusul în fereastră, închide la Escape și readuce focusul la închidere.
 */
export function useModal(open: boolean, onClose: () => void, initialFocus: RefObject<HTMLElement | null>) {
  useEffect(() => {
    if (!open) return
    const previouslyFocused = document.activeElement as HTMLElement | null
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    initialFocus.current?.focus()

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = previousOverflow
      previouslyFocused?.focus?.()
    }
  }, [open, onClose, initialFocus])
}
