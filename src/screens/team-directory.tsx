'use client'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent, ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Compass,
  Copy,
  Hammer,
  ListFilter,
  Network,
  Plus,
  Search,
  Star,
  Sun,
  Truck,
  Users,
  X,
  Zap,
} from 'lucide-react'
import { Button } from '../components/actions/button/button'
import SegmentedControl from '../components/inputs/segmented-control/segmented-control'
import { Dialog, DialogClose, DialogContent, DialogTrigger } from '../components/overlays/dialog/dialog'
import { useReducedMotion } from '../hooks/use-reduced-motion'
import { transitions } from '../design-system/motion/presets'
import { v2Avatar } from '../utilities/arc/v2-avatars'
import {
  clock,
  departments,
  directoryPeople,
  directoryTimeOff,
  officeOffset,
  offices,
  overlapHours,
} from './team-directory-data'
import type { DirectoryPerson, Office, Presence, Team, TimeOffRequest } from './team-directory-data'
import styles from './team-directory.module.css'

type PageId = 'people' | 'org' | 'timeoff'
type ViewId = 'grid' | 'list'

export interface TeamDirectoryProps {
  /** Everyone in the directory. */
  people?: DirectoryPerson[]
  /** Leave requests. Pending ones wait on the leave tab. */
  timeOff?: TimeOffRequest[]
  /** Id of the person viewing. Shared shift hours are measured against them. */
  viewerId?: string
  /** Company name at the left of the top bar. */
  workspaceName?: string
  /** Columns by crew (grid) or a compact table (list). */
  defaultView?: ViewId
  /** Tab that opens first. */
  defaultPage?: PageId
  /** Ids pinned in the filter rail at the start. */
  defaultPinned?: string[]
  /** Opens the inspector on this person. */
  defaultSelectedId?: string | null
  /** Called when a person is chosen. */
  onPersonSelect?: (person: { id: string; name: string; team: Team }) => void
  /** Called when the invite form is saved. */
  onInvite?: (invite: { email: string; team: Team }) => void
  /** Called when someone's manager changes. */
  onManagerChange?: (personId: string, managerId: string) => void
  /** Called when a leave request is decided. */
  onTimeOffDecision?: (requestId: string, decision: 'approve' | 'decline') => void
}

const pageSize = 8
const teamIcon: Record<Team, ReactNode> = {
  'Rail crew': <Hammer size={14} />,
  'Wiring crew': <Zap size={14} />,
  'Site visits': <Compass size={14} />,
  Dispatch: <Truck size={14} />,
}
const presenceText: Record<Presence, string> = { available: 'Available', busy: 'Busy', out: 'Away' }
const viewOptions = [{ value: 'grid', label: 'By crew' }, { value: 'list', label: 'Table' }]
const statuses: { value: Presence | 'all'; label: string }[] = [
  { value: 'all', label: 'Everyone' },
  { value: 'available', label: 'Available' },
  { value: 'busy', label: 'Busy' },
  { value: 'out', label: 'Away' },
]
const tabs: { id: PageId; label: string; icon: ReactNode }[] = [
  { id: 'people', label: 'Roster', icon: <Users size={14} aria-hidden="true" /> },
  { id: 'org', label: 'Reporting lines', icon: <Network size={14} aria-hidden="true" /> },
  { id: 'timeoff', label: 'Leave', icon: <CalendarDays size={14} aria-hidden="true" /> },
]

const statusLabel = (p: DirectoryPerson) => (p.presence === 'available' ? 'Available' : `${presenceText[p.presence]} until ${p.until ?? ''}`.trim())

function Status({ person }: { person: DirectoryPerson }) {
  return <span className={`${styles.status} ${styles[person.presence]}`}>{statusLabel(person)}</span>
}

/** Everyone below a person in the reporting tree, used to stop a manager loop. */
function descendants(people: DirectoryPerson[], managers: Record<string, string | null>, id: string): Set<string> {
  const found = new Set<string>()
  const walk = (parent: string) => {
    for (const p of people) if (managers[p.id] === parent && !found.has(p.id)) { found.add(p.id); walk(p.id) }
  }
  walk(id)
  return found
}

