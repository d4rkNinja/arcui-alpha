'use client'
import { motion, type PanInfo } from 'motion/react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useState, type KeyboardEvent } from 'react'
import { gesture, transitions } from '../../../design-system/motion/presets'
import { clamp } from '../../../utilities/cx'
import { kit, Row, Swap } from '../../kit/kit'
import { Button } from '../../actions/button/button'

const sample = [{ title: 'Harbour', color: 'var(--series-1)' }, { title: 'Orchard', color: 'var(--series-4)' }, { title: 'Dune', color: 'var(--series-3)' }, { title: 'Iris', color: 'var(--series-2)' }, { title: 'Slate', color: 'var(--text-muted)' }]

/** A depth rail: drag, flick or use arrows. Neighbours recede instead of disappearing. */
export function DepthGallery({ slides = sample }: { slides?: { title: string; color: string; image?: string }[] }) {
  const [active, setActive] = useState(Math.floor(slides.length / 2))
  const go = (n: number) => setActive(clamp(n, 0, slides.length - 1))
  const onKey = (e: KeyboardEvent) => { if (e.key === 'ArrowRight') go(active + 1); if (e.key === 'ArrowLeft') go(active - 1) }
  const onDragEnd = (_: unknown, info: PanInfo) => go(active - Math.round((info.offset.x + info.velocity.x * 0.2) / 90))
  return (
    <div role="group" aria-roledescription="carousel" aria-label="Gallery" tabIndex={0} onKeyDown={onKey} className={kit.stack}>
      <motion.div className={kit.stage} drag="x" dragConstraints={{ left: 0, right: 0 }} {...gesture} onDragEnd={onDragEnd} style={{ perspective: '60rem', cursor: 'grab' }}>
        {slides.map((s, i) => {
          const d = i - active
          return (
            <motion.figure key={s.title} aria-hidden={d !== 0} animate={{ x: `${d * 55}%`, scale: 1 - Math.abs(d) * 0.16, rotateY: d * -24, opacity: Math.abs(d) > 2 ? 0 : 1 - Math.abs(d) * 0.25 }} transition={transitions.layout} style={{ position: 'absolute', inset: 'var(--space-6) 25%', margin: 0, zIndex: slides.length - Math.abs(d), borderRadius: 'var(--radius-surface)', background: s.image ? `center / cover url(${s.image})` : s.color, boxShadow: 'var(--shadow-floating)' }} />
          )
        })}
      </motion.div>
      <Row between>
        <Button iconOnly variant="secondary" aria-label="Previous slide" disabled={active === 0} onClick={() => go(active - 1)}><ChevronLeft size={16} /></Button>
        <span role="status"><Swap id={active}>{slides[active].title}, {active + 1} of {slides.length}</Swap></span>
        <Button iconOnly variant="secondary" aria-label="Next slide" disabled={active === slides.length - 1} onClick={() => go(active + 1)}><ChevronRight size={16} /></Button>
      </Row>
    </div>
  )
}
