'use client'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import * as Dialog from '@radix-ui/react-dialog'
import * as Dropdown from '@radix-ui/react-dropdown-menu'
import { Check, ChevronDown, ChevronsUpDown, Menu, PanelLeft } from 'lucide-react'
import { useReducedMotion } from '../hooks/use-reduced-motion'
import { transitions } from '../design-system/motion/presets'
import styles from './team-directory-shell.module.css'

/** One row in the sidebar. */
export interface FrameItem {
  /** Stable key. */
  id: string
  /** Visible label. */
  label: string
  /** Leading icon or avatar. */
  icon?: ReactNode
  /** Small text or element at the end of the row, such as a count. */
  trailing?: ReactNode
  /** Marks the open row. */
  active?: boolean
  /** Called when the row is chosen. */
  onSelect: () => void
  /** Indents the row under the one above it. */
  nested?: boolean
}

/** A titled group of sidebar rows. */
export interface FrameSection {
  /** Stable key. */
  id: string
  /** Group title. Without one the rows sit loose at the top. */
  label?: string
  /** Icon before the title. */
  icon?: ReactNode
  /** Control at the end of the title, such as an add button. */
  action?: ReactNode
  /** Rows in the group. */
  items: FrameItem[]
}

/** The signed-in person shown at the bottom of the sidebar. */
export interface FrameUser {
  /** Display name. */
  name: string
  /** Email address. */
  email: string
  /** Avatar image URL. */
  avatar: string
}

export interface AppFrameProps {
  /** Workspace name at the top of the sidebar. */
  workspace: string
  /** Square mark before the workspace name. */
  mark: ReactNode
  /** When more than one, the workspace name opens a menu to switch. */
  workspaces?: string[]
  /** Called when another workspace is chosen. */
  onWorkspace?: (name: string) => void
  /** Sidebar groups. */
  sections: FrameSection[]
  /** Content between the groups and the account row. */
  sidebarFooter?: ReactNode
  /** The signed-in person. */
  user: FrameUser
  /** Content of the header bar, to the right of the menu button. */
  header: ReactNode
  /** Main page content. */
  children: ReactNode
  /** Accessible name of the main region. */
  label: string
}

