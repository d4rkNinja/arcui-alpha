'use client'
import { AnimatePresence, motion } from 'motion/react'
import { ChevronDown, ChevronsUpDown, Menu, PanelLeft, X, type LucideIcon } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { transitions } from '../design-system/motion/presets'
import { useReducedMotion } from '../hooks/use-reduced-motion'
import { v2Avatar } from '../utilities/arc/v2-avatars'
import { cx } from '../utilities/cx'
import styles from './crm-workspace-shell.module.css'

export interface WorkspaceShellProps {
  /** Accessible name of the whole screen. */
  label: string
  /** Sidebar content. Receives the button that collapses the sidebar. */
  sidebar: (collapse: ReactNode) => ReactNode
  /** Page title (the screen's single h1). */
  title: ReactNode
  /** Small muted text beside the title. */
  meta?: ReactNode
  /** Controls at the right of the header. */
  actions?: ReactNode
  /** Right side panel. Rendered while it is not null. */
  panel?: ReactNode
  /** Accessible name of the panel. */
  panelLabel?: string
  /** Closes the panel. Called by the scrim on narrow screens. */
  onPanelClose?: () => void
  /** Page content. */
  children: ReactNode
  /** Extra class on the root. */
  className?: string
}

/** Sidebar, page and optional record panel. Narrow containers turn the sidebar and the panel into sheets. */
export function WorkspaceShell({ label, sidebar, title, meta, actions, panel, panelLabel = 'Details', onPanelClose, children, className }: WorkspaceShellProps) {
  const reduced = useReducedMotion()
  const [side, setSide] = useState(true)
  const [sheet, setSheet] = useState(false)
  const collapse = (
    <button type="button" className={styles.iconButton} aria-label="Collapse sidebar" onClick={() => { setSide(false); setSheet(false) }}>
      <PanelLeft size={16} aria-hidden />
    </button>
  )
  return (
    <div className={cx(styles.root, className)} role="region" aria-label={label}>
      <div className={styles.frame}>
        <aside className={cx(styles.sidebar, !side && styles.sidebarHidden, sheet && styles.sidebarSheet)} aria-label="Navigation">
          {sidebar(collapse)}
        </aside>
        {sheet && <button type="button" tabIndex={-1} aria-hidden className={styles.backdrop} onClick={() => setSheet(false)} />}
        <div className={styles.main}>
          <header className={styles.header}>
            <button type="button" className={cx(styles.iconButton, side && styles.sheetOnly)} aria-label="Open navigation" onClick={() => { setSide(true); setSheet(true) }}>
              <Menu size={16} aria-hidden />
            </button>
            <h1 className={styles.title}>{title}</h1>
            {meta && <span className={styles.meta}>{meta}</span>}
            <div className={styles.actions}>{actions}</div>
          </header>
          <div className={styles.page}>{children}</div>
        </div>
        <AnimatePresence initial={false}>
          {panel != null && (
            <>
              <motion.button key="scrim" type="button" tabIndex={-1} aria-hidden className={styles.panelScrim} onClick={onPanelClose} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={reduced ? transitions.instant : transitions.enter} />
              <motion.aside key="panel" className={styles.panel} aria-label={panelLabel} initial={reduced ? { opacity: 0 } : { opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={reduced ? { opacity: 0 } : { opacity: 0, x: 16, transition: transitions.exit }} transition={reduced ? transitions.instant : transitions.enter}>
                {panel}
              </motion.aside>
            </>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}

/** Workspace name and mark at the top of the sidebar. */
export function SideBrand({ name, mark, collapse }: { name: string; mark: ReactNode; collapse: ReactNode }) {
  return (
    <div className={styles.brand}>
      <span className={styles.brandMark} aria-hidden>{mark}</span>
      <span className={styles.brandName}>{name}</span>
      <ChevronDown size={14} className={styles.brandChevron} aria-hidden />
      <span className={styles.brandSpacer} />
      {collapse}
    </div>
  )
}

/** One navigation row: icon, label and an optional count. */
export function SideItem({ icon: Icon, label, count, active, onClick, current }: { icon: LucideIcon; label: string; count?: number | string; active?: boolean; onClick?: () => void; current?: boolean }) {
  return (
    <button type="button" className={cx(styles.item, active && styles.itemActive)} aria-current={current ?? active ? 'page' : undefined} onClick={onClick}>
      <Icon size={15} aria-hidden />
      <span className={styles.itemLabel}>{label}</span>
      {count !== undefined && <span className={styles.itemCount}>{count}</span>}
    </button>
  )
}

/** Small group heading in the sidebar. */
export function SideLabel({ children, chevron = true }: { children: ReactNode; chevron?: boolean }) {
  return <p className={styles.label}>{children}{chevron && <ChevronDown size={12} aria-hidden />}</p>
}

/** Signed in account row at the bottom of the sidebar. */
export function SideAccount({ name, email }: { name: string; email: string }) {
  return (
    <div className={styles.account}>
      <img className={styles.accountAvatar} src={v2Avatar(name)} alt="" />
      <span className={styles.accountText}><span className={styles.accountName}>{name}</span><span className={styles.accountEmail}>{email}</span></span>
      <ChevronsUpDown size={14} aria-hidden />
    </div>
  )
}

/** Close button for the record panel header. */
export function PanelClose({ onClick }: { onClick: () => void }) {
  return <button type="button" className={styles.iconButton} aria-label="Close panel" onClick={onClick}><X size={16} aria-hidden /></button>
}
