'use client'
import { AnimatePresence, motion } from 'motion/react'
import { Copy, Pencil, Plus, Share2, Star, Trash2 } from 'lucide-react'
import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { stagger } from '../../../design-system/tokens/tokens'
import { kit, Stack } from '../../kit/kit'
import { Button } from '../../actions/button/button'

const sample: [string, ReactNode][] = [['Edit', <Pencil size={16} />], ['Copy', <Copy size={16} />], ['Share', <Share2 size={16} />], ['Star', <Star size={16} />], ['Delete', <Trash2 size={16} />]]

/** Actions that fan out on a circle around the trigger. */
export function RadialMenu({ actions = sample, radius = 80, onSelect }: { actions?: [string, ReactNode][]; radius?: number; onSelect?: (a: string) => void }) {
  const [open, setOpen] = useState(false)
  const [last, setLast] = useState('')
  const menu = useRef<HTMLDivElement>(null)
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') { setOpen(false); menu.current?.querySelector<HTMLButtonElement>('[aria-expanded]')?.focus() }
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]
    if (!step || !open) return
    e.preventDefault()
    const items = [...(menu.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? [])]
    items[(items.indexOf(document.activeElement as HTMLButtonElement) + step + items.length) % items.length]?.focus()
  }
  return (
    <Stack className={kit.center}>
      <div ref={menu} onKeyDown={onKey} style={{ position: 'relative', display: 'grid', placeItems: 'center', width: radius * 2 + 56, height: radius * 2 + 56 }}>
        <AnimatePresence>
          {open && (
            <div role="menu" aria-label="Actions" style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}>
              {actions.map(([name, icon], i) => {
                const a = (i / actions.length) * Math.PI * 2 - Math.PI / 2
                return (
                  <motion.button key={name} type="button" role="menuitem" aria-label={name} className={kit.choice} initial={{ x: 0, y: 0, opacity: 0, scale: 0.6 }} animate={{ x: Math.cos(a) * radius, y: Math.sin(a) * radius, opacity: 1, scale: 1 }} exit={{ x: 0, y: 0, opacity: 0, scale: 0.6 }} transition={{ ...transitions.gesture, delay: i * stagger.char }} onClick={() => { setLast(name); setOpen(false); onSelect?.(name) }} style={{ gridArea: '1 / 1', width: 'var(--touch-target)', height: 'var(--touch-target)', borderRadius: '50%', justifyContent: 'center', padding: 0, boxShadow: 'var(--shadow-raised)' }}>
                    {icon}
                  </motion.button>
                )
              })}
            </div>
          )}
        </AnimatePresence>
        <Button iconOnly aria-label={open ? 'Close actions' : 'Open actions'} aria-expanded={open} onClick={() => setOpen(!open)}>
          <motion.span animate={{ rotate: open ? 45 : 0 }} style={{ display: 'inline-flex' }}><Plus size={18} /></motion.span>
        </Button>
      </div>
      <span role="status" className={kit.muted}>{last ? `${last} selected` : 'Open the menu to choose'}</span>
    </Stack>
  )
}
