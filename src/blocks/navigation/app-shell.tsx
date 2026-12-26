'use client'
import { AnimatePresence, motion } from 'motion/react'
import { Menu, Moon, PanelLeft, Sun } from 'lucide-react'
import { useId, useState, type ReactNode } from 'react'
import { page, sheet, scrim, transitions } from '../../design-system/motion/presets'
import { useOptionalTheme } from '../../design-system/themes/theme-provider'
import { kit } from '../../components/kit/kit'
import { Button } from '../../components/actions/button/button'
import shell from './app-shell.module.css'

export type NavItem = { id: string; label: string; icon?: ReactNode; group?: string; content: ReactNode }
export type AppShellProps = { brand?: string; items?: NavItem[]; actions?: ReactNode; initial?: string }
const sample: NavItem[] = [{ id: 'overview', label: 'Overview', content: <p>Overview content</p> }, { id: 'projects', label: 'Projects', content: <p>Projects content</p> }, { id: 'settings', label: 'Settings', content: <p>Settings content</p> }]

/** Responsive application frame: collapsible sidebar on wide screens, a sheet on phones, animated page changes. */
export function AppShell({ brand = 'Acme', items = sample, actions, initial }: AppShellProps) {
  const uid = useId()
  const [active, setActive] = useState(initial ?? items[0].id)
  const [open, setOpen] = useState(false)
  const [rail, setRail] = useState(false)
  const theme = useOptionalTheme()
  const [localDark, setLocalDark] = useState(false)
  const dark = theme ? theme.resolved === 'dark' : localDark
  const toggleTheme = () => (theme ? theme.set({ appearance: dark ? 'light' : 'dark' }) : setLocalDark(!dark))
  const current = items.find((i) => i.id === active) ?? items[0]
  const nav = (mobile: boolean) => (
    <nav aria-label={mobile ? 'Menu' : 'Primary'} className={shell.nav}>
      {items.map((item, i) => (
        <div key={item.id}>
          {item.group && item.group !== items[i - 1]?.group && !(rail && !mobile) && <p className={`${kit.muted} ${kit.small} ${shell.group}`}>{item.group}</p>}
          <button type="button" className={shell.link} aria-current={item.id === active ? 'page' : undefined} title={item.label} onClick={() => { setActive(item.id); setOpen(false) }}>
            {item.id === active && <motion.span layoutId={`${uid}-${mobile ? 'm' : 'd'}`} className={shell.pill} transition={transitions.layout} />}
            <span aria-hidden="true" className={shell.icon}>{item.icon ?? item.label[0]}</span>
            <span className={rail && !mobile ? kit.srOnly : shell.text}>{item.label}</span>
          </button>
        </div>
      ))}
    </nav>
  )
  return (
    <div className={shell.shell} data-theme={!theme && localDark ? 'dark' : undefined} data-rail={rail || undefined}>
      <aside className={shell.side}>
        <strong className={shell.brand}>{rail ? brand[0] : brand}</strong>
        {nav(false)}
      </aside>
      <div className={shell.main}>
        <header className={shell.header}>
          <span className={shell.mobile}><Button iconOnly variant="ghost" aria-label="Open menu" aria-expanded={open} onClick={() => setOpen(true)}><Menu size={18} /></Button></span>
          <span className={shell.wide}><Button iconOnly variant="ghost" aria-label="Collapse sidebar" aria-pressed={rail} onClick={() => setRail(!rail)}><PanelLeft size={18} /></Button></span>
          <h2 className={`${kit.heading} ${kit.grow} ${kit.truncate}`}>{current.label}</h2>
          {actions}
          <Button iconOnly variant="ghost" aria-label={dark ? 'Use light theme' : 'Use dark theme'} onClick={toggleTheme}>{dark ? <Sun size={16} /> : <Moon size={16} />}</Button>
        </header>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={current.id} className={shell.content} data-page-content {...page()}>{current.content}</motion.div>
        </AnimatePresence>
      </div>
      <AnimatePresence>
        {open && (
          <div className={shell.mobileLayer} onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}>
            <motion.button type="button" aria-label="Close menu" className={shell.scrim} onClick={() => setOpen(false)} {...scrim} />
            <motion.div className={shell.drawer} {...sheet('left')} role="dialog" aria-modal="true" aria-label={`${brand} menu`}>
              <Button size="sm" variant="ghost" autoFocus onClick={() => setOpen(false)}>Close</Button>
              {nav(true)}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  )
}
