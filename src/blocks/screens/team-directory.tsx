'use client'
import { Skeleton } from '../../components/feedback/skeleton/skeleton'
import { Alert } from '../../components/feedback/alert/alert'
import { AnimatePresence, motion } from 'motion/react'
import { CalendarDays, Moon, Network, Sun, UserPlus, Users } from 'lucide-react'
import { useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Button, type ButtonStatus } from '../../components/actions/button/button'
import { AnimatedCounter } from '../../components/data-display/animated-counter/animated-counter'
import { Avatar } from '../../components/data-display/avatar/avatar'
import { SortableDataTable, type DataColumn } from '../../components/data-display/sortable-data-table/sortable-data-table'
import { EmptyState } from '../../components/feedback/empty-state/empty-state'
import Toast from '../../components/feedback/toast/toast'
import { Input } from '../../components/inputs/input/input'
import { SearchField } from '../../components/inputs/search-field/search-field'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { Select } from '../../components/inputs/select/select'
import { Dialog, DialogContent } from '../../components/overlays/dialog/dialog'
import { ElasticIndicator } from '../../design-system/motion/indicator'
import { enter, transitions } from '../../design-system/motion/presets'
import { iconSize } from '../../design-system/tokens/tokens'
import { useTimeout } from '../../hooks/use-timers'
import { AppShell, ShellSearch, type NavItem } from '../navigation/app-shell'
import {
  clock, isWorkingNow, localMinutes, rangeLabel, sampleOffices, samplePeople, sampleRequests, statusOf,
  type DirectoryOffice, type DirectoryPerson, type TimeOffRequest,
} from './team-directory-data'
import { descendants, OrgChart } from './team-directory-org'
import { Profile, StatusBadge } from './team-directory-profile'
import { TimeOff } from './team-directory-timeoff'
import { useReturnFocus } from '../../components/kit/kit'
import css from './team-directory.module.css'

export type { DirectoryOffice, DirectoryPerson, TimeOffRequest }

export type TeamDirectoryProps = {
  /** Company name shown above the sidebar. */
  brand?: string
  /** Everyone in the directory. Edits are kept in local state. */
  people?: DirectoryPerson[]
  /** Offices, with their hours ahead of UTC. */
  offices?: DirectoryOffice[]
  /** Time off requests, pending and approved. */
  requests?: TimeOffRequest[]
  /** The signed in person. Shared hours are drawn on their clock. */
  viewerId?: string
  /** The page shown first. */
  defaultPage?: 'people' | 'org' | 'time-off'
  /** How people are listed at first. */
  defaultLayout?: 'cards' | 'table'
  /** Called when an invite is sent. */
  onInvite?: (invite: { email: string; team: string; office: string }) => void
  /** Called when someone moves to a new manager. */
  onManagerChange?: (personId: string, managerId: string) => void
  /** Called when a time off request is approved or declined. */
  onTimeOffDecision?: (requestId: string, decision: 'approved' | 'declined') => void
  /** `loading` shows a placeholder and `error` offers a retry while the directory is fetched. */
  status?: 'ready' | 'loading' | 'error'
  /** Called when the person asks to load again after an error. */
  onRetry?: () => void
}

type Notice = { open: boolean; title: string; description?: string; undo?: () => void }

const statusOptions = [
  { value: 'all', label: 'Any status' },
  { value: 'available', label: 'Available' },
  { value: 'meeting', label: 'In a meeting' },
  { value: 'focus', label: 'Focus time' },
  { value: 'away', label: 'Away' },
  { value: 'off', label: 'Off the clock' },
]

/** Arrow keys walk the cards as a grid: sideways in order, up and down to the nearest card in the next row. */
function walkCards(event: KeyboardEvent<HTMLElement>) {
  const cards = [...event.currentTarget.querySelectorAll<HTMLElement>('[data-card]')]
  const at = cards.indexOf(document.activeElement as HTMLElement)
  if (at < 0) return
  let next: HTMLElement | undefined
  if (event.key === 'ArrowRight') next = cards[at + 1]
  else if (event.key === 'ArrowLeft') next = cards[at - 1]
  else if (event.key === 'Home') next = cards[0]
  else if (event.key === 'End') next = cards[cards.length - 1]
  else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    const here = cards[at].getBoundingClientRect()
    const down = event.key === 'ArrowDown'
    next = cards
      .map((card) => ({ card, box: card.getBoundingClientRect() }))
      .filter(({ box }) => (down ? box.top > here.top + 1 : box.top < here.top - 1))
      .sort((a, b) => Math.abs(a.box.top - here.top) - Math.abs(b.box.top - here.top) || Math.abs(a.box.left - here.left) - Math.abs(b.box.left - here.left))[0]?.card
  } else return
  event.preventDefault()
  next?.focus()
}

