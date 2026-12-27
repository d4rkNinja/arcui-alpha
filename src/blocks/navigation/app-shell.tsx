'use client'
import { iconSize } from '../../design-system/tokens/tokens'
import { AnimatePresence, motion } from 'motion/react'
import { Menu, Moon, PanelLeft, Sun } from 'lucide-react'
import { useState, type KeyboardEvent, type ReactNode } from 'react'
import { enter, swap } from '../../design-system/motion/presets'
import { GlideHighlight } from '../../design-system/motion/indicator'
import { useOptionalTheme } from '../../design-system/themes/theme-provider'
import { Button } from '../../components/actions/button/button'
import { Drawer, DrawerContent } from '../../components/overlays/drawer/drawer'
import { AppShellMark } from './app-shell-mark'
import shell from './app-shell.module.css'

export type NavItem = {
  id: string
  label: string
  icon?: ReactNode
  group?: string
  content: ReactNode
  /** One line under the page title, saying what the page is for. */
  description?: string
  /** Page level actions, shown beside the page title. */
  actions?: ReactNode
  /** A short count shown at the end of the nav row, such as open items. */
  badge?: string | number
}
export type AppShellProps = {
  brand?: string
  items?: NavItem[]
  /** Controls at the end of the top bar. */
  actions?: ReactNode
  initial?: string
  /** Pinned to the bottom of the sidebar, such as the signed in account. */
  footer?: ReactNode
  /** Starts with the sidebar collapsed to its icons. */
  defaultRail?: boolean
}
const sample: NavItem[] = [{ id: 'overview', label: 'Overview', content: <p>Overview content</p> }, { id: 'projects', label: 'Projects', content: <p>Projects content</p> }, { id: 'settings', label: 'Settings', content: <p>Settings content</p> }]

const moves: Record<string, (at: number, count: number) => number> = {
  ArrowDown: (at, count) => (at + 1) % count,
  ArrowUp: (at, count) => (at - 1 + count) % count,
  Home: () => 0,
  End: (_, count) => count - 1,
}

/** Arrow keys walk the nav rows; Tab still works as usual. */
function walk(event: KeyboardEvent<HTMLElement>) {
  const move = moves[event.key]
  if (!move) return
  const rows = [...event.currentTarget.querySelectorAll<HTMLElement>('[data-nav-item]')]
  const at = rows.indexOf(document.activeElement as HTMLElement)
  if (at === -1) return
  event.preventDefault()
  rows[move(at, rows.length)]?.focus()
}

/** Responsive application frame: collapsible sidebar on wide screens, a drawer on phones, a page header and animated page changes. */
export function AppShell({ brand = 'Acme', items = sample, actions, initial, footer, defaultRail = false }: AppShellProps) {
  const [active, setActive] = useState(initial ?? items[0].id)
  const [open, setOpen] = useState(false)
  const [rail, setRail] = useState(defaultRail)
  const [byKeyboard, setByKeyboard] = useState(false)
  const theme = useOptionalTheme()
  const [localDark, setLocalDark] = useState(false)
  const dark = theme ? theme.resolved === 'dark' : localDark
  const toggleTheme = () => (theme ? theme.set({ appearance: dark ? 'light' : 'dark' }) : setLocalDark(!dark))
  const current = items.find((i) => i.id === active) ?? items[0]

  const nav = (mobile: boolean) => {
    const slim = rail && !mobile
    return (
      <nav aria-label={mobile ? 'Menu' : 'Primary'} className={shell.nav} onKeyDown={walk}>
        <GlideHighlight hover="[data-nav-item]" className={shell.glide} />
        <AppShellMark instant={byKeyboard} className={shell.mark} />
        {items.map((item, i) => (
          <div key={item.id} className={shell.entry}>
            {item.group && item.group !== items[i - 1]?.group && !slim && <p className={shell.group}>{item.group}</p>}
            {/* reuse-ok: the whole nav row is one hit area with icon, label and badge; Button centres one label */}
            <button
              type="button"
              data-nav-item=""
              className={shell.link}
              aria-current={item.id === active ? 'page' : undefined}
              title={slim ? item.label : undefined}
              onFocus={(e) => e.currentTarget.matches(':focus-visible') && e.currentTarget.setAttribute('data-highlighted', '')}
              onBlur={(e) => e.currentTarget.removeAttribute('data-highlighted')}
              onClick={(e) => { setByKeyboard(e.detail === 0); setActive(item.id); setOpen(false) }}
            >
              <span aria-hidden="true" className={shell.icon}>{item.icon ?? item.label[0]}</span>
              <span className={slim ? shell.srOnly : shell.text}>{item.label}</span>
              {item.badge !== undefined && !slim && <span className={shell.badge}>{item.badge}</span>}
            </button>
          </div>
        ))}
      </nav>
    )
  }

  const mark = <span aria-hidden="true" className={shell.monogram}>{brand[0]}</span>

  return (
    <div className={shell.shell} data-theme={!theme && localDark ? 'dark' : undefined} data-rail={rail || undefined}>
      <aside className={shell.side}>
        <div className={shell.sideInner}>
          <p className={shell.brand}>{mark}<span className={rail ? shell.srOnly : shell.brandName}>{brand}</span></p>
          {nav(false)}
          {footer && !rail && <div className={shell.footer}>{footer}</div>}
        </div>
      </aside>
      <div className={shell.main}>
        <header className={shell.header}>
          <span className={shell.mobile}><Button iconOnly variant="ghost" size="sm" aria-label="Open menu" aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen(true)}><Menu size={iconSize.lg} /></Button></span>
          <span className={shell.wide}><Button iconOnly variant="ghost" size="sm" aria-label="Collapse sidebar" aria-pressed={rail} onClick={() => setRail(!rail)}><PanelLeft size={iconSize.md} /></Button></span>
          <p className={shell.crumb} aria-hidden="true">
            <span className={shell.crumbBrand}>{brand}<span className={shell.slash}>/</span></span>
            <span className={shell.crumbPage}>
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span key={current.id} {...swap(1)}>{current.label}</motion.span>
              </AnimatePresence>
            </span>
          </p>
          <div className={shell.actions}>
            {actions}
            <Button iconOnly variant="ghost" size="sm" aria-label={dark ? 'Use light theme' : 'Use dark theme'} onClick={toggleTheme}>
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span key={dark ? 'sun' : 'moon'} className={shell.themeIcon} {...swap(dark ? -1 : 1)}>{dark ? <Sun size={iconSize.md} /> : <Moon size={iconSize.md} />}</motion.span>
              </AnimatePresence>
            </Button>
          </div>
        </header>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={current.id} className={shell.content} data-page-content {...enter}>
            <div className={shell.pageHeader}>
              <div className={shell.pageTitle}>
                <h2 className={shell.title}>{current.label}</h2>
                {current.description && <p className={shell.description}>{current.description}</p>}
              </div>
              {current.actions && <div className={shell.pageActions}>{current.actions}</div>}
            </div>
            {current.content}
          </motion.div>
        </AnimatePresence>
      </div>
      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent side="left" size="sm" title={`${brand} menu`} className={shell.drawer} aria-describedby={undefined}>
          {nav(true)}
          {footer && <div className={shell.footer}>{footer}</div>}
        </DrawerContent>
      </Drawer>
    </div>
  )
}
