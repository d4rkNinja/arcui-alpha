'use client'
import { useEffect, useState, type RefObject } from 'react'

/**
 * True while the element is on screen and the tab is visible. Gate loops, canvases and simulated streams on it,
 * so nothing keeps working where nobody is looking. Without IntersectionObserver it stays true.
 */
export function useActive(ref: RefObject<Element | null>) {
  const [onScreen, setOnScreen] = useState(true)
  const [visible, setVisible] = useState(true)
  useEffect(() => {
    const node = ref.current
    if (!node || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(([entry]) => setOnScreen(entry.isIntersecting))
    observer.observe(node)
    return () => observer.disconnect()
  }, [ref])
  useEffect(() => {
    const sync = () => setVisible(document.visibilityState !== 'hidden')
    sync()
    document.addEventListener('visibilitychange', sync)
    return () => document.removeEventListener('visibilitychange', sync)
  }, [])
  return onScreen && visible
}