function InviteDialog({ open, onOpenChange, teams, offices, taken, onInvite }: {
  open: boolean
  onOpenChange: (open: boolean) => void
  teams: string[]
  offices: DirectoryOffice[]
  taken: string[]
  onInvite: (invite: { email: string; team: string; office: string }) => void
}) {
  const [email, setEmail] = useState('')
  const [team, setTeam] = useState(teams[0])
  const [office, setOffice] = useState(offices[0]?.id)
  const [error, setError] = useState('')
  const [status, setStatus] = useState<ButtonStatus>('idle')
  const later = useTimeout()
  const back = useReturnFocus()
  const close = (next: boolean) => {
    onOpenChange(next)
    if (!next) { setEmail(''); setError(''); setStatus('idle') }
  }
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (status !== 'idle') return
    const value = email.trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return setError('Enter an email address, like name@company.com.')
    if (taken.includes(value)) return setError('That address is already in the directory.')
    setStatus('loading')
    later(() => {
      setStatus('success')
      later(() => { onInvite({ email: value, team, office }); close(false) }, 700)
    }, 700)
  }
  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent title="Invite a teammate" description="Demo: the invite is added here and no email is sent." size="sm" {...back.dialog}>
        <form className={css.invite} onSubmit={submit} noValidate>
          <Input label="Work email" type="email" value={email} error={error} autoComplete="off" onChange={(e) => { setEmail(e.target.value); setError('') }} />
          <Select label="Team" value={team} onValueChange={setTeam} options={teams.map((t) => ({ value: t, label: t }))} />
          <Select label="Office" value={office} onValueChange={setOffice} options={offices.map((o) => ({ value: o.id, label: o.name }))} />
          <div className={css.inviteFoot}>
            <Button type="button" variant="ghost" onClick={() => close(false)}>Cancel</Button>
            <Button type="submit" status={status} successLabel="Invited">Send invite</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** A company directory: people by office and team, a draggable org chart, time off approvals and a profile panel. */
