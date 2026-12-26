'use client'
import { AnimatePresence, motion } from 'motion/react'
import { Camera, FilePlus, Plus, Upload } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { item, list } from '../../../design-system/motion/presets'
import { kit } from '../../kit/kit'
import { Button } from '../button/button'

const sample: [string, ReactNode][] = [['Upload file', <Upload size={16} />], ['Take photo', <Camera size={16} />], ['New page', <FilePlus size={16} />]]

/** A floating action button whose labelled actions rise above it in sequence. */
export function SpeedDial({ actions = sample, onSelect }: { actions?: [string, ReactNode][]; onSelect?: (a: string) => void }) {
  const [open, setOpen] = useState(false)
  const [last, setLast] = useState('')
  return (
    <div className={kit.stack} onKeyDown={(e) => e.key === 'Escape' && setOpen(false)} style={{ alignItems: 'flex-end', justifyContent: 'flex-end', minHeight: '14rem' }}>
      <span role="status" className={kit.muted}>{last && `${last} chosen`}</span>
      <AnimatePresence>
        {open && (
          <motion.ul className={kit.list} variants={list} initial="hidden" animate="shown" exit="hidden" style={{ alignItems: 'flex-end' }}>
            {[...actions].map(([name, icon]) => (
              <motion.li key={name} variants={item}>
                <Button variant="secondary" onClick={() => { setLast(name); setOpen(false); onSelect?.(name) }}>{icon} {name}</Button>
              </motion.li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
      <Button iconOnly size="lg" aria-label={open ? 'Close quick actions' : 'Quick actions'} aria-expanded={open} onClick={() => setOpen(!open)}>
        <motion.span animate={{ rotate: open ? 135 : 0 }} style={{ display: 'inline-flex' }}><Plus size={20} /></motion.span>
      </Button>
    </div>
  )
}
