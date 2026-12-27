'use client'
import { iconSize } from '../../design-system/tokens/tokens'
import * as Dialog from '@radix-ui/react-dialog'
import { AnimatePresence, motion, type PanInfo } from 'motion/react'
import { CalendarDays, ChevronRight, FileText, FlaskConical, House, Inbox, MessageCircle, PanelLeft, Route, Settings, type LucideIcon } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { InlineCounter } from '../../components/kit/kit'
import { Avatar } from '../../components/data-display/avatar/avatar'
import { Tooltip } from '../../components/overlays/tooltip/tooltip'
import { transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import { cx } from '../../utilities/cx'
import styles from './sidebar-rail.module.css'

type Status = 'Waiting' | 'On the road' | 'Done' | 'Booked' | 'New'
type Page = { title: string; description: string; stats: [string, number][]; heading: string; rows: { name: string; note: string; status: Status; when: string }[] }
type Entry = { id: string; label: string; icon: LucideIcon; dot?: boolean; children?: { id: string; label: string }[] }

const entries: Entry[] = [
  { id: 'today', label: 'Today', icon: House },
  { id: 'requests', label: 'Requests', icon: Inbox, dot: true },
  { id: 'rounds', label: 'Rounds', icon: Route, children: [{ id: 'oakbrook', label: 'Oakbrook morning' }, { id: 'east', label: 'East farm calls' }, { id: 'senior', label: 'Senior check ups' }] },
  { id: 'schedule', label: 'Schedule', icon: CalendarDays },
  { id: 'lab', label: 'Lab results', icon: FlaskConical },
  { id: 'records', label: 'Records', icon: FileText },
  { id: 'messages', label: 'Messages', icon: MessageCircle },
]

const pages: Record<string, Page> = {
  today: { title: 'Today', description: 'The day so far, in the order it happened.', stats: [['Visits booked', 7], ['Results pending', 3], ['Notes filed', 15]], heading: 'Timeline', rows: [{ name: 'Biscuit, vaccine booster', note: 'Owner confirmed the gate code', status: 'Booked', when: '08:10' }, { name: 'Pesce cat, dental follow up', note: 'Aftercare note sent', status: 'Done', when: '09:45' }, { name: 'Hollin Farm barn call', note: 'Pushed to tomorrow afternoon', status: 'Waiting', when: '11:20' }] },
  requests: { title: 'Requests', description: 'New visit requests and callbacks addressed to you.', stats: [['Unread', 3], ['Callbacks', 5], ['Urgent', 1]], heading: 'Arrived since breakfast', rows: [{ name: 'Limping lamb', note: 'Hollin Farm asked for a same day visit', status: 'New', when: '07:55' }, { name: 'Itchy ears, Pebble', note: 'Owner sent two photos', status: 'New', when: '08:40' }, { name: 'Reschedule request', note: 'Asked to swap a Monday slot for Wednesday', status: 'Done', when: '09:05' }] },
  oakbrook: { title: 'Oakbrook morning', description: 'Six stops before noon. The van leaves the depot at 08:30.', stats: [['Stops', 6], ['Open notes', 3], ['Minutes to depart', 42]], heading: 'Stops in order', rows: [{ name: 'Biscuit, beagle', note: 'Booster and nail trim', status: 'Booked', when: '08:45' }, { name: 'Marlow Lane cats', note: 'Two senior check ups', status: 'On the road', when: '09:30' }, { name: 'Wren, rabbit', note: 'Teeth check, carrier ready', status: 'Done', when: '10:15' }] },
  east: { title: 'East farm calls', description: 'Large animal visits along the river road.', stats: [['Stops', 4], ['Open notes', 6], ['Miles', 31]], heading: 'Stops in order', rows: [{ name: 'Hollin Farm lambs', note: 'Foot rot check', status: 'On the road', when: '13:00' }, { name: 'Cobb dairy herd', note: 'Fertility checks', status: 'Booked', when: '14:20' }, { name: 'Pony paddock', note: 'Hoof rasp, no sedation', status: 'Waiting', when: '16:00' }] },
  senior: { title: 'Senior check ups', description: 'Slower, longer visits for pets over nine.', stats: [['Pets', 18], ['Open notes', 5], ['Weeks to review', 8]], heading: 'Next up', rows: [{ name: 'Juniper, labrador', note: 'Joint comfort plan', status: 'Booked', when: '10:00' }, { name: 'Mr. Whiskers', note: 'Kidney panel is back', status: 'Done', when: '11:30' }, { name: 'Dot, terrier', note: 'Hearing test', status: 'Waiting', when: '15:15' }] },
  schedule: { title: 'Schedule', description: 'The quarter plan across every van and vet.', stats: [['Clinics', 14], ['Overbooked', 2], ['Days left', 63]], heading: 'Coming weeks', rows: [{ name: 'Spring vaccine drive', note: 'Starts the second week of April', status: 'On the road', when: 'Week 15' }, { name: 'Second van trial', note: 'Needs a driver by early May', status: 'Waiting', when: 'Week 19' }, { name: 'Open day at Oakbrook', note: 'Tents ordered', status: 'Waiting', when: 'Week 23' }] },
  lab: { title: 'Lab results', description: 'Tests sent out and what came back.', stats: [['Waiting', 4], ['Back today', 9], ['Flagged', 3]], heading: 'Waiting on the lab', rows: [{ name: 'Biscuit bloodwork', note: 'Collected on Tuesday', status: 'Waiting', when: 'Day 2' }, { name: 'Pebble ear swab', note: 'Back, mild infection', status: 'Done', when: 'Day 3' }, { name: 'Hollin faecal count', note: 'Rerun requested', status: 'New', when: 'Day 1' }] },
  records: { title: 'Records', description: 'Charts, consent forms and visit notes.', stats: [['Charts', 212], ['Edited today', 9], ['Drafts', 6]], heading: 'Recently edited', rows: [{ name: 'Biscuit chart', note: 'Edited by Tamsin', status: 'Done', when: '12:05' }, { name: 'Consent form, version 3', note: 'Reviewed by Noor', status: 'Done', when: '11:40' }, { name: 'Visit note, Wren', note: 'Draft, not yet signed', status: 'New', when: '10:50' }] },
  messages: { title: 'Messages', description: 'Open threads with owners and farms.', stats: [['Open', 11], ['Closed', 46], ['Yours', 4]], heading: 'Open threads', rows: [{ name: 'Pesce cat', note: 'Should the stitches be checked?', status: 'Waiting', when: '12:30' }, { name: 'Hollin Farm', note: 'Gate access for the van', status: 'Booked', when: '11:10' }, { name: 'Pebble', note: 'Photo of the left ear', status: 'New', when: '09:20' }] },
}

const parentOf = (id: string) => entries.find((e) => e.children?.some((c) => c.id === id))

function Logo() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
      <ellipse cx="12" cy="16" rx="5" ry="4" fill="var(--accent)" />
      <circle cx="5.5" cy="10.5" r="2" fill="var(--accent)" />
      <circle cx="9.5" cy="6" r="2" fill="var(--accent)" />
      <circle cx="14.5" cy="6" r="2" fill="var(--accent)" />
      <circle cx="18.5" cy="10.5" r="2" fill="var(--accent)" />
    </svg>
  )
}