export function TeamDirectory({
  brand = 'Northline', people: initialPeople = samplePeople, offices = sampleOffices, requests: initialRequests = sampleRequests,
  viewerId = 'maya', defaultPage = 'people', defaultLayout = 'cards', onInvite, onManagerChange, onTimeOffDecision, status: feed = 'ready', onRetry,
}: TeamDirectoryProps) {
  const [retried, setRetried] = useState(false)
  const load = retried ? 'ready' : feed
  const [people, setPeople] = useState(initialPeople)
  const [requests, setRequests] = useState(initialRequests)
  const [page, setPage] = useState<string>(defaultPage)
  const [layout, setLayout] = useState<string>(defaultLayout)
  const [query, setQuery] = useState('')
  const [officeId, setOfficeId] = useState('all')
  const [team, setTeam] = useState('all')
  const [status, setStatus] = useState('all')
  const [selected, setSelected] = useState<string | null>(null)
  const [inviting, setInviting] = useState(false)
  const [notice, setNotice] = useState<Notice | null>(null)
  const searchRef = useRef<HTMLInputElement>(null)

  const viewer = people.find((p) => p.id === viewerId) ?? people[0]
  const officeOf = (p: DirectoryPerson) => offices.find((o) => o.id === p.office) ?? offices[0]
  const viewerOffice = officeOf(viewer)
  const teams = [...new Set(people.map((p) => p.team))]
  const say = (next: Omit<Notice, 'open'>) => setNotice({ ...next, open: true })
  const hideNotice = () => setNotice((n) => n && { ...n, open: false })

  const term = query.trim().toLowerCase()
  const shown = people.filter((p) =>
    (officeId === 'all' || p.office === officeId)
    && (team === 'all' || p.team === team)
    && (status === 'all' || statusOf(p, officeOf(p), requests).key === status)
    && (!term || [p.name, p.role, p.team, p.email].some((v) => v.toLowerCase().includes(term))))
  const filtered = Boolean(term) || officeId !== 'all' || team !== 'all' || status !== 'all'
  const clear = () => { setQuery(''); setOfficeId('all'); setTeam('all'); setStatus('all') }

  const move = (personId: string, managerId: string) => {
    const who = people.find((p) => p.id === personId)
    const manager = people.find((p) => p.id === managerId)
    if (!who || !manager || who.managerId === null || who.managerId === managerId || personId === managerId || descendants(people, personId).includes(managerId)) return
    const before = { managerId: who.managerId, team: who.team }
    const team = manager.managerId === null ? who.team : manager.team
    const set = (patch: { managerId: string | null; team: string }) => setPeople((all) => all.map((p) => (p.id === personId ? { ...p, ...patch } : p)))
    set({ managerId, team })
    onManagerChange?.(personId, managerId)
    say({
      title: `${who.name} now reports to ${manager.name}`,
      description: team !== before.team ? `Moved to ${team}.` : undefined,
      undo: () => { set(before); onManagerChange?.(personId, before.managerId!) },
    })
  }

  const decide = (request: TimeOffRequest, state: 'approved' | 'declined') => {
    const set = (next: TimeOffRequest['state']) => setRequests((all) => all.map((r) => (r.id === request.id ? { ...r, state: next } : r)))
    set(state)
    onTimeOffDecision?.(request.id, state)
    const name = people.find((p) => p.id === request.personId)?.name
    say({ title: `${state === 'approved' ? 'Approved' : 'Declined'} ${name}'s ${request.kind.toLowerCase()}`, description: rangeLabel(request.from, request.to), undo: () => set('pending') })
  }

  const invite = (next: { email: string; team: string; office: string }) => {
    const local = next.email.split('@')[0]
    const name = local.split(/[._-]+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(' ')
    const lead = people.find((p) => p.team === next.team && people.find((m) => m.id === p.managerId)?.managerId === null) ?? viewer
    const id = `invite-${next.email}`
    setPeople((all) => [...all, { id, name, role: 'Invite pending', team: next.team, office: next.office, managerId: lead.id, email: next.email, phone: 'Not added yet', started: 'Not started', about: 'Has not joined yet.', invited: true }])
    onInvite?.(next)
    clear()
    say({ title: `Invite added for ${next.email}`, description: 'Demo: no email was sent.', undo: () => { setPeople((all) => all.filter((p) => p.id !== id)); setSelected((s) => (s === id ? null : s)) } })
  }

  const panelBack = useReturnFocus()
  const open = (id: string) => { panelBack.remember(); setSelected(id) }

  const officeTiles = [
    { id: 'all', name: 'All offices', time: null, detail: `${people.length} people`, day: true },
    ...offices.map((o) => {
      const here = people.filter((p) => p.office === o.id)
      const working = here.filter((p) => !['off', 'away', 'invited'].includes(statusOf(p, o, requests).key)).length
      return { id: o.id, name: o.name, time: clock(localMinutes(o)), detail: `${working} of ${here.length} working now`, day: isWorkingNow(o) }
    }),
  ]

  const toolbar = (
    <>
      <div className={css.offices} role="group" aria-label="Office">
        <ElasticIndicator selector='[aria-pressed="true"]' className={css.officeMark} />
        {officeTiles.map((o) => (
          // reuse-ok: an office tile is a two line toggle with a clock; SegmentedControl holds one label
          <button key={o.id} type="button" className={css.office} aria-pressed={officeId === o.id} onClick={() => setOfficeId(o.id)}>
            <span className={css.officeName}>
              {o.name}
              {o.time && (o.day ? <Sun size={iconSize.sm} aria-hidden="true" /> : <Moon size={iconSize.sm} aria-hidden="true" />)}
            </span>
            <span className={css.officeTime}>{o.time ?? <AnimatedCounter value={people.length} />}</span>
            <span className={css.officeDetail}>{o.time ? o.detail : 'in the company'}</span>
          </button>
        ))}
      </div>
      <div className={css.toolbar}>
        <div className={css.search}>
          <SearchField ref={searchRef} label="Find a teammate" placeholder="Find a teammate" value={query} onValueChange={setQuery} shortcut="/" resultCount={shown.length} />
        </div>
        <div className={css.filter}><Select label="Team" variant="inline" value={team} onValueChange={setTeam} options={[{ value: 'all', label: 'All teams' }, ...teams.map((t) => ({ value: t, label: t }))]} /></div>
        <div className={css.filter}><Select label="Status" variant="inline" value={status} onValueChange={setStatus} options={statusOptions} /></div>
        <SegmentedControl label="Layout" value={layout} onValueChange={setLayout} options={[{ value: 'cards', label: 'Cards' }, { value: 'table', label: 'Table' }]} />
      </div>
    </>
  )

  type Row = Record<string, unknown> & { id: string; name: string; role: string; team: string; office: string; local: number; status: string }
  const columns: DataColumn<Row>[] = [
    {
      key: 'name', label: 'Name', sortable: true,
      render: (_, row) => (
        <Button variant="ghost" size="sm" className={css.rowOpen} aria-expanded={selected === row.id} onClick={() => open(row.id)}>
          <span className={css.rowName}><Avatar name={row.name} size="sm" aria-hidden />{row.name}</span>
        </Button>
      ),
    },
    { key: 'role', label: 'Role', sortable: true },
    { key: 'team', label: 'Team', sortable: true },
    { key: 'office', label: 'Office', sortable: true },
    { key: 'local', label: 'Local time', sortable: true, numeric: true, render: (v) => clock(v as number) },
    {
      key: 'status', label: 'Status', sortable: true,
      render: (_, row) => { const p = people.find((x) => x.id === row.id)!; return <StatusBadge status={statusOf(p, officeOf(p), requests)} /> },
    },
  ]

  const directory = (
    <div className={css.screen} data-panel={selected ? '' : undefined}>
      {toolbar}
      <p className={css.srOnly} role="status">{shown.length} of {people.length} people shown</p>
      {shown.length === 0 ? (
        <EmptyState icon={<Users size={iconSize.lg} />} title="No one matches" description="Try a shorter search, or clear the filters to see everyone." action={<Button variant="secondary" size="sm" onClick={clear}>Clear filters</Button>} />
      ) : layout === 'table' ? (
        <SortableDataTable<Row>
          caption="People"
          columns={columns}
          rowKey="id"
          defaultSort={{ key: 'name', direction: 'asc' }}
          rows={shown.map((p) => ({ id: p.id, name: p.name, role: p.role, team: p.team, office: officeOf(p).name, local: localMinutes(officeOf(p)), status: statusOf(p, officeOf(p), requests).label }))}
        />
      ) : (
        <div className={css.groups} onKeyDown={walkCards}>
          {teams.map((name) => {
            const members = shown.filter((p) => p.team === name)
            if (!members.length) return null
            return (
              <motion.section key={name} layout="position" transition={transitions.layout} aria-label={name}>
                <h3 className={css.subhead}>{name} <span>{members.length}</span></h3>
                <ul className={css.cards}>
                  <AnimatePresence initial={false} mode="popLayout">
                    {members.map((p) => {
                      const office = officeOf(p)
                      return (
                        <motion.li key={p.id} layout="position" {...enter}>
                          {/* reuse-ok: the whole person card is one hit area with avatar, two lines and a status */}
                          <button type="button" data-card="" className={css.card} aria-expanded={selected === p.id} onClick={() => open(p.id)}>
                            <Avatar name={p.name} size="lg" aria-hidden />
                            <span className={css.cardText}>
                              <span className={css.name}>{p.name}{p.id === viewer.id && <span className={css.muted}> (you)</span>}</span>
                              <span className={css.muted}>{p.role}</span>
                            </span>
                            <span className={css.cardFoot}>
                              <span className={css.muted}>{office.name} {clock(localMinutes(office))}</span>
                              <StatusBadge status={statusOf(p, office, requests)} />
                            </span>
                          </button>
                        </motion.li>
                      )
                    })}
                  </AnimatePresence>
                </ul>
              </motion.section>
            )
          })}
          {filtered && <p className={css.muted}>{shown.length} of {people.length} people. <Button variant="ghost" size="sm" onClick={clear}>Clear filters</Button></p>}
        </div>
      )}
    </div>
  )

  const inviteButton = (
    <Button size="sm" onClick={() => setInviting(true)}><UserPlus size={iconSize.md} aria-hidden="true" /> Invite</Button>
  )
  const waiting = requests.filter((r) => r.state === 'pending').length
  const items: NavItem[] = [
    { id: 'people', label: 'People', title: 'Team directory', icon: <Users size={iconSize.md} />, badge: people.length, actions: inviteButton, content: directory },
    {
      id: 'org', label: 'Org chart', icon: <Network size={iconSize.md} />, actions: inviteButton,
      content: <div className={css.screen} data-panel={selected ? '' : undefined}><OrgChart people={people} selected={selected} onSelect={open} onMove={move} /></div>,
    },
    {
      id: 'time-off', label: 'Time off', icon: <CalendarDays size={iconSize.md} />, badge: waiting || undefined, actions: inviteButton,
      content: <div className={css.screen} data-panel={selected ? '' : undefined}><TimeOff people={people} requests={requests} onDecide={decide} onSelect={open} /></div>,
    },
  ]

  const current = people.find((p) => p.id === selected)
  const commands = people.map((p) => ({ id: p.id, label: p.name, group: p.team, description: p.role }))

  const placeholder = load === 'loading' ? <Skeleton label="Loading directory" variant="rows" lines={8} />
    : (
      <Alert tone="danger" title="The directory did not load" action={<Button variant="secondary" size="sm" onClick={() => { setRetried(true); onRetry?.() }}>Try again</Button>}>
        Check your connection and load it again.
      </Alert>
    )
  const loaded = (items: NavItem[]) => (load === 'ready' ? items : items.map((item) => ({ ...item, content: placeholder, actions: undefined, tabs: undefined, flush: false })))

  return (
    <div
      className={css.root}
      onKeyDown={(e) => {
        const tag = (e.target as HTMLElement).tagName
        if (e.key === '/' && tag !== 'INPUT' && tag !== 'TEXTAREA' && searchRef.current) { e.preventDefault(); searchRef.current.focus() }
      }}
    >
      <AppShell
        brand={brand}
        height="full"
        items={loaded(items)}
        page={page}
        onPageChange={setPage}
        search={<ShellSearch label="Find people" placeholder="Search by name" items={commands} onSelect={(item) => open(item.id)} />}
        footer={
          <Button variant="ghost" className={css.account} onClick={() => open(viewer.id)}>
            <span className={css.accountBody}><Avatar name={viewer.name} size="sm" aria-hidden /><span className={css.orgText}><span className={css.name}>{viewer.name}</span><span className={css.muted}>{viewer.email}</span></span></span>
          </Button>
        }
        panel={current ? {
          id: current.id,
          title: current.name,
          description: current.role,
          content: (
            <Profile
              key={current.id}
              person={current}
              office={officeOf(current)}
              viewerOffice={viewerOffice}
              self={current.id === viewer.id}
              status={statusOf(current, officeOf(current), requests)}
              managers={people.filter((m) => m.id !== current.id && !m.invited && !descendants(people, current.id).includes(m.id) && people.some((r) => r.managerId === m.id || m.managerId === null))}
              reports={people.filter((r) => r.managerId === current.id)}
              onManagerChange={(managerId) => move(current.id, managerId)}
              onSelect={open}
            />
          ),
        } : null}
        onPanelClose={() => { setSelected(null); panelBack.restore() }}
      />
      <InviteDialog open={inviting} onOpenChange={setInviting} teams={teams.filter((t) => t !== 'Leadership')} offices={offices} taken={people.map((p) => p.email)} onInvite={invite} />
      <div className={css.toastSlot}>
        {notice && (
          <Toast
            open={notice.open}
            title={notice.title}
            description={notice.description}
            duration={7000}
            onOpenChange={(next) => !next && hideNotice()}
            action={notice.undo ? { label: 'Undo', onClick: () => { notice.undo!(); hideNotice() } } : undefined}
          />
        )}
      </div>
    </div>
  )
}
