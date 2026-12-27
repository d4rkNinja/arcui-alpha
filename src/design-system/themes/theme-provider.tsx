'use client'
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from 'react'
import { MotionConfig } from 'motion/react'
import { brands, defaultAccent, defaultDensity, type AccentName, type Density } from '../tokens/tokens'
import { transitions } from '../motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import '../tokens/tokens.css'

export type Appearance = 'light' | 'dark' | 'system'
export type ThemeState = {
  appearance: Appearance
  accent: AccentName
  density: Density
  brand: keyof typeof brands & string
  reducedMotion: boolean
}
type ThemeApi = ThemeState & { resolved: 'light' | 'dark'; set: (patch: Partial<ThemeState>) => void }

const defaults: ThemeState = { appearance: 'system', accent: defaultAccent, density: defaultDensity, brand: 'default', reducedMotion: false }
const ThemeContext = createContext<ThemeApi | null>(null)
// The server has no DOM; layout effects only matter in the browser.
const useBrowserLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect

function load(key: string, fallback: ThemeState): ThemeState {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? '{}')
    // spacious was renamed; a preference saved by an older version still applies.
    if (saved.density === 'spacious') saved.density = 'comfortable'
    return { ...fallback, ...saved }
  } catch {
    return fallback
  }
}

/**
 * Applies appearance, accent, density, brand and motion to <html>. The first render uses the defaults so server and
 * client markup match; the saved choice is restored before the browser paints.
 */
export function ThemeProvider({ children, initial, storageKey = 'ui-system-theme' }: { children: ReactNode; initial?: Partial<ThemeState>; /** null keeps choices in memory only. */ storageKey?: string | null }) {
  const [state, setState] = useState<ThemeState>(() => ({ ...defaults, ...initial }))
  const [loaded, setLoaded] = useState(!storageKey)
  const [systemDark, setSystemDark] = useState(false)

  useBrowserLayoutEffect(() => {
    if (!storageKey) return
    setState((current) => load(storageKey, current))
    setLoaded(true)
  }, [storageKey])

  useBrowserLayoutEffect(() => {
    const media = window.matchMedia?.('(prefers-color-scheme: dark)')
    const onChange = () => setSystemDark(media?.matches ?? false)
    onChange()
    media?.addEventListener('change', onChange)
    return () => media?.removeEventListener('change', onChange)
  }, [])

  const resolved = state.appearance === 'system' ? (systemDark ? 'dark' : 'light') : state.appearance

  useBrowserLayoutEffect(() => {
    const root = document.documentElement
    root.dataset.theme = resolved
    root.dataset.accent = state.accent
    root.dataset.density = state.density
    root.dataset.brand = state.brand
    if (state.reducedMotion) root.dataset.motion = 'reduced'
    else delete root.dataset.motion
    if (!storageKey || !loaded) return
    try {
      localStorage.setItem(storageKey, JSON.stringify(state))
    } catch {
      /* storage can be unavailable (private mode); the theme still applies */
    }
  }, [state, resolved, storageKey, loaded])

  const set = useCallback((patch: Partial<ThemeState>) => {
    setState((current) => (Object.entries(patch).every(([k, v]) => current[k as keyof ThemeState] === v) ? current : { ...current, ...patch }))
  }, [])
  const reduced = useReducedMotion()
  const api = useMemo<ThemeApi>(() => ({ ...state, resolved, set }), [state, resolved, set])

  return (
    <ThemeContext.Provider value={api}>
      <MotionConfig reducedMotion={state.reducedMotion || reduced ? 'always' : 'never'} transition={transitions.spring}>
        {children}
      </MotionConfig>
    </ThemeContext.Provider>
  )
}

/** The theme when a provider is present, otherwise null. */
export const useOptionalTheme = () => useContext(ThemeContext)

export function useTheme(): ThemeApi {
  const api = useContext(ThemeContext)
  if (!api) throw new Error('useTheme must be used inside <ThemeProvider>')
  return api
}