/** Crew directory for a solar installer. A top bar with tabs sits over a filter rail, a roster laid out by crew or as a compact table, a foldable outline of reporting lines and a split leave queue. The inspector opens in the right column and Invite floats in the corner. */
export function TeamDirectory({
  people = directoryPeople,
  timeOff = directoryTimeOff,
  viewerId = 'yasmin-oduya',
  workspaceName = 'Lumenfield',
  defaultView = 'grid',
  defaultPage = 'people',
  defaultPinned = ['cosima-ashdown', 'inez-barrowman'],
  defaultSelectedId = null,
  onPersonSelect,
  onInvite,
  onManagerChange,
  onTimeOffDecision,
}: TeamDirectoryProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const searchRef = useRef<HTMLInputElement>(null)
  const opener = useRef<HTMLElement | null>(null)
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({})
  const [page, setPage] = useState<PageId>(defaultPage)
  const [view, setView] = useState<ViewId>(defaultView)
  const [team, setTeam] = useState<Team | 'all'>('all')
  const [office, setOffice] = useState<Office | 'all'>('all')
  const [status, setStatus] = useState<Presence | 'all'>('all')
  const [query, setQuery] = useState('')
  const [index, setIndex] = useState(0)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [pinned, setPinned] = useState<string[]>(defaultPinned)
  const [selected, setSelected] = useState<string | null>(defaultSelectedId)
  const [panelOpen, setPanelOpen] = useState(defaultSelectedId !== null)
  const [managers, setManagers] = useState<Record<string, string | null>>(() => Object.fromEntries(people.map((p) => [p.id, p.manager])))
  const [folded, setFolded] = useState<string[]>([])
  const [requests, setRequests] = useState(timeOff)
  const [inviteOpen, setInviteOpen] = useState(false)
  const [invites, setInvites] = useState<{ email: string; team: Team }[]>([])
  const [notice, setNotice] = useState<{ text: string; undo?: () => void } | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  const viewer = people.find((p) => p.id === viewerId) ?? people[0]
  const byId = useMemo(() => new Map(people.map((p) => [p.id, p])), [people])
  const person = selected ? byId.get(selected) ?? null : null

  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      const el = event.target as HTMLElement | null
      if (event.key === '/' && el && !/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) && !el.isContentEditable) {
        if (searchRef.current) { event.preventDefault(); setPage('people'); setFiltersOpen(true); searchRef.current.focus() }
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  const filtered = people.filter((p) =>
    (team === 'all' || p.team === team) &&
    (office === 'all' || p.office === office) &&
    (status === 'all' || p.presence === status) &&
    `${p.name} ${p.role} ${p.team}`.toLowerCase().includes(query.trim().toLowerCase()),
  )
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize))
  const at = Math.min(index, pages - 1)
  const shown = filtered.slice(at * pageSize, at * pageSize + pageSize)
  const pending = requests.filter((r) => r.status === 'pending').length
  const narrowed = team !== 'all' || office !== 'all' || status !== 'all' || query.trim() !== ''

  const reset = () => setIndex(0)
  const clearFilters = () => { setTeam('all'); setOffice('all'); setStatus('all'); setQuery(''); reset() }
  const open = (id: string, trigger?: HTMLElement | null) => {
    const p = byId.get(id)
    if (!p) return
    opener.current = trigger ?? (document.activeElement as HTMLElement | null)
    setSelected(id)
    setPanelOpen(true)
    setMessage(null)
    onPersonSelect?.({ id: p.id, name: p.name, team: p.team })
  }
  const close = () => {
    setPanelOpen(false)
    window.requestAnimationFrame(() => opener.current?.focus())
  }
  const togglePin = (id: string) => setPinned((now) => (now.includes(id) ? now.filter((x) => x !== id) : [...now, id]))
  const toggleFold = (id: string) => setFolded((now) => (now.includes(id) ? now.filter((x) => x !== id) : [...now, id]))

  const setManager = (id: string, managerId: string) => {
    const previous = managers[id] ?? null
    if (previous === managerId) return
    setManagers((now) => ({ ...now, [id]: managerId }))
    onManagerChange?.(id, managerId)
    const name = byId.get(id)?.name ?? ''
    setNotice({
      text: `${name} now reports to ${byId.get(managerId)?.name ?? ''}.`,
      undo: () => { setManagers((now) => ({ ...now, [id]: previous })); setNotice({ text: `${name} reports to the previous manager again.` }) },
    })
  }

  const decide = (request: TimeOffRequest, decision: 'approve' | 'decline') => {
    setRequests((now) => now.map((r) => (r.id === request.id ? { ...r, status: decision === 'approve' ? 'approved' : 'declined' } : r)))
    onTimeOffDecision?.(request.id, decision)
    const name = byId.get(request.personId)?.name ?? ''
    setNotice({
      text: `Leave ${decision === 'approve' ? 'approved' : 'declined'} for ${name}.`,
      undo: () => { setRequests((now) => now.map((r) => (r.id === request.id ? { ...r, status: 'pending' } : r))); setNotice({ text: `${name} is waiting for a decision again.` }) },
    })
  }

  const copyEmail = (p: DirectoryPerson) => {
    void navigator.clipboard?.writeText(p.email).catch(() => undefined)
    setNotice({ text: `Copied ${p.email}.` })
  }

  const onTabKey = (event: KeyboardEvent<HTMLButtonElement>, current: number) => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
    const edge = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : null
    if (!step && edge === null) return
    event.preventDefault()
    const next = tabs[edge ?? (current + step + tabs.length) % tabs.length]
    setPage(next.id)
    tabRefs.current[next.id]?.focus()
  }

  const roots = people.filter((p) => !managers[p.id])
  const collapse = reduced ? transitions.instant : transitions.collapse

  const renderNode = (p: DirectoryPerson): ReactNode => {
    const kids = people.filter((c) => managers[c.id] === p.id)
    const closed = folded.includes(p.id)
    return (
      <li key={p.id} className={styles.node}>
        <div className={styles.nodeRow}>
          {kids.length ? (
            <button
              type="button"
              className={styles.pageButton}
              aria-expanded={!closed}
              aria-label={`${closed ? 'Show' : 'Hide'} reports of ${p.name}`}
              onClick={() => toggleFold(p.id)}
            >
              <ChevronRight size={14} aria-hidden="true" className={closed ? styles.foldIcon : `${styles.foldIcon} ${styles.foldOpen}`} />
            </button>
          ) : <span className={styles.foldSpacer} aria-hidden="true" />}
          <button type="button" className={styles.nodeButton} aria-current={selected === p.id && panelOpen ? 'true' : undefined} onClick={(e) => open(p.id, e.currentTarget)}>
            <img className={styles.nodeAvatar} src={v2Avatar(p.name)} alt="" width={28} height={28} />
            <span className={styles.nodeCopy}><span className={styles.name}>{p.name}</span><span className={styles.role}>{p.role}</span></span>
            {kids.length ? <span className={styles.count}>{kids.length} {kids.length === 1 ? 'report' : 'reports'}</span> : null}
          </button>
        </div>
        <AnimatePresence initial={false}>
          {kids.length && !closed ? (
            <motion.ul
              key="kids"
              className={styles.tree}
              initial={reduced ? false : { height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={reduced ? { opacity: 0, transition: transitions.instant } : { height: 0, opacity: 0 }}
              transition={collapse}
            >
              {kids.map(renderNode)}
            </motion.ul>
          ) : null}
        </AnimatePresence>
      </li>
    )
  }

  const renderRequest = (r: TimeOffRequest): ReactNode => {
    const p = byId.get(r.personId)
    if (!p) return null
    return (
      <motion.li
        key={r.id}
        className={styles.request}
        layout={reduced ? false : 'position'}
        initial={reduced ? false : { opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0 }}
        transition={reduced ? transitions.instant : transitions.layout}
      >
        <img className={styles.nodeAvatar} src={v2Avatar(p.name)} alt="" width={28} height={28} />
        <span className={styles.nodeCopy}><span className={styles.name}>{p.name}</span><span className={styles.role}>{p.role}</span></span>
        <span className={styles.dates}>{r.dates}<span className={styles.muted}>{r.days} {r.days === 1 ? 'working day' : 'working days'}</span></span>
        {r.status === 'pending' ? (
          <span className={styles.row}>
            <Button size="sm" onClick={() => decide(r, 'approve')} aria-label={`Approve leave for ${p.name}`}>Approve</Button>
            <Button size="sm" variant="secondary" onClick={() => decide(r, 'decline')} aria-label={`Decline leave for ${p.name}`}>Decline</Button>
          </span>
        ) : <span className={`${styles.status} ${r.status === 'approved' ? styles.available : styles.busy}`}>{r.status === 'approved' ? 'Approved' : 'Declined'}</span>}
      </motion.li>
    )
  }

  const renderEntry = (p: DirectoryPerson): ReactNode => (
    <motion.li
      key={p.id}
      className={styles.entry}
      layout={reduced ? false : 'position'}
      initial={reduced ? false : { opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={reduced ? transitions.instant : transitions.layout}
    >
      <button type="button" className={styles.entryButton} data-presence={p.presence} aria-current={selected === p.id && panelOpen ? 'true' : undefined} onClick={(e) => open(p.id, e.currentTarget)}>
        <img className={styles.entryAvatar} src={v2Avatar(p.name)} alt="" width={28} height={28} />
        <span className={styles.nodeCopy}>
          <span className={styles.name}>{p.name}{pinned.includes(p.id) ? <Star size={12} aria-hidden="true" className={styles.star} /> : null}</span>
          <span className={styles.role}>{p.role}</span>
          <span className={styles.local}><Sun size={12} aria-hidden="true" />{p.city ?? p.office} {clock(p.offset)}</span>
          <span className={styles.statusLine}>{statusLabel(p)}</span>
        </span>
      </button>
    </motion.li>
  )

  const blocked = person ? descendants(people, managers, person.id) : new Set<string>()
  const reports = person ? people.filter((p) => managers[p.id] === person.id) : []
  const docked = panelOpen && person !== null
  const waiting = requests.filter((r) => r.status === 'pending')
  const decided = requests.filter((r) => r.status !== 'pending')
  const countFor = (match: (p: DirectoryPerson) => boolean) => people.filter(match).length
  const railId = `${uid}-rail`

  return (
    <div className={styles.root} data-house>
      <header className={styles.bar}>
        <span className={styles.brand}><span className={styles.mark} aria-hidden="true" />{workspaceName}</span>
        <div className={styles.tabs} role="tablist" aria-label="Crew directory sections">
          {tabs.map((t, i) => (
            <button
              key={t.id}
              ref={(el) => { tabRefs.current[t.id] = el }}
              type="button"
              role="tab"
              id={`${uid}-tab-${t.id}`}
              aria-selected={page === t.id}
              aria-controls={`${uid}-panel`}
              tabIndex={page === t.id ? 0 : -1}
              className={styles.tab}
              onClick={() => setPage(t.id)}
              onKeyDown={(e) => onTabKey(e, i)}
            >
              {t.icon}
              {t.label}
              {t.id === 'timeoff' && pending ? <span className={styles.badge}>{pending}</span> : null}
            </button>
          ))}
        </div>
        <span className={styles.grow} />
        <img className={styles.viewer} src={v2Avatar(viewer.name)} alt="" width={24} height={24} title={`Signed in as ${viewer.name}`} />
      </header>

      <div className={styles.live} role="status" aria-live="polite">
        {notice ? (
          <span className={styles.toast}>
            {notice.text}
            {notice.undo ? <button type="button" className={styles.link} onClick={notice.undo}>Undo</button> : null}
            <button type="button" className={styles.link} aria-label="Dismiss" onClick={() => setNotice(null)}><X size={12} aria-hidden="true" /></button>
          </span>
        ) : null}
      </div>

      <div className={styles.body} data-docked={docked || undefined} data-page={page}>
        {page === 'people' ? (
          <div className={styles.rail}>
            <button type="button" className={styles.filterToggle} aria-expanded={filtersOpen} aria-controls={railId} onClick={() => setFiltersOpen((v) => !v)}>
              <ListFilter size={14} aria-hidden="true" />Filters{narrowed ? ' (on)' : ''}
            </button>
            <div id={railId} className={styles.railBody} data-open={filtersOpen || undefined}>
              <label className={styles.search}>
                <Search size={14} aria-hidden="true" />
                <input
                  ref={searchRef}
                  type="search"
                  placeholder="Name or role"
                  aria-label="Find a crew member"
                  aria-keyshortcuts="/"
                  value={query}
                  onChange={(e) => { setQuery(e.target.value); reset() }}
                  onKeyDown={(e) => { if (e.key === 'Escape') { setQuery(''); reset() } }}
                />
                <kbd className={styles.kbd} aria-hidden="true">/</kbd>
              </label>

              <fieldset className={styles.group}>
                <legend className={styles.legendTitle}>Status</legend>
                <div className={styles.chips}>
                  {statuses.map((s) => (
                    <button key={s.value} type="button" className={styles.chip} aria-pressed={status === s.value} onClick={() => { setStatus(s.value); reset() }}>
                      {s.label}<span className={styles.chipCount}>{s.value === 'all' ? people.length : countFor((p) => p.presence === s.value)}</span>
                    </button>
                  ))}
                </div>
              </fieldset>

              <fieldset className={styles.group}>
                <legend className={styles.legendTitle}>Crew</legend>
                <div className={styles.chips}>
                  {departments.map((d) => (
                    <button key={d} type="button" className={styles.chip} aria-pressed={team === d} onClick={() => { setTeam(team === d ? 'all' : d); reset() }}>
                      {teamIcon[d]}{d}<span className={styles.chipCount}>{countFor((p) => p.team === d)}</span>
                    </button>
                  ))}
                </div>
              </fieldset>

              <fieldset className={styles.group}>
                <legend className={styles.legendTitle}>Yard, local time</legend>
                <div className={styles.chips}>
                  {offices.map((o) => (
                    <button key={o} type="button" className={styles.chip} aria-pressed={office === o} onClick={() => { setOffice(office === o ? 'all' : o); reset() }}>
                      {o}<span className={styles.chipCount}>{clock(officeOffset[o])}</span>
                    </button>
                  ))}
                </div>
              </fieldset>

              {pinned.length ? (
                <div className={styles.group}>
                  <p className={styles.legendTitle}>Pinned</p>
                  <ul className={styles.pins} aria-label="Pinned people">
                    {pinned.flatMap((id) => {
                      const p = byId.get(id)
                      return p ? [(
                        <li key={id}>
                          <button type="button" className={styles.pin} onClick={(e) => open(id, e.currentTarget)}>
                            <img className={styles.dotAvatar} src={v2Avatar(p.name)} alt="" width={20} height={20} />{p.name}
                          </button>
                        </li>
                      )] : []
                    })}
                  </ul>
                </div>
              ) : null}

              {narrowed ? <button type="button" className={styles.link} onClick={clearFilters}>Clear filters</button> : null}
            </div>
          </div>
        ) : null}

        <div className={styles.main} role="tabpanel" id={`${uid}-panel`} aria-labelledby={`${uid}-tab-${page}`}>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={page}
              className={styles.pageInner}
              initial={reduced ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduced ? { opacity: 0, transition: transitions.instant } : { opacity: 0, transition: transitions.exit }}
              transition={reduced ? transitions.instant : transitions.enter}
            >
              {page === 'people' ? (
                <section className={styles.roster} aria-label="Crew">
                  <div className={styles.rosterHead}>
                    <h2 className={styles.rosterTitle}>Roster</h2>
                    <span className={styles.muted} aria-live="polite">{filtered.length === people.length ? `${filtered.length} people` : `${filtered.length} of ${people.length} people`}</span>
                    <span className={styles.grow} />
                    {invites.length ? <span className={styles.muted}>{invites.length} {invites.length === 1 ? 'invite' : 'invites'} waiting</span> : null}
                    <SegmentedControl label="Layout" options={viewOptions} value={view} onValueChange={(v) => setView(v as ViewId)} />
                  </div>

                  {filtered.length === 0 ? (
                    <p className={styles.empty}>Nobody matches these filters.</p>
                  ) : view === 'grid' ? (
                    <div className={styles.columns}>
                      {departments.filter((d) => filtered.some((p) => p.team === d)).map((d) => {
                        const group = filtered.filter((p) => p.team === d)
                        return (
                          <section key={d} className={styles.column} aria-label={`${d}, ${group.length}`}>
                            <h3 className={styles.columnHead}>{teamIcon[d]}{d}<span className={styles.muted}>{group.length}</span></h3>
                            <ul className={styles.entries}>{group.map(renderEntry)}</ul>
                          </section>
                        )
                      })}
                    </div>
                  ) : (
                    <>
                      <table className={styles.table}>
                        <thead><tr><th scope="col">Name</th><th scope="col">Crew</th><th scope="col">Local time</th><th scope="col">Status</th></tr></thead>
                        <tbody>
                          {shown.map((p) => (
                            <tr key={p.id}>
                              <th scope="row">
                                <button type="button" className={styles.rowButton} onClick={(e) => open(p.id, e.currentTarget)}>
                                  <img className={styles.nodeAvatar} src={v2Avatar(p.name)} alt="" width={28} height={28} />
                                  <span className={styles.nodeCopy}><span className={styles.name}>{p.name}</span><span className={styles.role}>{p.role}</span></span>
                                </button>
                              </th>
                              <td>{p.team}</td>
                              <td className={styles.num}>{p.city ?? p.office} {clock(p.offset)}</td>
                              <td><Status person={p} /></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      <div className={styles.pager}>
                        <span className={styles.muted}>{`Rows ${at * pageSize + 1} to ${at * pageSize + shown.length} of ${filtered.length}`}</span>
                        <button type="button" className={styles.pageButton} aria-label="Previous page" disabled={at === 0} onClick={() => setIndex(at - 1)}><ChevronLeft size={14} aria-hidden="true" /></button>
                        <button type="button" className={styles.pageButton} aria-label="Next page" disabled={at >= pages - 1} onClick={() => setIndex(at + 1)}><ChevronRight size={14} aria-hidden="true" /></button>
                      </div>
                    </>
                  )}
                </section>
              ) : null}

              {page === 'org' ? (
                <section className={styles.roster} aria-label="Reporting lines">
                  <div className={styles.rosterHead}><h2 className={styles.rosterTitle}>Reporting lines</h2></div>
                  <ul className={`${styles.tree} ${styles.rootTree}`} aria-label="Reporting lines">{roots.map(renderNode)}</ul>
                </section>
              ) : null}

              {page === 'timeoff' ? (
                <div className={styles.leave}>
                  <section className={styles.group} aria-label="Waiting for a decision">
                    <h2 className={styles.groupTitle}>Waiting for a decision <span className={styles.muted}>{waiting.length}</span></h2>
                    <ul className={styles.requests} aria-label="Waiting requests">
                      <AnimatePresence initial={false}>{waiting.map(renderRequest)}</AnimatePresence>
                    </ul>
                    {waiting.length === 0 ? <p className={styles.empty}>Nothing is waiting.</p> : null}
                  </section>
                  <section className={styles.group} aria-label="Already decided">
                    <h2 className={styles.groupTitle}>Already decided <span className={styles.muted}>{decided.length}</span></h2>
                    <ul className={styles.requests} aria-label="Decided requests">
                      <AnimatePresence initial={false}>{decided.map(renderRequest)}</AnimatePresence>
                    </ul>
                    {decided.length === 0 ? <p className={styles.empty}>No decisions yet.</p> : null}
                  </section>
                </div>
              ) : null}
            </motion.div>
          </AnimatePresence>
        </div>

        <AnimatePresence initial={false}>
          {docked && person ? (
            <motion.aside
              key="profile"
              className={styles.profile}
              aria-label={`Inspector for ${person.name}`}
              initial={reduced ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduced ? { opacity: 0, transition: transitions.instant } : { opacity: 0, y: 12, transition: transitions.exit }}
              transition={reduced ? transitions.instant : transitions.layout}
              onKeyDown={(e) => { if (e.key === 'Escape') close() }}
            >
              <div className={styles.profileBand}>
                <h2 className={styles.profileKicker}>Inspector</h2>
                <button type="button" className={styles.pageButton} aria-label="Close inspector" autoFocus onClick={close}><X size={14} aria-hidden="true" /></button>
              </div>
              <div className={styles.profileBody}>
                <div className={styles.profileHead}>
                  <img className={styles.profileAvatar} src={v2Avatar(person.name, 192)} alt="" width={48} height={48} />
                  <div className={styles.nodeCopy}>
                    <p className={styles.profileName}>{person.name}</p>
                    <span className={styles.role}>{person.role}</span>
                  </div>
                </div>
                <Status person={person} />
                <dl className={styles.facts}>
                  <dt>Crew</dt><dd>{person.team}</dd>
                  <dt>Yard</dt><dd>{person.city ?? person.office}, {clock(person.offset)} local</dd>
                  <dt><label htmlFor={`${uid}-manager`}>Reports to</label></dt>
                  <dd>
                    <select id={`${uid}-manager`} className={styles.select} value={managers[person.id] ?? ''} disabled={managers[person.id] === null} onChange={(e) => setManager(person.id, e.target.value)}>
                      {managers[person.id] === null ? <option value="">No one</option> : null}
                      {people.filter((p) => p.id !== person.id && !blocked.has(p.id)).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </select>
                  </dd>
                  <dt>Email</dt>
                  <dd className={styles.email}>
                    <span>{person.email}</span>
                    <button type="button" className={styles.pageButton} aria-label={`Copy ${person.email}`} onClick={() => copyEmail(person)}><Copy size={14} aria-hidden="true" /></button>
                  </dd>
                </dl>
                <p className={styles.bio}>{person.bio}</p>
                <div>
                  <p className={styles.label}>Shared shift hours: {overlapHours(person, viewer)} with you</p>
                  <div className={styles.hours} role="img" aria-label={`${person.name} works ${person.start}:00 to ${person.end}:00 local time. ${overlapHours(person, viewer)} hours overlap with ${viewer.name}.`}>
                    {Array.from({ length: 24 }, (_, i) => {
                      const utc = i - viewer.offset
                      const mine = utc >= viewer.start - viewer.offset && utc < viewer.end - viewer.offset
                      const theirs = utc >= person.start - person.offset && utc < person.end - person.offset
                      return <span key={i} className={mine && theirs ? styles.overlap : theirs ? styles.work : styles.off} />
                    })}
                  </div>
                  <p className={styles.legend} aria-hidden="true">
                    <span className={styles.keyOverlap} />Shared
                    <span className={styles.keyWork} />Their shift
                    <span className={styles.keyOff} />Off
                  </p>
                </div>
                {person.skills.length ? <ul className={styles.skills} aria-label="Skills">{person.skills.map((s) => <li key={s}>{s}</li>)}</ul> : null}
                {reports.length ? (
                  <div>
                    <p className={styles.label}>Direct reports</p>
                    <ul className={styles.reports}>{reports.map((r) => <li key={r.id}><button type="button" className={styles.link} onClick={(e) => open(r.id, e.currentTarget)}>{r.name}</button></li>)}</ul>
                  </div>
                ) : null}
                <div className={styles.row}>
                  <Button size="sm" variant="secondary" aria-pressed={pinned.includes(person.id)} onClick={() => togglePin(person.id)}>{pinned.includes(person.id) ? 'Unpin' : 'Pin'}</Button>
                  <Button size="sm" onClick={() => setMessage(message === null ? '' : null)} aria-expanded={message !== null}>Message</Button>
                </div>
                <AnimatePresence initial={false}>
                  {message !== null ? (
                    <motion.form
                      key="message"
                      className={styles.compose}
                      initial={reduced ? false : { height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={reduced ? { opacity: 0, transition: transitions.instant } : { height: 0, opacity: 0 }}
                      transition={collapse}
                      onSubmit={(e) => { e.preventDefault(); if (!message.trim()) return; setNotice({ text: `Note for ${person.name} saved. Nothing was sent.` }); setMessage(null) }}
                    >
                      <textarea className={styles.input} aria-label={`Message to ${person.name}`} rows={2} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Write a short note" />
                      <Button type="submit" size="sm" disabled={!message.trim()}>Send</Button>
                    </motion.form>
                  ) : null}
                </AnimatePresence>
              </div>
            </motion.aside>
          ) : null}
        </AnimatePresence>
      </div>

      <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
        <DialogTrigger asChild>
          <Button className={styles.fab} aria-label="Invite someone"><Plus size={16} aria-hidden="true" />Invite</Button>
        </DialogTrigger>
        <DialogContent data-house title="Add someone to a crew" description="Sample only. No email goes out.">
          <form
            className={styles.invite}
            onSubmit={(e) => {
              e.preventDefault()
              const data = new FormData(e.currentTarget)
              const email = String(data.get('email') ?? '').trim()
              const chosen = String(data.get('team') ?? 'Rail crew') as Team
              if (!email) return
              setInvites((now) => [...now, { email, team: chosen }])
              onInvite?.({ email, team: chosen })
              setNotice({ text: `${email} is on the invite list. No message was sent.` })
              setInviteOpen(false)
            }}
          >
            <label className={styles.field}>Work email<input className={styles.input} name="email" type="email" required placeholder="name@lumenfield.example" /></label>
            <label className={styles.field}>Crew
              <select className={styles.select} name="team" defaultValue="Rail crew">{departments.map((d) => <option key={d}>{d}</option>)}</select>
            </label>
            <div className={styles.row}>
              <Button type="submit" size="sm">Save invite</Button>
              <DialogClose asChild><Button type="button" size="sm" variant="ghost">Cancel</Button></DialogClose>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
