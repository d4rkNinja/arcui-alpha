'use client'
import { animate, motion, useMotionValue, useTransform } from 'motion/react'
import { useEffect } from 'react'
import { transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import s from './lead-scoring.module.css'

/** A small score ring: the arc and the number count up together, and it turns while the lead is being scored. */
export function ScoreRing({ score, band, scoring, replay }: { score: number; band: string; scoring: boolean; replay: number }) {
  const reduced = useReducedMotion()
  const value = useMotionValue(score)
  const sweep = useTransform(value, (v) => v / 100)
  const digits = useTransform(value, (v) => String(Math.round(v)))

  useEffect(() => {
    if (scoring) return
    if (reduced) {
      value.set(score)
      return
    }
    // A rescore counts up from zero again.
    if (replay > 0) value.jump(0)
    const controls = animate(value, score, transitions.number)
    return () => controls.stop()
  }, [score, scoring, replay, reduced, value])

  return (
    <span className={s.ring} data-band={band} data-busy={scoring || undefined} aria-hidden="true">
      <svg viewBox="0 0 36 36" focusable="false">
        <circle className={s.ringTrack} cx="18" cy="18" r="15.5" />
        {scoring ? <circle className={s.ringArc} cx="18" cy="18" r="15.5" pathLength={1} strokeDasharray="0.25 0.75" /> : <motion.circle className={s.ringArc} cx="18" cy="18" r="15.5" style={{ pathLength: sweep }} />}
      </svg>
      <motion.span className={s.ringNum}>{scoring ? '' : digits}</motion.span>
    </span>
  )
}
