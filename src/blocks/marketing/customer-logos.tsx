'use client'
import { useState, type PointerEvent } from 'react'
import { motion } from 'motion/react'
import { transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { kit, Panel, Collapse } from '../../components/kit/kit'

const brands = ['Northwind', 'Globex', 'Initech', 'Umbrella', 'Hooli', 'Stark', 'Wayne', 'Acme']

/** A logo wall that parts around the pointer; each name opens a short case note. Fictional brands. */
export function CustomerLogos({ names = brands }: { names?: string[] }) {
  const [mouse, setMouse] = useState<{ x: number; y: number } | null>(null)
  const [open, setOpen] = useState('')
  const [centres, setCentres] = useState<{ x: number; y: number }[]>([])
  const reduced = useReducedMotion()
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    setCentres([...e.currentTarget.children].map((c) => { const el = c as HTMLElement; return { x: el.offsetLeft + el.offsetWidth / 2 - e.currentTarget.offsetLeft, y: el.offsetTop + el.offsetHeight / 2 - e.currentTarget.offsetTop } }))
    setMouse({ x: e.clientX - r.left, y: e.clientY - r.top })
  }
  const push = (i: number) => {
    const c = centres[i]
    if (!mouse || !c || reduced) return { x: 0, y: 0 }
    const dx = c.x - mouse.x, dy = c.y - mouse.y, d = Math.hypot(dx, dy) || 1
    const force = Math.max(0, 1 - d / 120) * 14
    return { x: (dx / d) * force, y: (dy / d) * force }
  }
  return (
    <Panel title="Teams using the system" description="Fictional sample brands">
      <div className={kit.grid} style={{ ['--grid-min' as string]: '7rem' }} onPointerMove={move} onPointerLeave={() => setMouse(null)}>
        {names.map((n, i) => <motion.button key={n} type="button" className={kit.choice} aria-expanded={open === n} onClick={() => setOpen(open === n ? '' : n)} animate={push(i)} transition={transitions.gesture} style={{ justifyContent: 'center', color: `var(--series-${(i % 4) + 1})` }}>{n}</motion.button>)}
      </div>
      <Collapse open={!!open}><p className={kit.tile} role="status">{open} shipped a redesign with shared tokens and motion presets.</p></Collapse>
    </Panel>
  )
}
