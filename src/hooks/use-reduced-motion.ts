'use client'
import { useSyncExternalStore } from 'react'

/**
 * True when the OS asks for reduced motion OR the app sets <html data-motion="reduced">.
 * Every animated item in the library reads the preference from here.
 */
const query = '(prefers-reduced-motion: reduce)'

function subscribe(notify: () => void) {
  const media = window.matchMedia?.(query)
  media?.addEventListener('change', notify)
  const observer = new MutationObserver(notify)
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-motion'] })
  return () => {
    media?.removeEventListener('change', notify)
    observer.disconnect()
  }
}

const snapshot = () =>
  document.documentElement.dataset.motion === 'reduced' || (window.matchMedia?.(query).matches ?? false)

export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, snapshot, () => false)
}
