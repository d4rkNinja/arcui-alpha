/** Motion constants derived from the single token source. Arc-compatible API for vendored items. */
import { blur, delay, distance, duration, durationV1, easing, legacySpring, scale, spring, stagger } from '../tokens/tokens'

export const motionTokens = {
  duration: durationV1,
  ease: easing,
  spring: legacySpring,
  stagger,
  blur,
  delay,
  distance,
  scale,
} as const

export const motionTokensV2 = {
  ...motionTokens,
  duration,
  spring,
  press: { scale: scale.press, icon: scale['press-icon'], wide: scale['press-wide'] },
} as const

/** A press scale a theme can lighten: Motion resolves the CSS variable when the press starts. */
export function pressScale(fallback: number, kind: 'base' | 'icon' = 'base'): string {
  return `var(--press-scale${kind === 'icon' ? '-icon' : ''}, ${fallback})`
}

/** Overlay two faces in place: the outgoing one leaves first, the incoming one follows. */
export function morphFade(reduced: boolean) {
  const { duration } = motionTokens
  return {
    initial: reduced ? (false as const) : { opacity: 0 },
    animate: { opacity: 1 },
    exit: { opacity: 0, transition: { duration: reduced ? 0 : duration.instant, ease: 'linear' as const } },
    transition: { duration: reduced ? 0 : duration.fast, delay: reduced ? 0 : stagger.item, ease: easing.enter },
  }
}
