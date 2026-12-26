'use client'
import { AnimatePresence, motion } from 'motion/react'
import { useState, type PointerEvent } from 'react'
import { fade, transitions } from '../../../design-system/motion/presets'
import { kit, Stack } from '../../kit/kit'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'

const colors = [{ value: 'sea', label: 'Sea', token: 'var(--series-1)' }, { value: 'plum', label: 'Plum', token: 'var(--series-2)' }, { value: 'clay', label: 'Clay', token: 'var(--series-3)' }]
const views = ['Front', 'Side', 'Detail']

/** Product media with hover zoom, thumbnails and colour variants that crossfade. */
export function ProductViewer({ name = 'Sample carafe' }: { name?: string }) {
  const [color, setColor] = useState('sea')
  const [view, setView] = useState(0)
  const [zoom, setZoom] = useState<{ x: number; y: number } | null>(null)
  const tone = colors.find((c) => c.value === color)!.token
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return
    const r = e.currentTarget.getBoundingClientRect()
    setZoom({ x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 })
  }
  const art = (v: number, c: string) => (
    <svg viewBox="0 0 100 100" width="100%" height="100%" role="img" aria-label={`${name}, ${color}, ${views[v].toLowerCase()} view`}>
      {v === 2 ? <circle cx="50" cy="50" r="34" fill={c} /> : <path d={v ? 'M44 18h12v16c10 6 12 12 12 24v18c0 6-4 8-18 8s-18-2-18-8V58c0-12 2-18 12-24z' : 'M40 16h20v18c14 6 18 14 18 26v16c0 6-8 8-28 8s-28-2-28-8V60c0-12 4-20 18-26z'} fill={c} />}
      <path d="M38 62c0-10 4-16 10-20" stroke="var(--surface)" strokeWidth="2" fill="none" strokeLinecap="round" />
    </svg>
  )
  return (
    <Stack style={{ maxWidth: 'var(--width-panel)' }}>
      <div className={kit.stage} onPointerMove={move} onPointerLeave={() => setZoom(null)} style={{ aspectRatio: '4 / 3' }}>
        <AnimatePresence initial={false}>
          <motion.div key={color + view} {...fade} style={{ position: 'absolute', inset: 0 }}>
            <motion.div animate={{ scale: zoom ? 2 : 1 }} transition={transitions.spring} style={{ width: '100%', height: '100%', transformOrigin: zoom ? `${zoom.x}% ${zoom.y}%` : 'center' }}>{art(view, tone)}</motion.div>
          </motion.div>
        </AnimatePresence>
      </div>
      <div className={kit.row} role="group" aria-label="Views">
        {views.map((v, i) => <button key={v} type="button" className={kit.choice} aria-pressed={view === i} onClick={() => setView(i)}>{v}</button>)}
      </div>
      <SegmentedControl label="Colour" value={color} onValueChange={setColor} options={colors} />
    </Stack>
  )
}
