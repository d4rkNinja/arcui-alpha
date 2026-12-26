'use client'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import {
  Building2,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Code2,
  Copy,
  Globe,
  Megaphone,
  Network,
  PanelRight,
  Palette,
  Pin,
  Search,
  Settings2,
  Star,
  Sun,
  UserPlus,
  Users,
  X,
} from 'lucide-react'
import { Button } from '../components/actions/button/button'
import SegmentedControl from '../components/inputs/segmented-control/segmented-control'
import { Dialog, DialogClose, DialogContent, DialogTrigger } from '../components/overlays/dialog/dialog'
import { useReducedMotion } from '../hooks/use-reduced-motion'
import { transitions } from '../design-system/motion/presets'
import { v2Avatar } from '../utilities/arc/v2-avatars'
import { AppFrame, FrameMark } from './team-directory-shell'
import type { FrameSection } from './team-directory-shell'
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
  /** Time off requests. Pending ones wait on the Time off page. */
  timeOff?: TimeOffRequest[]
  /** Id of the person viewing. Working hour overlap is measured against them. */
  viewerId?: string
  /** Workspace name in the sidebar. */
  workspaceName?: string
  /** Cards or table. */
  defaultView?: ViewId
  /** Page that opens first. */
  defaultPage?: PageId
  /** Ids pinned in the sidebar at the start. */
  defaultPinned?: string[]
  /** Opens the profile panel on this person. */
  defaultSelectedId?: string | null
  /** Called when a person is chosen. */
  onPersonSelect?: (person: { id: string; name: string; team: Team }) => void
  /** Called when the invite form is sent. */
  onInvite?: (invite: { email: string; team: Team }) => void
  /** Called when someone's manager changes. */
  onManagerChange?: (personId: string, managerId: string) => void
  /** Called when a time off request is decided. */
  onTimeOffDecision?: (requestId: string, decision: 'approve' | 'decline') => void
}

const pageSize = 6
const teamIcon: Record<Team, ReactNode> = {
  Engineering: <Code2 size={14} />,
  Design: <Palette size={14} />,
  'Go-to-market': <Megaphone size={14} />,
  Operations: <Building2 size={14} />,
}
const presenceText: Record<Presence, string> = { available: 'Available', busy: 'Busy', out: 'Out' }
const viewOptions = [{ value: 'grid', label: 'Grid' }, { value: 'list', label: 'List' }]

const statusLabel = (p: DirectoryPerson) => (p.presence === 'available' ? 'Available' : `${presenceText[p.presence]} until ${p.until ?? ''}`.trim())

function Status({ person }: { person: DirectoryPerson }) {
  return <span className={`${styles.status} ${styles[person.presence]}`}>{statusLabel(person)}</span>
}

/** Descendants of a person in the reporting tree, used to stop a manager loop. */
function descendants(people: DirectoryPerson[], managers: Record<string, string | null>, id: string): Set<string> {
  const found = new Set<string>()
  const walk = (parent: string) => {
    for (const p of people) if (managers[p.id] === parent && !found.has(p.id)) { found.add(p.id); walk(p.id) }
  }
  walk(id)
  return found
}

