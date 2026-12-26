/** Motion constants derived from the single token source. Arc-compatible API for vendored items. */
import { blur, duration, easing, spring, stagger } from '../tokens/tokens'

export const motionTokens = { duration, ease: easing, spring, stagger, blur } as const

export const motionTokensV2 = {
  ...motionTokens,
  press: { scale: 0.97, icon: 0.97, wide: 0.985 },
} as const

/** A press scale a theme can lighten: Motion resolves the CSS variable when the press starts. */
export function pressScale(fallback: number, kind: 'base' | 'icon' = 'base'): string {
  return `var(--press-scale${kind === 'icon' ? '-icon' : ''}, ${fallback})`
}

/** Overlay two faces in place: the outgoing one leaves first, the incoming one follows. */
export function morphFade(reduced: boolean) {
  return {
    initial: reduced ? (false as const) : { opacity: 0 },
    animate: { opacity: 1 },
    exit: { opacity: 0, transition: { duration: reduced ? 0 : duration.instant, ease: 'linear' as const } },
    transition: { duration: reduced ? 0 : duration.fast, delay: reduced ? 0 : stagger.item, ease: easing.enter },
  }
}