/** The app frame shared by the full-screen templates: a sidebar that becomes a sheet on narrow containers, a header and a rounded main page. */
export function AppFrame({ workspace, mark, workspaces, onWorkspace, sections, sidebarFooter, user, header, children, label }: AppFrameProps) {
  const reduced = useReducedMotion()
  const [rail, setRail] = useState(false)
  const [sheet, setSheet] = useState(false)
  const [closed, setClosed] = useState<string[]>([])

  const toggle = (id: string) => setClosed((now) => (now.includes(id) ? now.filter((x) => x !== id) : [...now, id]))

  const side = (inSheet: boolean) => {
    const choose = (item: FrameItem) => { item.onSelect(); if (inSheet) setSheet(false) }
    const brand = (
      <>
        <span className={styles.mark} aria-hidden="true">{mark}</span>
        <span className={styles.workspace}>{workspace}</span>
      </>
    )
    return (
      <div className={styles.sideInner}>
        <div className={styles.sideHead}>
          {workspaces && workspaces.length > 1 ? (
            <Dropdown.Root>
              <Dropdown.Trigger className={styles.switcher} aria-label={`Workspace: ${workspace}`}>
                {brand}
                <ChevronDown size={14} aria-hidden="true" className={styles.muted} />
              </Dropdown.Trigger>
              <Dropdown.Portal>
                <Dropdown.Content className={styles.menu} sideOffset={6} align="start" collisionPadding={12}>
                  <Dropdown.RadioGroup value={workspace} onValueChange={(v) => onWorkspace?.(v)}>
                    {workspaces.map((w) => (
                      <Dropdown.RadioItem key={w} value={w} className={styles.menuItem}>
                        <span>{w}</span>
                        <Dropdown.ItemIndicator className={styles.menuCheck}><Check size={14} aria-hidden="true" /></Dropdown.ItemIndicator>
                      </Dropdown.RadioItem>
                    ))}
                  </Dropdown.RadioGroup>
                </Dropdown.Content>
              </Dropdown.Portal>
            </Dropdown.Root>
          ) : (
            <div className={styles.switcher}>{brand}</div>
          )}
          {inSheet ? null : (
            <button type="button" className={styles.iconButton} aria-label="Hide sidebar" onClick={() => setRail(true)}>
              <PanelLeft size={16} aria-hidden="true" />
            </button>
          )}
        </div>
        <nav className={styles.nav} aria-label={inSheet ? 'Menu' : 'Primary'}>
          {sections.map((section) => {
            const open = !closed.includes(section.id)
            return (
              <div key={section.id} className={styles.section}>
                {section.label ? (
                  <div className={styles.sectionHead}>
                    <button type="button" className={styles.sectionToggle} aria-expanded={open} onClick={() => toggle(section.id)}>
                      {section.icon ? <span className={styles.icon} aria-hidden="true">{section.icon}</span> : null}
                      {section.label}
                      <ChevronDown size={12} aria-hidden="true" className={open ? styles.caret : `${styles.caret} ${styles.caretClosed}`} />
                    </button>
                    {section.action}
                  </div>
                ) : null}
                <AnimatePresence initial={false}>
                  {open ? (
                    <motion.div
                      key="rows"
                      className={styles.rows}
                      initial={reduced ? false : { height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={reduced ? { opacity: 0, transition: { duration: 0 } } : { height: 0, opacity: 0 }}
                      transition={reduced ? { duration: 0 } : transitions.collapse}
                    >
                      {section.items.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          className={item.nested ? `${styles.row} ${styles.nested}` : styles.row}
                          aria-current={item.active ? 'page' : undefined}
                          onClick={() => choose(item)}
                        >
                          {item.icon ? <span className={styles.icon} aria-hidden="true">{item.icon}</span> : null}
                          <span className={styles.rowLabel}>{item.label}</span>
                          {item.trailing !== undefined ? <span className={styles.trailing}>{item.trailing}</span> : null}
                        </button>
                      ))}
                    </motion.div>
                  ) : null}
                </AnimatePresence>
              </div>
            )
          })}
        </nav>
        {sidebarFooter ? <div className={styles.sideFooter}>{sidebarFooter}</div> : null}
        <div className={styles.user}>
          <img className={styles.avatar} src={user.avatar} alt="" width={24} height={24} />
          <span className={styles.userCopy}>
            <span className={styles.userName}>{user.name}</span>
            <span className={styles.userEmail}>{user.email}</span>
          </span>
          <ChevronsUpDown size={14} aria-hidden="true" className={styles.muted} />
        </div>
      </div>
    )
  }

  return (
    <div className={styles.frame}>
      <aside className={styles.side} data-rail={rail || undefined} aria-hidden={rail || undefined} inert={rail}>
        {side(false)}
      </aside>
      <main className={styles.page} aria-label={label}>
        <header className={styles.header}>
          <button type="button" className={`${styles.iconButton} ${styles.menuButton}`} aria-label="Open menu" onClick={() => setSheet(true)}>
            <Menu size={18} aria-hidden="true" />
          </button>
          {rail ? (
            <button type="button" className={styles.iconButton} aria-label="Show sidebar" onClick={() => setRail(false)}>
              <PanelLeft size={16} aria-hidden="true" />
            </button>
          ) : null}
          {header}
        </header>
        <div className={styles.content}>{children}</div>
      </main>
      <Dialog.Root open={sheet} onOpenChange={setSheet}>
        <Dialog.Portal>
          <Dialog.Overlay className={styles.scrim} />
          <Dialog.Content className={styles.drawer} aria-describedby={undefined}>
            <Dialog.Title className={styles.srOnly}>{workspace} menu</Dialog.Title>
            {side(true)}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  )
}

/** Small square workspace mark drawn with CSS. */
export function FrameMark({ children }: { children?: ReactNode }) {
  return <span className={styles.markShape}>{children}</span>
}
