'use client'
import { motion } from 'motion/react'
import { useState } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { kit, Stack, Swap } from '../../kit/kit'

const sample = [{ name: 'Sketch', color: 'var(--series-1)' }, { name: 'Render', color: 'var(--series-2)' }, { name: 'Photo', color: 'var(--series-3)' }, { name: 'Plan', color: 'var(--series-4)' }]

/** A folder that opens and fans its sheets out; pick one to preview. */
export function FileFolder({ name = 'Brand assets', files = sample }: { name?: string; files?: { name: string; color: string }[] }) {
  const [open, setOpen] = useState(false)
  const [picked, setPicked] = useState<string | null>(null)
  return (
    <Stack className={kit.center}>
      <div style={{ position: 'relative', height: '12rem', width: '100%' }}>
        {files.map((f, i) => {
          const d = i - (files.length - 1) / 2
          return (
            <motion.button key={f.name} type="button" aria-label={`Preview ${f.name}`} tabIndex={open ? 0 : -1} aria-hidden={!open} onClick={() => setPicked(f.name)} animate={open ? { x: d * 52, y: picked === f.name ? -28 : Math.abs(d) * 8 - 12, rotate: d * 9 } : { x: 0, y: 24, rotate: d * 2 }} whileHover={open ? { scale: 1.06 } : undefined} transition={transitions.gesture} className={kit.bare} style={{ position: 'absolute', left: 'calc(50% - 2.5rem)', top: '2rem', width: '5rem', height: '6.5rem', borderRadius: 'var(--radius-control)', background: f.color, boxShadow: 'var(--shadow-raised)' }} />
          )
        })}
        <motion.button type="button" aria-expanded={open} onClick={() => { setOpen(!open); setPicked(null) }} className={kit.panel} animate={{ rotateX: open ? -30 : 0 }} transition={transitions.layout} style={{ position: 'absolute', left: 'calc(50% - 5rem)', bottom: 0, width: '10rem', height: '5rem', zIndex: 'var(--z-raised)', transformOrigin: 'bottom', background: 'var(--surface-raised)', cursor: 'pointer', alignItems: 'center', justifyContent: 'center', padding: 'var(--space-2)' }}>
          {name}
        </motion.button>
      </div>
      <span role="status" className={kit.muted}><Swap id={picked ?? String(open)}>{picked ? `Previewing ${picked}` : open ? `${files.length} files` : 'Closed'}</Swap></span>
    </Stack>
  )
}
