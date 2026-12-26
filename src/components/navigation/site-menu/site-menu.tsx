'use client'
import { AnimatePresence, motion } from 'motion/react'
import { ChevronDown } from 'lucide-react'
import { useRef, useState, type KeyboardEvent } from 'react'
import { enter, transitions } from '../../../design-system/motion/presets'
import { cx } from '../../../utilities/cx'
import { kit } from '../../kit/kit'

export type MenuSection = { label: string; links: { label: string; description: string; href: string }[] }
const sample: MenuSection[] = [
  { label: 'Product', links: [{ label: 'Editor', description: 'Write and review together', href: '#editor' }, { label: 'Automations', description: 'Run routine work on a schedule', href: '#automations' }] },
  { label: 'Resources', links: [{ label: 'Guides', description: 'Short, practical walkthroughs', href: '#guides' }, { label: 'Changelog', description: 'What shipped this month', href: '#changelog' }, { label: 'Status', description: 'Current service health', href: '#status' }] },
]

/** Header navigation with one disclosure panel that resizes between sections. Escape closes it. */
export function SiteMenu({ sections = sample }: { sections?: MenuSection[] }) {
  const [open, setOpen] = useState<number | null>(null)
  const triggers = useRef<(HTMLButtonElement | null)[]>([])
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && open !== null) {
      triggers.current[open]?.focus()
      setOpen(null)
    }
  }
  return (
    <nav aria-label="Main" onKeyDown={onKey} onMouseLeave={() => setOpen(null)} onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setOpen(null)} style={{ width: '100%', minHeight: 'var(--height-chart)' }}>
      <ul className={kit.row} style={{ listStyle: 'none', margin: 0, padding: 0 }}>
        {sections.map((section, i) => (
          <li key={section.label}>
            <button ref={(n) => { triggers.current[i] = n }} type="button" className={cx(kit.choice)} aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)} onMouseEnter={() => setOpen(i)}>
              {section.label}
              <motion.span animate={{ rotate: open === i ? 180 : 0 }} style={{ display: 'inline-flex' }}>
                <ChevronDown size={14} aria-hidden="true" />
              </motion.span>
            </button>
          </li>
        ))}
      </ul>
      <AnimatePresence>
        {open !== null && (
          <motion.div layout className={kit.panel} style={{ marginTop: 'var(--space-2)', maxWidth: 'var(--width-panel)', boxShadow: 'var(--shadow-floating)' }} {...enter} transition={transitions.layout}>
            <motion.ul key={open} className={kit.list} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} transition={transitions.enter}>
              {sections[open].links.map((link) => (
                <li key={link.label}>
                  <a className={kit.choice} href={link.href} onClick={() => setOpen(null)} style={{ textDecoration: 'none' }}>
                    <span className={kit.grow}>
                      {link.label}
                      <span className={cx(kit.muted, kit.small)} style={{ display: 'block' }}>{link.description}</span>
                    </span>
                  </a>
                </li>
              ))}
            </motion.ul>
          </motion.div>
        )}
      </AnimatePresence>
    </nav>
  )
}
