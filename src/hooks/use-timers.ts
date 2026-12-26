'use client'
import { useCallback, useEffect, useRef, useState } from 'react'

/** Interval that pauses when `ms` is null and while the tab is hidden. */
export function useInterval(callback: () => void, ms: number | null) {
  const saved = useRef(callback)
  useEffect(() => {
    saved.current = callback
  })
  useEffect(() => {
    if (ms === null) return
    const id = window.setInterval(() => {
      if (!document.hidden) saved.current()
    }, ms)
    return () => window.clearInterval(id)
  }, [ms])
}

/** setTimeout that is cleared on unmount and before rescheduling. */
export function useTimeout() {
  const id = useRef<number>(undefined)
  useEffect(() => () => window.clearTimeout(id.current), [])
  return useCallback((fn: () => void, ms: number) => {
    window.clearTimeout(id.current)
    id.current = window.setTimeout(fn, ms)
  }, [])
}

export type AsyncState = 'idle' | 'pending' | 'done' | 'error'

/** idle -> pending -> done | error. Without a task it simulates latency so demos behave like the real thing. */
export function useAsyncAction(task?: () => Promise<unknown> | unknown, delay = 700) {
  const [state, setState] = useState<AsyncState>('idle')
  const alive = useRef(true)
  const later = useTimeout()
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])
  const run = useCallback(async () => {
    setState('pending')
    try {
      if (task) await task()
      else await new Promise<void>((resolve) => later(resolve, delay))
      if (alive.current) setState('done')
    } catch {
      if (alive.current) setState('error')
    }
  }, [task, delay, later])
  return { state, run, reset: useCallback(() => setState('idle'), []) }
}

/** Reveals `text` a few characters at a time, like a streaming response. */
export function useStream(text: string, active = true, perTick = 3, ms = 24) {
  const [length, setLength] = useState(0)
  const [source, setSource] = useState(text)
  if (source !== text) {
    setSource(text)
    setLength(0)
  }
  useInterval(() => setLength((n) => Math.min(text.length, n + perTick)), active && length < text.length ? ms : null)
  return { text: text.slice(0, length), done: length >= text.length, restart: useCallback(() => setLength(0), []) }
}
