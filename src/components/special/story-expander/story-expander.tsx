'use client'
import { AnimatePresence, motion } from 'motion/react'
import * as Dialog from '@radix-ui/react-dialog'
import { useId, useState } from 'react'
import { scrim, transitions } from '../../../design-system/motion/presets'
import { kit, Grid } from '../../kit/kit'
import { Button } from '../../actions/button/button'

export type Story = { id: string; title: string; summary: string; body: string; color: string }
const sample: Story[] = [
  { id: 'tokens', title: 'One source of tokens', summary: 'How a single file themes everything.', body: 'Every colour, radius and duration comes from one module. Change it and the whole system follows, including charts and templates.', color: 'var(--series-1)' },
  { id: 'motion', title: 'Motion with a reason', summary: 'What earns an animation.', body: 'Animation explains cause and effect. If a movement does not confirm, orient or connect states, it does not ship.', color: 'var(--series-4)' },
]

/** Cards that expand into the article they preview, then return to their slot. */
export function StoryExpander({ stories = sample }: { stories?: Story[] }) {
  const uid = useId()
  const [open, setOpen] = useState<Story | null>(null)
  return (
    <Dialog.Root open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
      <Grid min="12rem">
        {stories.map((s) => (
          <motion.button key={s.id} layoutId={`${uid}-${s.id}`} transition={transitions.layout} type="button" className={kit.panel} onClick={() => setOpen(s)} style={{ textAlign: 'start', cursor: 'pointer' }} whileHover={{ y: -3 }}>
            <span aria-hidden="true" style={{ height: 'var(--space-16)', borderRadius: 'var(--radius-control)', background: s.color }} />
            <span className={kit.heading}>{s.title}</span>
            <span className={kit.muted}>{s.summary}</span>
          </motion.button>
        ))}
      </Grid>
      <AnimatePresence>
        {open && (
          <Dialog.Portal forceMount>
            <Dialog.Overlay asChild forceMount><motion.div {...scrim} style={{ position: 'fixed', inset: 0, background: 'var(--scrim)', zIndex: 'var(--z-overlay)' }} /></Dialog.Overlay>
            <Dialog.Content forceMount asChild>
              <div style={{ position: 'fixed', inset: 0, display: 'grid', placeItems: 'center', padding: 'var(--space-4)', zIndex: 'var(--z-modal)', pointerEvents: 'none' }}>
                <motion.article layoutId={`${uid}-${open.id}`} transition={transitions.layout} className={kit.panel} style={{ maxWidth: 'var(--width-dialog)', pointerEvents: 'auto', boxShadow: 'var(--shadow-floating)' }}>
                  <span aria-hidden="true" style={{ height: 'var(--space-24)', borderRadius: 'var(--radius-control)', background: open.color }} />
                  <Dialog.Title className={kit.title}>{open.title}</Dialog.Title>
                  <Dialog.Description className={kit.secondary}>{open.body}</Dialog.Description>
                  <Dialog.Close asChild><Button variant="secondary">Close</Button></Dialog.Close>
                </motion.article>
              </div>
            </Dialog.Content>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  )
}
