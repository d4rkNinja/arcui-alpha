'use client'
import { motion } from 'motion/react'
import * as Dialog from '@radix-ui/react-dialog'
import { useEffect, useState, type KeyboardEvent } from 'react'
import { pop, scrim, transitions } from '../../../design-system/motion/presets'
import { useStream } from '../../../hooks/use-timers'
import { kit, Step } from '../../kit/kit'
import { Button } from '../../actions/button/button'

const sample = ['Open dashboard', 'Invite a teammate', 'Create an issue', 'Toggle dark mode', 'View billing']

/** Command palette with a Tab-to-ask mode that streams a sample answer. */
export function AskPalette({ commands = sample, answer = (q: string) => `Sample answer for “${q}”: two items match. Start with the dashboard, then review billing.`, onRun }: { commands?: string[]; answer?: (q: string) => string; onRun?: (command: string) => void }) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [asking, setAsking] = useState(false)
  const [index, setIndex] = useState(0)
  const [ran, setRan] = useState('')
  const matches = commands.filter((c) => c.toLowerCase().includes(query.toLowerCase()))
  const stream = useStream(asking ? answer(query) : '', asking)
  useEffect(() => {
    const key = (e: globalThis.KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key === 'k') { e.preventDefault(); setOpen((o) => !o) } }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])
  const run = (c: string) => { setRan(c); setOpen(false); onRun?.(c) }
  const key = (e: KeyboardEvent) => {
    if (e.key === 'Tab' && !e.shiftKey && query.trim() && !asking) { e.preventDefault(); setAsking(true) }
    if (e.key === 'ArrowDown') { e.preventDefault(); setIndex((i) => Math.min(matches.length - 1, i + 1)) }
    if (e.key === 'ArrowUp') { e.preventDefault(); setIndex((i) => Math.max(0, i - 1)) }
    if (e.key === 'Enter' && matches[index]) run(matches[index])
  }
  return (
    <Dialog.Root open={open} onOpenChange={(o) => { setOpen(o); if (o) { setQuery(''); setAsking(false); setIndex(0) } }}>
      <div className={kit.row}><Dialog.Trigger asChild><Button variant="secondary">Search or ask</Button></Dialog.Trigger><span role="status" className={kit.muted}>{ran && `Ran: ${ran}`}</span></div>
      <Dialog.Portal>
        <Dialog.Overlay asChild><motion.div {...scrim} style={{ position: 'fixed', inset: 0, background: 'var(--scrim)', zIndex: 'var(--z-overlay)' }} /></Dialog.Overlay>
        <Dialog.Content aria-describedby={undefined} style={{ position: 'fixed', top: '15%', left: 0, right: 0, marginInline: 'auto', width: 'min(100% - var(--space-8), var(--width-dialog))', zIndex: 'var(--z-modal)' }}>
          <motion.div {...pop} transition={transitions.press} className={kit.panel} style={{ boxShadow: 'var(--shadow-floating)' }}>
            <Dialog.Title className={kit.srOnly}>Command palette</Dialog.Title>
            <input className={kit.input} role="combobox" aria-expanded aria-controls="ask-results" aria-activedescendant={matches[index] ? `ask-${index}` : undefined} aria-label="Search commands" placeholder="Search, or type a question and press Tab" value={query} onChange={(e) => { setQuery(e.target.value); setAsking(false); setIndex(0) }} onKeyDown={key} />
            <Step id={asking ? 'ask' : 'search'}>
              {asking ? <p aria-live="polite">{stream.text}</p> : (
                <ul id="ask-results" role="listbox" aria-label="Commands" className={kit.list}>
                  {matches.map((c, i) => <li key={c} id={`ask-${i}`} role="option" aria-selected={i === index} className={kit.choice} onPointerEnter={() => setIndex(i)} onClick={() => run(c)}>{c}</li>)}
                  {!matches.length && <li className={kit.muted}>No command. Press Tab to ask.</li>}
                </ul>
              )}
            </Step>
          </motion.div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
