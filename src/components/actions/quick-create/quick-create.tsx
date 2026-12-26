'use client'
import { motion } from 'motion/react'
import { CheckSquare, FileText, Plus, UserPlus } from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { useTimeout } from '../../../hooks/use-timers'
import { kit, Mark, Row, Step } from '../../kit/kit'
import { Button } from '../button/button'

const types: [string, ReactNode][] = [['Task', <CheckSquare size={16} />], ['Note', <FileText size={16} />], ['Invite', <UserPlus size={16} />]]

/** A compact button that expands into a menu, then an inline form, then confirms. */
export function QuickCreate({ onCreate }: { onCreate?: (type: string, title: string) => void }) {
  const [view, setView] = useState<'closed' | 'menu' | 'form' | 'done'>('closed')
  const [type, setType] = useState('Task')
  const [title, setTitle] = useState('')
  const later = useTimeout()
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!title.trim()) return
    onCreate?.(type, title.trim())
    setView('done')
    later(() => { setView('closed'); setTitle('') }, 1600)
  }
  return (
    <motion.div layout className={kit.panel} transition={transitions.layout} onKeyDown={(e) => e.key === 'Escape' && setView('closed')} style={{ width: view === 'closed' ? 'fit-content' : '100%', maxWidth: 'var(--width-panel)', padding: 'var(--space-2)' }}>
      <Step id={view}>
        {view === 'closed' && <Button onClick={() => setView('menu')} aria-expanded={false}><Plus size={16} aria-hidden="true" /> Create</Button>}
        {view === 'menu' && types.map(([name, icon]) => (
          <button key={name} type="button" className={kit.choice} onClick={() => { setType(name); setView('form') }}><span aria-hidden="true">{icon}</span>New {name.toLowerCase()}</button>
        ))}
        {view === 'form' && (
          <form onSubmit={submit} className={kit.stack}>
            <input className={kit.input} autoFocus aria-label={`${type} title`} placeholder={`${type} title`} value={title} onChange={(e) => setTitle(e.target.value)} />
            <Row><Button size="sm" variant="ghost" onClick={() => setView('menu')}>Back</Button><Button size="sm" type="submit" disabled={!title.trim()}>Create</Button></Row>
          </form>
        )}
        {view === 'done' && <Row><Mark /><span role="status">{type} created</span></Row>}
      </Step>
    </motion.div>
  )
}
