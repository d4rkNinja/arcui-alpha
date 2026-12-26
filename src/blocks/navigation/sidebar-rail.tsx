'use client'
import * as Dialog from '@radix-ui/react-dialog'
import { AnimatePresence, motion, type PanInfo } from 'motion/react'
import { ChevronRight, FileText, FlaskConical, Folder, GitBranch, House, Inbox, MessageCircle, PanelLeft, Settings, type LucideIcon } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { InlineCounter } from '../../components/kit/kit'
import { Avatar } from '../../components/data-display/avatar/avatar'
import { AvatarGroup } from '../../components/data-display/avatar-group/avatar-group'
import { Tooltip } from '../../components/overlays/tooltip/tooltip'
import { transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import { cx } from '../../utilities/cx'
import styles from './sidebar-rail.module.css'

type Status = 'In review' | 'In progress' | 'Done' | 'Planned' | 'New'
type Page = { title: string; description: string; stats: [string, number][]; heading: string; rows: { name: string; note: string; status: Status; when: string }[] }
type Entry = { id: string; label: string; icon: LucideIcon; dot?: boolean; children?: { id: string; label: string }[]; after?: boolean }

const entries: Entry[] = [
  { id: 'home', label: 'Home', icon: House },
  { id: 'inbox', label: 'Inbox', icon: Inbox, dot: true, after: true },
  { id: 'projects', label: 'Projects', icon: Folder, children: [{ id: 'checkout', label: 'Checkout redesign' }, { id: 'mobile', label: 'Mobile app 4.0' }, { id: 'system', label: 'Design system' }] },
  { id: 'roadmap', label: 'Roadmap', icon: GitBranch },
  { id: 'experiments', label: 'Experiments', icon: FlaskConical, after: true },
  { id: 'docs', label: 'Docs', icon: FileText },
  { id: 'comments', label: 'Comments', icon: MessageCircle },
]

const pages: Record<string, Page> = {
  home: { title: 'Home', description: 'What changed across Northline since yesterday.', stats: [['Active projects', 3], ['Reviews waiting', 4], ['Updates today', 12]], heading: 'Recent activity', rows: [{ name: 'Address step', note: 'Priya left two comments', status: 'In review', when: 'Today' }, { name: 'Icon set 2.1', note: 'Published to the library', status: 'Done', when: 'Today' }, { name: 'Search results', note: 'Moved to next sprint', status: 'Planned', when: 'Wed' }] },
  inbox: { title: 'Inbox', description: 'Mentions and review requests addressed to you.', stats: [['Unread', 3], ['Mentions', 5], ['Requests', 2]], heading: 'Newest first', rows: [{ name: 'Review requested', note: 'Payment sheet from Marcus', status: 'New', when: 'Today' }, { name: 'Mention in Onboarding', note: 'Jasmine asked about copy', status: 'New', when: 'Today' }, { name: 'Comment resolved', note: 'Confirmation, spacing', status: 'Done', when: 'Mon' }] },
  checkout: { title: 'Checkout redesign', description: 'Fewer steps from bag to confirmation. Beta opens October 14.', stats: [['Screens', 38], ['Open issues', 7], ['Days to beta', 22]], heading: 'Screens in flight', rows: [{ name: 'Address step', note: 'Autocomplete and postcode order', status: 'In review', when: 'Today' }, { name: 'Payment sheet', note: 'Apple Pay and saved cards', status: 'In progress', when: 'Thu' }, { name: 'Confirmation', note: 'Receipt, tracking, and next steps', status: 'Done', when: 'Mon' }] },
  mobile: { title: 'Mobile app 4.0', description: 'Navigation rebuilt around the new tab bar.', stats: [['Screens', 54], ['Open issues', 12], ['Days to beta', 41]], heading: 'Screens in flight', rows: [{ name: 'Tab bar', note: 'Badges and long press', status: 'In progress', when: 'Today' }, { name: 'Profile', note: 'Edit and privacy sections', status: 'In review', when: 'Thu' }, { name: 'Settings', note: 'Grouped toggles', status: 'Planned', when: 'Tue' }] },
  system: { title: 'Design system', description: 'Tokens, components and the release train.', stats: [['Components', 86], ['Open issues', 9], ['Days to release', 8]], heading: 'In the next release', rows: [{ name: 'Date picker', note: 'Range selection and presets', status: 'In review', when: 'Today' }, { name: 'Toast', note: 'Stacking and swipe to dismiss', status: 'In progress', when: 'Wed' }, { name: 'Tokens 3.0', note: 'Semantic color pass', status: 'Done', when: 'Mon' }] },
  roadmap: { title: 'Roadmap', description: 'Quarter plan across all teams.', stats: [['Milestones', 14], ['At risk', 2], ['Days left', 63]], heading: 'Next milestones', rows: [{ name: 'Checkout beta', note: 'October 14', status: 'In progress', when: 'Oct' }, { name: 'Mobile 4.0 beta', note: 'November 6', status: 'Planned', when: 'Nov' }, { name: 'Help center launch', note: 'December 2', status: 'Planned', when: 'Dec' }] },
  experiments: { title: 'Experiments', description: 'Live tests and what they have learned so far.', stats: [['Running', 4], ['Concluded', 18], ['Wins', 7]], heading: 'Running now', rows: [{ name: 'One page checkout', note: 'Half of new visitors', status: 'In progress', when: 'Day 6' }, { name: 'Shorter onboarding', note: 'Three steps instead of five', status: 'In review', when: 'Day 3' }, { name: 'Dark mode default', note: 'Concluded, no change', status: 'Done', when: 'Mon' }] },
  docs: { title: 'Docs', description: 'Specs, research and meeting notes.', stats: [['Pages', 212], ['Edited today', 9], ['Drafts', 6]], heading: 'Recently edited', rows: [{ name: 'Payment errors spec', note: 'Edited by Ryan', status: 'In review', when: 'Today' }, { name: 'Research readout', note: 'Eight interviews', status: 'Done', when: 'Wed' }, { name: 'Launch checklist', note: 'Draft', status: 'New', when: 'Tue' }] },
  comments: { title: 'Comments', description: 'Open threads on files you follow.', stats: [['Open', 11], ['Resolved', 46], ['Yours', 4]], heading: 'Open threads', rows: [{ name: 'Address step', note: 'Should postcode come first?', status: 'In review', when: 'Today' }, { name: 'Payment sheet', note: 'Contrast on the saved card', status: 'In progress', when: 'Thu' }, { name: 'Tab bar', note: 'Long press target size', status: 'New', when: 'Mon' }] },
}

const parentOf = (id: string) => entries.find((e) => e.children?.some((c) => c.id === id))
const people = ['Emma Collins', 'Marcus Johnson', 'Jasmine Brooks', 'Olivia Bennett'].map((name) => ({ name, src: v2Avatar(name) }))
const rowPeople = ['Hannah Walsh', 'Jasmine Brooks', 'Emma Collins']

function Logo() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 3 21 21h-5.5L12 13.4 8.5 21H3z" fill="var(--accent)" />
    </svg>
  )
}

