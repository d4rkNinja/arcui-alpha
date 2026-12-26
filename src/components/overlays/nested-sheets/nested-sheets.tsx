'use client'
import { AnimatePresence, motion, type PanInfo } from 'motion/react'
import * as Dialog from '@radix-ui/react-dialog'
import { useState } from 'react'
import { scrim, transitions } from '../../../design-system/motion/presets'
import { kit, Row } from '../../kit/kit'
import { Button } from '../../actions/button/button'

const sample = [{ title: 'Project', body: 'Name, owner and due date.' }, { title: 'Members', body: 'Four people can edit.' }, { title: 'Permissions', body: 'Guests can comment only.' }]

/** Sheets that stack with depth. Drag the top one down or press Escape to go back one level. */
export function NestedSheets({ levels = sample }: { levels?: { title: string; body: string }[] }) {
  const [depth, setDepth] = useState(0)
  const back = () => setDepth((d) => Math.max(0, d - 1))
  return (
    <Dialog.Root open={depth > 0} onOpenChange={(o) => !o && setDepth(0)}>
      <Dialog.Trigger asChild><Button variant="secondary" onClick={() => setDepth(1)}>Open settings sheet</Button></Dialog.Trigger>
      <AnimatePresence>
        {depth > 0 && (
          <Dialog.Portal forceMount>
            <Dialog.Overlay asChild forceMount><motion.div {...scrim} style={{ position: 'fixed', inset: 0, background: 'var(--scrim)', zIndex: 'var(--z-overlay)' }} /></Dialog.Overlay>
            <Dialog.Content forceMount aria-describedby={undefined} onEscapeKeyDown={(e) => { if (depth > 1) { e.preventDefault(); back() } }} style={{ position: 'fixed', insetInline: 0, bottom: 0, display: 'grid', justifyItems: 'center', zIndex: 'var(--z-modal)' }}>
              <AnimatePresence>
                {levels.slice(0, depth).map((level, i) => {
                  const behind = depth - 1 - i
                  return (
                    <motion.div key={level.title} className={kit.panel} drag={behind ? false : 'y'} dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0, bottom: 0.8 }} onDragEnd={(_: unknown, info: PanInfo) => { if (info.offset.y > 80 || info.velocity.y > 500) back() }} initial={{ y: '100%' }} animate={{ y: behind * -14, scale: 1 - behind * 0.05 }} exit={{ y: '100%' }} transition={transitions.spring} aria-hidden={behind ? true : undefined} inert={behind > 0} style={{ gridArea: '1 / 1', alignSelf: 'end', maxWidth: 'var(--width-dialog)', minHeight: '14rem', borderRadius: 'var(--radius-surface) var(--radius-surface) 0 0', boxShadow: 'var(--shadow-floating)' }}>
                      {behind === 0 ? <Dialog.Title className={kit.heading}>{level.title}</Dialog.Title> : <span className={kit.heading}>{level.title}</span>}
                      <p className={kit.secondary}>{level.body}</p>
                      <Row>
                        <Button size="sm" variant="ghost" onClick={back}>{i ? 'Back' : 'Close'}</Button>
                        {i < levels.length - 1 && <Button size="sm" onClick={() => setDepth(i + 2)}>Open {levels[i + 1].title.toLowerCase()}</Button>}
                      </Row>
                    </motion.div>
                  )
                })}
              </AnimatePresence>
            </Dialog.Content>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  )
}
