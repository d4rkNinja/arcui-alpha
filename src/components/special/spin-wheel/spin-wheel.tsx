'use client'
import { motion } from 'motion/react'
import { useState } from 'react'
import { duration, easing } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { kit, Stack, Swap } from '../../kit/kit'
import { Button } from '../../actions/button/button'

/** A weighted prize wheel. The winner is chosen first, then the wheel settles on it. */
export function SpinWheel({ prizes = [{ label: '10% off', weight: 4 }, { label: 'Free month', weight: 1 }, { label: 'Sticker pack', weight: 3 }, { label: 'Try again', weight: 4 }], random = Math.random }: { prizes?: { label: string; weight: number }[]; random?: () => number }) {
  const [turn, setTurn] = useState(0)
  const [spinning, setSpinning] = useState(false)
  const [won, setWon] = useState<number | null>(null)
  const reduced = useReducedMotion()
  const slice = 360 / prizes.length
  const spin = () => {
    let roll = random() * prizes.reduce((a, p) => a + p.weight, 0)
    const index = prizes.findIndex((p) => (roll -= p.weight) < 0)
    const pick = index < 0 ? prizes.length - 1 : index
    setSpinning(true)
    setWon(pick)
    setTurn((t) => t - (t % 360) + 360 * 5 + (360 - (pick * slice + slice / 2)))
    if (reduced) setSpinning(false)
  }
  const point = (deg: number) => `${50 + 48 * Math.sin((deg * Math.PI) / 180)} ${50 - 48 * Math.cos((deg * Math.PI) / 180)}`
  return (
    <Stack className={kit.center} style={{ maxWidth: '18rem', marginInline: 'auto' }}>
      <span aria-hidden="true" style={{ color: 'var(--accent)' }}>▼</span>
      <motion.svg viewBox="0 0 100 100" width="100%" aria-hidden="true" animate={{ rotate: turn }} transition={reduced ? { duration: 0 } : { duration: duration.ambient * 2, ease: easing.enter }} onAnimationComplete={() => setSpinning(false)}>
        {prizes.map((p, i) => (
          <g key={p.label}>
            <path d={`M50 50 L${point(i * slice)} A48 48 0 0 1 ${point((i + 1) * slice)}Z`} fill={`color-mix(in oklab, var(--series-${(i % 4) + 1}) 35%, var(--surface))`} stroke="var(--surface)" />
            <text x="50" y="18" textAnchor="middle" fontSize="6" fill="var(--foreground)" transform={`rotate(${i * slice + slice / 2} 50 50)`}>{p.label}</text>
          </g>
        ))}
      </motion.svg>
      <Button loading={spinning} onClick={spin}>Spin the wheel</Button>
      <span role="status" className={kit.heading}><Swap id={spinning ? 'spin' : String(won) + turn}>{spinning ? 'Spinning' : won === null ? 'Good luck' : prizes[won].label}</Swap></span>
    </Stack>
  )
}
