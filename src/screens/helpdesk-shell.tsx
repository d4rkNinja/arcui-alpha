'use client'
import { AnimatePresence, motion } from 'motion/react'
import { PanelLeft, PanelRight } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { transitions } from '../design-system/motion/presets'
import { useReducedMotion } from '../hooks/use-reduced-motion'
import { cx } from '../utilities/cx'
import styles from './helpdesk-shell.module.css'

/** Controls the shell hands to the main column header. */
export type ShellControls = {
  /** Button that opens or closes the right panel. */
  panelToggle: ReactNode
  /** Button that reopens the sidebar when it is collapsed or off screen. */
  sidebarReopen: ReactNode
  /** Whether the right panel is open. */
  panelOpen: boolean
}

export interface ScreenShellProps {
  /** Renders the sidebar; receives the button that collapses it. */
  sidebar: (collapse: ReactNode) => ReactNode
  /** Renders the main column; receives the header controls. */
  main: (controls: ShellControls) => ReactNode
  /** Content of the right panel. */
  panel?: ReactNode
  /** Accessible name of the panel. */
  panelLabel?: string
  /** Whether the right panel starts open. */
  defaultPanelOpen?: boolean
  /** Class on the root, which fills its parent's height. */
  className?: string
  /** Accessible name of the whole screen. */
  label?: string
}

/** Three column app shell: sidebar, main column and an optional right panel. Narrow containers turn both side columns into overlays. */
export function ScreenShell({ sidebar, main, panel, panelLabel = 'Details', defaultPanelOpen = false, className, label = 'Workspace' }: ScreenShellProps) {
  const reduced = useReducedMotion()
  const [side, setSide] = useState(true)
  const [sideMobile, setSideMobile] = useState(false)
  const [panelOpen, setPanelOpen] = useState(defaultPanelOpen)

  const toggleSide = () => { setSide((v) => !v); setSideMobile((v) => !v) }
  const collapse = (
    <button type="button" className={styles.iconButton} aria-label="Collapse sidebar" onClick={toggleSide}>
      <PanelLeft size={16} aria-hidden />
    </button>
  )
  const reopen = (
    <button type="button" className={cx(styles.iconButton, side && styles.mobileOnly)} aria-label="Open sidebar" onClick={toggleSide}>
      <PanelLeft size={16} aria-hidden />
    </button>
  )
  const panelToggle = panel ? (
    <button type="button" className={styles.iconButton} aria-label={panelOpen ? `Hide ${panelLabel.toLowerCase()}` : `Show ${panelLabel.toLowerCase()}`} aria-expanded={panelOpen} onClick={() => setPanelOpen((v) => !v)}>
      <PanelRight size={16} aria-hidden />
    </button>
  ) : null

  return (
    <div className={cx(styles.root, className)} role="region" aria-label={label}>
      <div className={styles.frame}>
        <aside className={cx(styles.sidebar, !side && styles.sidebarHidden, sideMobile && styles.sidebarMobileOpen)} aria-label="Navigation">
          {sidebar(collapse)}
        </aside>
        {sideMobile && <button type="button" tabIndex={-1} aria-hidden className={styles.backdrop} onClick={toggleSide} />}
        <div className={styles.main}>
          {main({ panelToggle, sidebarReopen: reopen, panelOpen })}
        </div>
        <AnimatePresence initial={false}>
          {panel && panelOpen && (
            <motion.aside
              key="panel"
              className={styles.panel}
              aria-label={panelLabel}
              initial={reduced ? false : { opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, x: 16, transition: transitions.exit }}
              transition={reduced ? transitions.instant : transitions.enter}
            >
              {panel}
            </motion.aside>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}