/** An app frame whose sidebar folds into an icon rail, nests its groups, and becomes a sheet on small screens. Sample data. */
export function SidebarRail({ className, defaultCollapsed = true, onCollapsedChange }: {
  /** Extra class on the root element. */
  className?: string
  /** Start folded to the icon rail. */
  defaultCollapsed?: boolean
  /** Called when the sidebar folds or unfolds, from the toggle or the [ key. */
  onCollapsedChange?: (collapsed: boolean) => void
}) {
  const reduced = useReducedMotion()
  const shell = useRef<HTMLDivElement>(null)
  const [collapsed, setCollapsed] = useState(defaultCollapsed)
  const [narrow, setNarrow] = useState(false)
  const [sheet, setSheet] = useState(false)
  const [page, setPage] = useState('checkout')
  const [group, setGroup] = useState(true)
  const [status, setStatus] = useState('')
  const data = pages[page]
  const parent = parentOf(page)
  const section = parent?.label ?? entries.find((e) => e.id === page)?.label ?? data.title
  const crumb = parent ? data.title : null
  const spring = reduced ? { duration: 0 } : transitions.layout

  useEffect(() => {
    const node = shell.current
    if (!node || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => entry && setNarrow(entry.contentRect.width < 480))
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  useEffect(() => { if (!narrow) setSheet(false) }, [narrow])

  const fold = useCallback(() => {
    if (narrow) { setSheet(true); return }
    setCollapsed((c) => { return !c })
  }, [narrow])
  const foldRef = useRef(fold)
  useEffect(() => { foldRef.current = fold })
  const first = useRef(true)
  useEffect(() => { if (first.current) { first.current = false; return } onCollapsedChange?.(collapsed) }, [collapsed, onCollapsedChange])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '[' || e.metaKey || e.ctrlKey || e.altKey) return
      const t = e.target as HTMLElement | null
      if (t?.closest('input, textarea, select, [contenteditable="true"], [role="menu"], [role="dialog"]')) return
      e.preventDefault()
      foldRef.current()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const go = (id: string) => {
    setPage(id)
    setSheet(false)
    setStatus(`${pages[id].title} page`)
  }
  const rail = collapsed && !narrow

  const nav = (full: boolean) => (
    <nav className={styles.nav} aria-label="Sections">
      {entries.map((e) => {
        const Icon = e.icon
        const here = page === e.id || e.children?.some((c) => c.id === page)
        const open = full && group
        const body = (
          <button
            type="button"
            className={styles.link}
            data-active={here || undefined}
            aria-current={!e.children && page === e.id ? 'page' : undefined}
            aria-expanded={e.children && full ? group : undefined}
            aria-label={full ? undefined : e.label}
            onClick={() => { if (e.children) { if (full) setGroup(!group); else go(e.children[0].id) } else go(e.id) }}
          >
            <span className={styles.icon}><Icon size={18} aria-hidden="true" />{e.dot && !full && <span className={styles.badge} aria-hidden="true" />}</span>
            {full && <span className={styles.label}>{e.label}</span>}
            {full && e.dot && <span className={styles.pill}>3</span>}
            {full && e.children && <ChevronRight size={14} className={cx(styles.chev, open && styles.chevOpen)} aria-hidden="true" />}
          </button>
        )
        return (
          <div key={e.id} className={styles.entry}>
            {full ? body : <Tooltip content={e.label} side="right">{body}</Tooltip>}
            {e.children && full && (
              <AnimatePresence initial={false}>
                {open && (
                  <motion.ul className={styles.children} initial={reduced ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={reduced ? { opacity: 0, transition: { duration: 0 } } : { height: 0, opacity: 0 }} transition={reduced ? { duration: 0 } : transitions.collapse}>
                    {e.children.map((c) => (
                      <li key={c.id}><button type="button" className={styles.child} data-active={page === c.id || undefined} aria-current={page === c.id ? 'page' : undefined} onClick={() => go(c.id)}>{c.label}</button></li>
                    ))}
                  </motion.ul>
                )}
              </AnimatePresence>
            )}
            {e.after && <hr className={styles.rule} />}
          </div>
        )
      })}
    </nav>
  )

  const foot = (full: boolean) => (
    <div className={styles.foot}>
      {full ? (
        <button type="button" className={styles.link} onClick={() => setStatus('Settings is a simulated page.')}><span className={styles.icon}><Settings size={18} aria-hidden="true" /></span><span className={styles.label}>Settings</span></button>
      ) : (
        <Tooltip content="Settings" side="right"><button type="button" className={styles.link} aria-label="Settings" onClick={() => setStatus('Settings is a simulated page.')}><span className={styles.icon}><Settings size={18} aria-hidden="true" /></span></button></Tooltip>
      )}
      <div className={styles.me}><Avatar name="Emma Collins" src={v2Avatar('Emma Collins')} size="md" status="online" />{full && <span className={styles.label}>Emma Collins</span>}</div>
    </div>
  )

  return (
    <div ref={shell} className={cx(styles.shell, className)} data-narrow={narrow || undefined}>
      {!narrow && (
        <motion.aside className={styles.side} aria-label="Primary" initial={false} animate={{ width: rail ? 64 : 232 }} transition={spring}>
          <div className={cx(styles.brand, !rail && styles.brandOpen)}><Logo />{!rail && <span className={styles.brandName}>Northline</span>}</div>
          {nav(!rail)}
          {foot(!rail)}
        </motion.aside>
      )}

      <div className={styles.main}>
        <header className={styles.bar}>
          <button type="button" className={styles.fold} aria-label={narrow ? 'Open navigation' : rail ? 'Expand sidebar' : 'Collapse sidebar'} aria-expanded={narrow ? sheet : !rail} aria-keyshortcuts="[" onClick={fold}><PanelLeft size={18} /></button>
          <nav aria-label="Breadcrumb" className={styles.crumbs}>
            <ol>
              <li className={styles.root}>Northline</li>
              <li className={styles.sep} aria-hidden="true">/</li>
              <li className={cx(!crumb && styles.current)} aria-current={!crumb ? 'page' : undefined}>
                <span className={styles.swap}>
                  <AnimatePresence mode="popLayout" initial={false}>
                    <motion.span key={section} initial={reduced ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: reduced ? { duration: 0 } : transitions.exit }} transition={reduced ? { duration: 0 } : transitions.enter}>{section}</motion.span>
                  </AnimatePresence>
                </span>
              </li>
              {crumb && <li className={styles.sep} aria-hidden="true">/</li>}
              {crumb && (
                <li className={styles.current} aria-current="page">
                  <span className={styles.swap}>
                    <AnimatePresence mode="popLayout" initial={false}>
                      <motion.span key={crumb} initial={reduced ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: reduced ? { duration: 0 } : transitions.exit }} transition={reduced ? { duration: 0 } : transitions.enter}>{crumb}</motion.span>
                    </AnimatePresence>
                  </span>
                </li>
              )}
            </ol>
          </nav>
          <div className={styles.people}><AvatarGroup members={people} max={3} size="sm" label="Project members" /></div>
        </header>

        <div className={styles.content}>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={page} className={styles.page} initial={reduced ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: reduced ? { duration: 0 } : transitions.exit }} transition={reduced ? { duration: 0 } : transitions.enter}>
              <h2 className={styles.title}>{data.title}</h2>
              <p className={styles.desc}>{data.description}</p>
              <dl className={styles.stats}>
                {data.stats.map(([label, value]) => (
                  <div key={label} className={styles.stat}>
                    <dt>{label}</dt>
                    <dd><InlineCounter value={value} /></dd>
                  </div>
                ))}
              </dl>
              <h3 className={styles.heading}>{data.heading}</h3>
              <ul className={styles.rows}>
                {data.rows.map((r, i) => (
                  <li key={r.name} className={styles.rowItem}>
                    <Avatar name={rowPeople[i % 3]} src={v2Avatar(rowPeople[i % 3])} size="md" />
                    <span className={styles.rowText}><span className={styles.rowName}>{r.name}</span><span className={styles.rowNote}>{r.note}</span></span>
                    <span className={styles.status} data-status={r.status.replace(' ', '-').toLowerCase()}>{r.status}</span>
                    <span className={styles.when}>{r.when}</span>
                  </li>
                ))}
              </ul>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      <Dialog.Root open={sheet} onOpenChange={setSheet}>
        <Dialog.Portal>
          <Dialog.Overlay className={styles.scrim} />
          <Dialog.Content className={styles.sheet} aria-describedby={undefined} onOpenAutoFocus={(e) => { e.preventDefault(); document.querySelector<HTMLElement>('[data-sheet] [aria-current="page"], [data-sheet] [data-active]')?.focus() }}>
            <motion.div data-sheet="" className={styles.sheetBody} drag="x" dragConstraints={{ left: 0, right: 0 }} dragElastic={{ left: 0.4, right: 0 }} onDragEnd={(_, info: PanInfo) => { if (info.offset.x < -80 || info.velocity.x < -500) setSheet(false) }} initial={reduced ? false : { x: '-100%' }} animate={{ x: 0 }} transition={reduced ? { duration: 0 } : transitions.spring}>
              <div className={cx(styles.brand, styles.brandOpen)}><Logo /><Dialog.Title className={styles.brandName}>Northline</Dialog.Title></div>
              {nav(true)}
              {foot(true)}
            </motion.div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
      <p className={styles.srOnly} role="status" aria-live="polite">{status}</p>
    </div>
  )
}