/** People by office and team as cards or a table, an org chart you can re-parent, time off approvals and a profile panel. */
export function TeamDirectory({
  people = directoryPeople,
  timeOff = directoryTimeOff,
  viewerId = 'diane-foster',
  workspaceName = 'Saltmarsh',
  defaultView = 'grid',
  defaultPage = 'people',
  defaultPinned = ['nathan-cole', 'jasmine-brooks'],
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
  const [page, setPage] = useState<PageId>(defaultPage)
  const [view, setView] = useState<ViewId>(defaultView)
  const [team, setTeam] = useState<Team | 'all'>('all')
  const [office, setOffice] = useState<Office | 'all'>('all')
  const [status, setStatus] = useState<Presence | 'all'>('all')
  const [query, setQuery] = useState('')
  const [index, setIndex] = useState(0)
  const [pinned, setPinned] = useState<string[]>(defaultPinned)
  const [selected, setSelected] = useState<string | null>(defaultSelectedId)
  const [panelOpen, setPanelOpen] = useState(defaultSelectedId !== null)
  const [managers, setManagers] = useState<Record<string, string | null>>(() => Object.fromEntries(people.map((p) => [p.id, p.manager])))
  const [requests, setRequests] = useState(timeOff)
  const [inviteOpen, setInviteOpen] = useState(false)
  const [invites, setInvites] = useState<{ email: string; team: Team }[]>([])
  const [notice, setNotice] = useState<{ text: string; undo?: () => void } | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  const viewer = people.find((p) => p.id === viewerId) ?? people[0]
  const byId = useMemo(() => new Map(people.map((p) => [p.id, p])), [people])
  const person = selected ? byId.get(selected) ?? null : null

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const el = event.target as HTMLElement | null
      if (event.key === '/' && el && !/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) && !el.isContentEditable) {
        if (searchRef.current) { event.preventDefault(); searchRef.current.focus() }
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

  const reset = () => setIndex(0)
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

  const setManager = (id: string, managerId: string) => {
    const previous = managers[id] ?? null
    if (previous === managerId) return
    setManagers((now) => ({ ...now, [id]: managerId }))
    onManagerChange?.(id, managerId)
    const name = byId.get(id)?.name ?? ''
    setNotice({
      text: `${name} now reports to ${byId.get(managerId)?.name ?? ''}.`,
      undo: () => { setManagers((now) => ({ ...now, [id]: previous })); setNotice({ text: `Reporting line restored for ${name}.` }) },
    })
  }

  const decide = (request: TimeOffRequest, decision: 'approve' | 'decline') => {
    setRequests((now) => now.map((r) => (r.id === request.id ? { ...r, status: decision === 'approve' ? 'approved' : 'declined' } : r)))
    onTimeOffDecision?.(request.id, decision)
    const name = byId.get(request.personId)?.name ?? ''
    setNotice({
      text: `${decision === 'approve' ? 'Approved' : 'Declined'} time off for ${name}.`,
      undo: () => { setRequests((now) => now.map((r) => (r.id === request.id ? { ...r, status: 'pending' } : r))); setNotice({ text: `Request from ${name} is pending again.` }) },
    })
  }

  const copyEmail = (p: DirectoryPerson) => {
    void navigator.clipboard?.writeText(p.email).catch(() => undefined)
    setNotice({ text: `Copied ${p.email}.` })
  }

  const sections: FrameSection[] = [
    {
      id: 'main',
      items: [
        { id: 'people', label: 'People', icon: <Users size={14} />, trailing: people.length, active: page === 'people' && team === 'all' && office === 'all', onSelect: () => { setPage('people'); setTeam('all'); setOffice('all'); reset() } },
        { id: 'org', label: 'Org chart', icon: <Network size={14} />, active: page === 'org', onSelect: () => setPage('org') },
        { id: 'timeoff', label: 'Time off', icon: <CalendarDays size={14} />, trailing: pending || undefined, active: page === 'timeoff', onSelect: () => setPage('timeoff') },
      ],
    },
    {
      id: 'pinned',
      label: 'Pinned',
      icon: <Pin size={12} />,
      items: pinned.flatMap((id) => {
        const p = byId.get(id)
        return p ? [{ id, label: p.name, icon: <img className={styles.dotAvatar} src={v2Avatar(p.name)} alt="" width={14} height={14} />, onSelect: () => { setPage('people'); open(id) } }] : []
      }),
    },
    {
      id: 'departments',
      label: 'Departments',
      icon: <Settings2 size={12} />,
      items: departments.map((d) => ({
        id: d, label: d, icon: teamIcon[d], trailing: people.filter((p) => p.team === d).length,
        active: page === 'people' && team === d,
        onSelect: () => { setPage('people'); setTeam(team === d ? 'all' : d); reset() },
      })),
    },
    {
      id: 'offices',
      label: 'Offices',
      icon: <Globe size={12} />,
      items: offices.map((o) => ({
        id: o, label: o, icon: <Sun size={14} />, trailing: clock(officeOffset[o]),
        active: page === 'people' && office === o,
        onSelect: () => { setPage('people'); setOffice(office === o ? 'all' : o); reset() },
      })),
    },
  ]

  const title = page === 'people' ? 'Team directory' : page === 'org' ? 'Org chart' : 'Time off'
  const roots = people.filter((p) => !managers[p.id])

  const renderNode = (p: DirectoryPerson): ReactNode => {
    const kids = people.filter((c) => managers[c.id] === p.id)
    return (
      <li key={p.id} className={styles.node}>
        <button type="button" className={styles.nodeButton} aria-current={selected === p.id && panelOpen ? 'true' : undefined} onClick={(e) => open(p.id, e.currentTarget)}>
          <img className={styles.nodeAvatar} src={v2Avatar(p.name)} alt="" width={28} height={28} />
          <span className={styles.nodeCopy}><span className={styles.name}>{p.name}</span><span className={styles.role}>{p.role}</span></span>
          {kids.length ? <span className={styles.count}>{kids.length}</span> : null}
        </button>
        {kids.length ? <ul className={styles.tree}>{kids.map(renderNode)}</ul> : null}
      </li>
    )
  }

  const blocked = person ? descendants(people, managers, person.id) : new Set<string>()
  const reports = person ? people.filter((p) => managers[p.id] === person.id) : []
  const slide = reduced ? { duration: 0 } : transitions.layout

  return (
    <AppFrame
      workspace={workspaceName}
      mark={<FrameMark />}
      label="Team directory"
      sections={sections}
      user={{ name: viewer.name, email: `${viewer.id.split('-')[0]}@${workspaceName.toLowerCase()}.co`, avatar: v2Avatar(viewer.name) }}
      header={
        <>
          <h2 className={styles.title}>{title}</h2>
          <span className={styles.grow} />
          {page === 'people' ? <SegmentedControl label="Layout" options={viewOptions} value={view} onValueChange={(v) => setView(v as ViewId)} /> : null}
          <button
            type="button"
            className={styles.panelToggle}
            aria-label="Profile panel"
            aria-pressed={panelOpen}
            onClick={() => { if (panelOpen) close(); else { if (!selected) open(people[0].id); else setPanelOpen(true) } }}
          >
            <PanelRight size={16} aria-hidden="true" />
          </button>
        </>
      }
    >
      <div className={styles.page}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={page}
            className={styles.pageInner}
            initial={reduced ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduced ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, transition: transitions.exit }}
            transition={reduced ? { duration: 0 } : transitions.enter}
          >
            {page === 'people' ? (
              <>
                <div className={styles.toolbar}>
                  <label className={styles.search}>
                    <Search size={14} aria-hidden="true" />
                    <input
                      ref={searchRef}
                      type="search"
                      placeholder="Find a teammate"
                      aria-label="Find a teammate"
                      aria-keyshortcuts="/"
                      value={query}
                      onChange={(e) => { setQuery(e.target.value); reset() }}
                      onKeyDown={(e) => { if (e.key === 'Escape') { setQuery(''); reset() } }}
                    />
                    <kbd className={styles.kbd} aria-hidden="true">/</kbd>
                  </label>
                  <select className={styles.select} aria-label="Team" value={team} onChange={(e) => { setTeam(e.target.value as Team | 'all'); reset() }}>
                    <option value="all">All teams</option>
                    {departments.map((d) => <option key={d} value={d}>{d}</option>)}
                  </select>
                  <select className={styles.select} aria-label="Status" value={status} onChange={(e) => { setStatus(e.target.value as Presence | 'all'); reset() }}>
                    <option value="all">All statuses</option>
                    <option value="available">Available</option>
                    <option value="busy">Busy</option>
                    <option value="out">Out</option>
                  </select>
                </div>

                {shown.length === 0 ? <p className={styles.empty}>No one matches these filters.</p> : view === 'grid' ? (
                  <ul className={styles.grid} aria-label="People">
                    {shown.map((p) => (
                      <li key={p.id}>
                        <button type="button" className={styles.card} onClick={(e) => open(p.id, e.currentTarget)}>
                          <span className={styles.cardTop}>
                            <img className={styles.cardAvatar} src={v2Avatar(p.name)} alt="" width={40} height={40} />
                            <span className={styles.cardCopy}>
                              <span className={styles.name}>{p.name}{pinned.includes(p.id) ? <Star size={12} aria-hidden="true" className={styles.star} /> : null}</span>
                              <span className={p.role.includes('manager') ? `${styles.role} ${styles.roleAccent}` : styles.role}>{p.role}</span>
                            </span>
                          </span>
                          <span className={styles.cardFoot}>
                            <span className={styles.local}><Sun size={12} aria-hidden="true" />{p.city ?? p.office} {clock(p.offset)}</span>
                            <Status person={p} />
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <table className={styles.table}>
                    <thead><tr><th scope="col">Name</th><th scope="col">Team</th><th scope="col">Local time</th><th scope="col">Status</th></tr></thead>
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
                )}

                <div className={styles.pager}>
                  <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
                    <DialogTrigger asChild>
                      <Button size="sm"><UserPlus size={14} aria-hidden="true" />Invite</Button>
                    </DialogTrigger>
                    <DialogContent title="Invite a teammate" description="Demo: no email is sent.">
                      <form
                        className={styles.invite}
                        onSubmit={(e) => {
                          e.preventDefault()
                          const data = new FormData(e.currentTarget)
                          const email = String(data.get('email') ?? '').trim()
                          const chosen = String(data.get('team') ?? 'Engineering') as Team
                          if (!email) return
                          setInvites((now) => [...now, { email, team: chosen }])
                          onInvite?.({ email, team: chosen })
                          setNotice({ text: `Invite saved for ${email}. Demo: nothing was sent.` })
                          setInviteOpen(false)
                        }}
                      >
                        <label className={styles.field}>Email<input className={styles.input} name="email" type="email" required placeholder="name@example.com" /></label>
                        <label className={styles.field}>Team
                          <select className={styles.select} name="team" defaultValue="Engineering">{departments.map((d) => <option key={d}>{d}</option>)}</select>
                        </label>
                        <div className={styles.row}>
                          <Button type="submit" size="sm">Send invite</Button>
                          <DialogClose asChild><Button type="button" size="sm" variant="ghost">Cancel</Button></DialogClose>
                        </div>
                      </form>
                    </DialogContent>
                  </Dialog>
                  {invites.length ? <span className={styles.muted}>{invites.length} pending {invites.length === 1 ? 'invite' : 'invites'}</span> : null}
                  <span className={styles.grow} />
                  <span className={styles.muted}>{filtered.length ? `${at * pageSize + 1}-${at * pageSize + shown.length} of ${filtered.length}` : '0 of 0'}</span>
                  <button type="button" className={styles.pageButton} aria-label="Previous page" disabled={at === 0} onClick={() => setIndex(at - 1)}><ChevronLeft size={14} aria-hidden="true" /></button>
                  <button type="button" className={styles.pageButton} aria-label="Next page" disabled={at >= pages - 1} onClick={() => setIndex(at + 1)}><ChevronRight size={14} aria-hidden="true" /></button>
                </div>
              </>
            ) : null}

            {page === 'org' ? (
              <ul className={`${styles.tree} ${styles.rootTree}`} aria-label="Reporting lines">{roots.map(renderNode)}</ul>
            ) : null}

            {page === 'timeoff' ? (
              <ul className={styles.requests} aria-label="Time off requests">
                <AnimatePresence initial={false}>
                  {requests.map((r) => {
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
                        transition={reduced ? { duration: 0 } : transitions.layout}
                      >
                        <img className={styles.nodeAvatar} src={v2Avatar(p.name)} alt="" width={28} height={28} />
                        <span className={styles.nodeCopy}><span className={styles.name}>{p.name}</span><span className={styles.role}>{r.dates} · {r.days} {r.days === 1 ? 'day' : 'days'}</span></span>
                        {r.status === 'pending' ? (
                          <span className={styles.row}>
                            <Button size="sm" onClick={() => decide(r, 'approve')} aria-label={`Approve time off for ${p.name}`}>Approve</Button>
                            <Button size="sm" variant="secondary" onClick={() => decide(r, 'decline')} aria-label={`Decline time off for ${p.name}`}>Decline</Button>
                          </span>
                        ) : <span className={`${styles.status} ${r.status === 'approved' ? styles.available : styles.busy}`}>{r.status === 'approved' ? 'Approved' : 'Declined'}</span>}
                      </motion.li>
                    )
                  })}
                </AnimatePresence>
              </ul>
            ) : null}
          </motion.div>
        </AnimatePresence>

        <div className={styles.live} role="status" aria-live="polite">
          {notice ? (
            <span className={styles.toast}>
              {notice.text}
              {notice.undo ? <button type="button" className={styles.link} onClick={notice.undo}>Undo</button> : null}
              <button type="button" className={styles.link} aria-label="Dismiss" onClick={() => setNotice(null)}><X size={12} aria-hidden="true" /></button>
            </span>
          ) : null}
        </div>

        <AnimatePresence initial={false}>
          {panelOpen && person ? (
            <motion.aside
              key="profile"
              className={styles.profile}
              aria-label={`Profile of ${person.name}`}
              initial={reduced ? false : { x: '100%' }}
              animate={{ x: 0 }}
              exit={reduced ? { opacity: 0, transition: { duration: 0 } } : { x: '100%' }}
              transition={slide}
              onKeyDown={(e) => { if (e.key === 'Escape') close() }}
            >
              <div className={styles.profileHead}>
                <img className={styles.profileAvatar} src={v2Avatar(person.name, 192)} alt="" width={48} height={48} />
                <div className={styles.cardCopy}>
                  <h3 className={styles.profileName}>{person.name}</h3>
                  <span className={styles.role}>{person.role}</span>
                </div>
                <button type="button" className={styles.pageButton} aria-label="Close profile" autoFocus onClick={close}><X size={14} aria-hidden="true" /></button>
              </div>
              <Status person={person} />
              <dl className={styles.facts}>
                <dt>Team</dt><dd>{person.team}</dd>
                <dt>Office</dt><dd>{person.city ?? person.office}, {clock(person.offset)} local</dd>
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
                <p className={styles.label}>Working hours · {overlapHours(person, viewer)} shared with you</p>
                <div className={styles.hours} role="img" aria-label={`${person.name} works ${person.start}:00 to ${person.end}:00 local time. ${overlapHours(person, viewer)} hours overlap with ${viewer.name}.`}>
                  {Array.from({ length: 24 }, (_, i) => {
                    const utc = i - viewer.offset
                    const mine = utc >= viewer.start - viewer.offset && utc < viewer.end - viewer.offset
                    const theirs = utc >= person.start - person.offset && utc < person.end - person.offset
                    return <span key={i} className={mine && theirs ? styles.overlap : theirs ? styles.work : styles.off} />
                  })}
                </div>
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
                    exit={reduced ? { opacity: 0, transition: { duration: 0 } } : { height: 0, opacity: 0 }}
                    transition={reduced ? { duration: 0 } : transitions.collapse}
                    onSubmit={(e) => { e.preventDefault(); if (!message.trim()) return; setNotice({ text: `Message to ${person.name} queued. Demo: nothing was sent.` }); setMessage(null) }}
                  >
                    <textarea className={styles.input} aria-label={`Message to ${person.name}`} rows={2} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Write a note" />
                    <Button type="submit" size="sm" disabled={!message.trim()}>Send</Button>
                  </motion.form>
                ) : null}
              </AnimatePresence>
            </motion.aside>
          ) : null}
        </AnimatePresence>
      </div>
    </AppFrame>
  )
}
