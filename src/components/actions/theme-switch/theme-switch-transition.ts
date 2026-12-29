'use client'
import { flushSync } from 'react-dom'
import { duration, easing } from '../../../design-system/tokens/tokens'
import type { ThemeSwitchVariant } from './theme-switch'

type Transition = { ready: Promise<void>; finished: Promise<void> }
type TransitionDocument = Document & { startViewTransition?: (update: () => void) => Transition }

// The old snapshot holds still while the new one is uncovered over it. Document level pseudo elements cannot live in a
// CSS module, which Next.js requires to use local selectors only, so the rule is added once on first use.
const snapshotRules = 'html[data-theme-transition]::view-transition-old(root),html[data-theme-transition]::view-transition-new(root){animation:none;mix-blend-mode:normal}'

function installRules() {
  if (document.querySelector('style[data-theme-transition-rules]')) return
  const style = document.createElement('style')
  style.dataset.themeTransitionRules = ''
  style.textContent = snapshotRules
  document.head.append(style)
}

/** Where each variant starts from and ends at, for the incoming page snapshot. */
function frames(variant: ThemeSwitchVariant, trigger: HTMLElement): Keyframe[] {
  if (variant === 'split') return [{ clipPath: 'inset(0 50% 0 50%)' }, { clipPath: 'inset(0 0 0 0)' }]
  if (variant === 'rise') return [{ clipPath: 'inset(100% 0 0 0)' }, { clipPath: 'inset(0 0 0 0)' }]
  const box = trigger.getBoundingClientRect()
  const x = box.left + box.width / 2
  const y = box.top + box.height / 2
  const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y))
  const circle = (r: number) => ({ clipPath: `circle(${r}px at ${x}px ${y}px)` })
  // "eclipse" opens from just beside the button, so the new appearance slides across it like a shadow.
  if (variant === 'eclipse') return [{ clipPath: `circle(0px at ${x + box.width}px ${y}px)` }, { clipPath: `circle(${radius + box.width}px at ${x}px ${y}px)` }]
  return [circle(0), circle(radius)]
}

/**
 * Applies a theme change behind the page transition that matches the switch variant, using the View Transitions API.
 * Falls back to a plain update where the API is missing or motion is reduced.
 */
export function runThemeTransition(update: () => void, variant: ThemeSwitchVariant, trigger: HTMLElement) {
  const root = document.documentElement
  const doc = document as TransitionDocument
  const reduced = root.dataset.motion === 'reduced' || (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false)
  if (!doc.startViewTransition || reduced) return update()
  installRules()
  root.dataset.themeTransition = variant
  const transition = doc.startViewTransition(() => flushSync(update))
  const clear = () => { delete root.dataset.themeTransition }
  transition.ready.then(() => {
    root.animate(frames(variant, trigger), {
      duration: duration.deliberate * 1000,
      easing: `cubic-bezier(${easing.inOut.join(',')})`,
      pseudoElement: '::view-transition-new(root)',
    })
  }, clear)
  transition.finished.then(clear, clear)
}
