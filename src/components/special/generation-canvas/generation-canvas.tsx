'use client'
import { motion } from 'motion/react'
import { useState, type FormEvent } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { seeded } from '../../../utilities/cx'
import { useInterval } from '../../../hooks/use-timers'
import { kit, Panel, Row } from '../../kit/kit'
import { Button } from '../../actions/button/button'
import { Progress } from '../../feedback/progress/progress'

const hash = (s: string) => [...s].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) % 100000

/** A prompt-to-image surface where a block grid resolves into the result. The art is procedural demo output. */
export function GenerationCanvas({ initialPrompt = 'Quiet harbour at dawn' }: { initialPrompt?: string }) {
  const [prompt, setPrompt] = useState(initialPrompt)
  const [seed, setSeed] = useState(hash(initialPrompt))
  const [progress, setProgress] = useState(100)
  const [variant, setVariant] = useState(0)
  useInterval(() => setProgress((p) => Math.min(100, p + 8)), progress < 100 ? 120 : null)
  const art = (v: number) => { const r = seeded(seed + v * 977 + 1); const hue = 1 + Math.floor(r() * 4); return Array.from({ length: 64 }, (_, i) => `color-mix(in oklab, var(--series-${r() > 0.8 ? (hue % 4) + 1 : hue}) ${Math.round(15 + (i / 64) * 60 + r() * 25)}%, var(--surface))`) }
  const generate = (e: FormEvent) => { e.preventDefault(); if (prompt.trim()) { setSeed(hash(prompt)); setProgress(0) } }
  const grid = (v: number) => (
    <span style={{ display: 'grid', gridTemplateColumns: 'repeat(8, 1fr)', width: '100%', aspectRatio: '1' }}>
      {art(v).map((c, i) => <motion.span key={i} animate={{ backgroundColor: c, borderRadius: progress >= 100 ? '0%' : '50%', scale: progress >= 100 ? 1.02 : 0.3 + (progress / 100) * 0.6 }} transition={{ ...transitions.spring, delay: (i % 8) * 0.01 }} />)}
    </span>
  )
  return (
    <Panel style={{ maxWidth: 'var(--width-panel)' }}>
      <div role="img" aria-label={`Generated art for ${prompt}, variation ${variant + 1}`} style={{ borderRadius: 'var(--radius-control)', overflow: 'hidden' }}>{grid(variant)}</div>
      {progress < 100 && <Progress value={progress} label="Generating" showValue />}
      <Row role="group" aria-label="Variations">{[0, 1, 2, 3].map((v) => <button key={v} type="button" className={kit.choice} aria-pressed={variant === v} aria-label={`Variation ${v + 1}`} onClick={() => setVariant(v)} style={{ padding: 'var(--space-1)' }}>{grid(v)}</button>)}</Row>
      <form onSubmit={generate}><Row><input className={`${kit.input} ${kit.grow}`} aria-label="Prompt" value={prompt} onChange={(e) => setPrompt(e.target.value)} /><Button type="submit" loading={progress < 100}>Generate</Button></Row></form>
    </Panel>
  )
}