/** An app frame with its navigation as a tab bar across the top. The labels fold to icons with the [ key, rounds open a second tab row, and small screens get a side sheet. Pages read as a vertical timeline under a strip of counts. Sample data. */
export function SidebarRail({ className, defaultCollapsed = true, onCollapsedChange }: {
  /** Extra class on the root element. */
  className?: string
  /** Start with the tab labels folded to icons. */
  defaultCollapsed?: boolean
  /** Called when the labels fold or unfold, from the toggle or the [ key. */
  onCollapsedChange?: (collapsed: boolean) => void
}) {
  const reduced = useReducedMotion()
  const shell = useRef<HTMLDivElement>(null)
  const [collapsed, setCollapsed] = useState(defaultCollapsed)
  const [narrow, setNarrow] = useState(false)
  const [sheet, setSheet] = useState(false)
  const [page, setPage] = useState('oakbrook')
  const [group, setGroup] = useState(true)
  const [status, setStatus] = useState('')
  const data = pages[page]
  const parent = parentOf(page)
  const quick = reduced ? transitions.instant : transitions.enter
  const leave = reduced ? transitions.instant : transitions.exit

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
    setCollapsed((c) => !c)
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
  const icons = collapsed
  const openSettings = () => setStatus('Settings is a simulated page.')

  const tabs = (
    <nav className={styles.tabs} aria-label="Sections">
      {entries.map((e) => {
        const Icon = e.icon
        const here = page === e.id || e.children?.some((c) => c.id === page)
        const body = (
          <button type="button" className={styles.tab} data-active={here || undefined} aria-current={!e.children && page === e.id ? 'page' : undefined} aria-label={icons ? e.label : undefined} onClick={() => go(e.children ? e.children[0].id : e.id)}>
            <span className={styles.icon}><Icon size={iconSize.lg} aria-hidden="true" />{e.dot && icons && <span className={styles.badge} aria-hidden="true" />}</span>
            {!icons && <span className={styles.label}>{e.label}</span>}
            {!icons && e.dot && <span className={styles.pill}>3</span>}
          </button>
        )
        return <div key={e.id} className={styles.tabWrap}>{icons ? <Tooltip content={e.label} side="bottom">{body}</Tooltip> : body}</div>
      })}
    </nav>
  )

  const sideNav = (
    <nav className={styles.sideNav} aria-label="Sections">
      {entries.map((e) => {
        const Icon = e.icon
        const here = page === e.id || e.children?.some((c) => c.id === page)
        return (
          <div key={e.id}>
            <button type="button" className={styles.link} data-active={here || undefined} aria-current={!e.children && page === e.id ? 'page' : undefined} aria-expanded={e.children ? group : undefined} onClick={() => { if (e.children) setGroup(!group); else go(e.id) }}>
              <span className={styles.icon}><Icon size={iconSize.lg} aria-hidden="true" /></span>
              <span className={styles.label}>{e.label}</span>
              {e.dot && <span className={styles.pill}>3</span>}
              {e.children && <ChevronRight size={iconSize.sm} className={cx(styles.chev, group && styles.chevOpen)} aria-hidden="true" />}
            </button>
            {e.children && (
              <AnimatePresence initial={false}>
                {group && (
                  <motion.ul className={styles.children} initial={reduced ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={reduced ? { opacity: 0, transition: transitions.instant } : { height: 0, opacity: 0 }} transition={reduced ? transitions.instant : transitions.collapse}>
                    {e.children.map((c) => (
                      <li key={c.id}><button type="button" className={styles.child} data-active={page === c.id || undefined} aria-current={page === c.id ? 'page' : undefined} onClick={() => go(c.id)}>{c.label}</button></li>
                    ))}
                  </motion.ul>
                )}
              </AnimatePresence>
            )}
          </div>
        )
      })}
    </nav>
  )

  return (
    <div ref={shell} className={cx(styles.shell, className)} data-house="" data-narrow={narrow || undefined}>
      <header className={styles.bar}>
        <div className={styles.brand}><Logo /><span className={styles.brandName}>Fernhill desk</span></div>
        {!narrow && tabs}
        <div className={styles.tools}>
          <button type="button" className={styles.fold} aria-label={narrow ? 'Open navigation' : icons ? 'Show tab labels' : 'Hide tab labels'} aria-expanded={narrow ? sheet : !icons} aria-keyshortcuts="[" onClick={fold}><PanelLeft size={iconSize.lg} /></button>
          {!narrow && <Tooltip content="Settings" side="bottom"><button type="button" className={styles.fold} aria-label="Settings" onClick={openSettings}><Settings size={iconSize.lg} /></button></Tooltip>}
          <Avatar name="Tamsin Orlov" src={v2Avatar('Tamsin Orlov')} size="sm" status="online" />
        </div>
      </header>

      <AnimatePresence initial={false}>
        {!narrow && parent?.children && (
          <motion.nav key="sub" className={styles.sub} aria-label={`${parent.label} rounds`} initial={reduced ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={reduced ? { opacity: 0, transition: transitions.instant } : { height: 0, opacity: 0 }} transition={reduced ? transitions.instant : transitions.collapse}>
            <ul className={styles.subList}>
              {parent.children.map((c) => (
                <li key={c.id}><button type="button" className={styles.subTab} data-active={page === c.id || undefined} aria-current={page === c.id ? 'page' : undefined} onClick={() => go(c.id)}>{c.label}</button></li>
              ))}
            </ul>
          </motion.nav>
        )}
      </AnimatePresence>

      <div className={styles.content}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={page} className={styles.page} initial={reduced ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: leave }} transition={quick}>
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
            <section className={styles.flow} aria-label={data.heading}>
              <h3 className={styles.heading}><span>{data.heading}</span><span className={styles.tally}>{data.rows.length}</span></h3>
              <ol className={styles.line}>
                {data.rows.map((r) => (
                  <li key={r.name} className={styles.event}>
                    <span className={styles.when}>{r.when}</span>
                    <span className={styles.node} data-status={r.status.replace(/\s+/g, '-').toLowerCase()} aria-hidden="true" />
                    <span className={styles.eventText}>
                      <span className={styles.rowName}>{r.name}</span>
                      <span className={styles.rowNote}>{r.note}</span>
                      <span className={styles.state} data-status={r.status.replace(/\s+/g, '-').toLowerCase()}>{r.status}</span>
                    </span>
                  </li>
                ))}
              </ol>
            </section>
          </motion.div>
        </AnimatePresence>
      </div>

      <Dialog.Root open={sheet} onOpenChange={setSheet}>
        <Dialog.Portal>
          <Dialog.Overlay data-house="" className={styles.scrim} />
          <Dialog.Content data-house="" className={styles.sheet} aria-describedby={undefined} onOpenAutoFocus={(e) => { e.preventDefault(); document.querySelector<HTMLElement>('[data-sheet] [aria-current="page"], [data-sheet] [data-active]')?.focus() }}>
            <motion.div data-sheet="" className={styles.sheetBody} drag="x" dragConstraints={{ left: 0, right: 0 }} dragElastic={{ left: 0.4, right: 0 }} onDragEnd={(_, info: PanInfo) => { if (info.offset.x < -80 || info.velocity.x < -500) setSheet(false) }} initial={reduced ? false : { x: '-100%' }} animate={{ x: 0 }} transition={reduced ? transitions.instant : transitions.spring}>
              <div className={styles.sheetHead}><Logo /><Dialog.Title className={styles.brandName}>Fernhill desk</Dialog.Title></div>
              {sideNav}
              <button type="button" className={styles.link} onClick={openSettings}><span className={styles.icon}><Settings size={iconSize.lg} aria-hidden="true" /></span><span className={styles.label}>Settings</span></button>
            </motion.div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
      <p className={styles.srOnly} role="status" aria-live="polite">{status}</p>
    </div>
  )
}
