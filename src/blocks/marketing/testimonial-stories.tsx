'use client'
import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'
import { fade } from '../../design-system/motion/presets'
import { kit, Initials, Panel, Row } from '../../components/kit/kit'

const stories = [{ name: 'Ana Ruiz', role: 'Sample studio', quote: 'Our handoff went from days to an afternoon.', color: 'var(--series-1)' }, { name: 'Marc Bell', role: 'Demo labs', quote: 'Every screen finally looks like one product.', color: 'var(--series-4)' }, { name: 'Ines Okafor', role: 'Example co', quote: 'Reduced motion support came for free.', color: 'var(--series-2)' }]

/** Editorial stories with a portrait rail and a focused reading area. Placeholder people. */
export function TestimonialStories({ items = stories }: { items?: typeof stories }) {
  const [at, setAt] = useState(0)
  const s = items[at]
  return (
    <Panel title="Customer stories">
      <div className={kit.split} style={{ ['--split-b' as string]: '2fr' }}>
        <div aria-hidden="true" style={{ position: 'relative', minHeight: '10rem', borderRadius: 'var(--radius-control)', overflow: 'hidden' }}>
          <AnimatePresence initial={false}>
            <motion.div key={at} {...fade} style={{ position: 'absolute', inset: 0, background: `color-mix(in oklab, ${s.color} 30%, var(--surface))`, display: 'grid', placeItems: 'center' }}>
              <span className={kit.display}>{s.name.split(' ').map((w) => w[0]).join('')}</span>
            </motion.div>
          </AnimatePresence>
        </div>
        <AnimatePresence mode="wait" initial={false}>
          <motion.blockquote key={at} {...fade} style={{ margin: 0 }} aria-live="polite">
            <p className={kit.title}>“{s.quote}”</p>
            <footer className={kit.muted}>{s.name}, {s.role}</footer>
          </motion.blockquote>
        </AnimatePresence>
      </div>
      <Row wrap role="group" aria-label="Choose a story">
        {items.map((x, i) => (
          <button key={x.name} type="button" className={kit.choice} style={{ width: 'auto' }} aria-pressed={at === i} onClick={() => setAt(i)}>
            <Initials name={x.name} />
            {x.name}
          </button>
        ))}
      </Row>
    </Panel>
  )
}
