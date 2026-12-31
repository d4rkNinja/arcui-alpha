import { Archive, Check, Copy, Link2, MoreHorizontal, Share2, Upload } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { iconSize } from '../../../design-system/tokens/tokens'
import { DropdownMenu } from './dropdown-menu'
import s from './dropdown-menu-demo.module.css'

const views = ['Board', 'List', 'Timeline']

export function DropdownMenuDemo() {
  const [done, setDone] = useState('')
  const [view, setView] = useState('Board')
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  // The trigger reports the outcome itself, then morphs back to its name.
  const pick = (result: string) => () => {
    setDone(result)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setDone(''), 1800)
  }
  return (
    <div className={s.scene}>
      <DropdownMenu
        label={done || 'Project actions'}
        icon={done ? <Check size={iconSize.sm} /> : <MoreHorizontal size={iconSize.sm} />}
        title="Billing redesign"
        items={[
          { label: 'Copy link', icon: <Link2 size={iconSize.sm} />, shortcut: 'C', onSelect: pick('Link copied') },
          { label: 'Duplicate', icon: <Copy size={iconSize.sm} />, shortcut: 'D', onSelect: pick('Project duplicated') },
          {
            label: 'Open as', icon: <Share2 size={iconSize.sm} />,
            submenu: views.map((name) => ({ label: name, checked: view === name, onSelect: () => { setView(name); pick(`Showing ${name.toLowerCase()}`)() } })),
          },
          {
            label: 'Export', icon: <Upload size={iconSize.sm} />,
            submenu: [
              { label: 'CSV', description: 'Tasks and comments', onSelect: pick('CSV export started') },
              { label: 'PDF', description: 'One page per task', onSelect: pick('PDF export started') },
              { label: 'JSON', description: 'For your own scripts', onSelect: pick('JSON export started') },
            ],
          },
          { label: 'Archive', icon: <Archive size={iconSize.sm} />, destructive: true, separatorBefore: true, onSelect: pick('Project archived') },
        ]}
      />
      <p className={s.note}>Sample project. Actions are simulated.</p>
      <span className={s.srOnly} role="status">{done}</span>
    </div>
  )
}
