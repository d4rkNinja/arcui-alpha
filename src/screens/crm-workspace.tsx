'use client'
import { AnimatePresence, LayoutGroup, motion } from 'motion/react'
import { ArrowDown, ArrowUp, Building2, ChevronRight, CircleDot, Clock, Columns3, Contact, Copy, HandCoins, ListChecks, ListTodo, Phone, Plus, Search, Star, Users } from 'lucide-react'
import { useId, useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react'
import { Button } from '../components/actions/button/button'
import { InlineCounter } from '../components/kit/kit'
import { transitions } from '../design-system/motion/presets'
import { duration, easing, stagger } from '../design-system/tokens/tokens'
import { useReducedMotion } from '../hooks/use-reduced-motion'
import { useTimeout } from '../hooks/use-timers'
import { v2Avatar } from '../utilities/arc/v2-avatars'
import { cx } from '../utilities/cx'
import { FilterMenu } from './crm-workspace-menu'
import { dayDiff, formatDay, openPipeline, sampleContacts, sampleOwners, sampleTasks, type CrmActivity, type CrmContact, type CrmOwner, type CrmTag, type CrmTask } from './crm-workspace-data'
import { PanelClose, SideAccount, SideBrand, SideItem, SideLabel, WorkspaceShell } from './crm-workspace-shell'
import styles from './crm-workspace.module.css'

export type { CrmActivity, CrmContact, CrmDeal, CrmOwner, CrmTag, CrmTask } from './crm-workspace-data'
export type CrmPage = 'people' | 'companies' | 'deals' | 'tasks'
export type CrmView = 'all' | 'mine' | 'starred' | 'cold'

export interface CrmWorkspaceProps {
  /** Controlled contacts. Pair with onContactsChange. */
  contacts?: CrmContact[]
  /** Initial contacts when uncontrolled. */
  defaultContacts?: CrmContact[]
  /** Called with the full list after any change: a call, a note, a star, a status or owner change, a deal moving stage or a new person. */
  onContactsChange?: (contacts: CrmContact[]) => void
  /** Deal stages in order. The last one counts as won. */
  stages?: string[]
  /** Controlled id of the person shown in the record panel. */
  selectedId?: string
  /** Initial selection when uncontrolled. */
  defaultSelectedId?: string
  /** Called when a row is clicked or reached with the arrow keys. */
  onSelectedChange?: (id: string) => void
  /** The signed in user: author of notes and calls, and the owner behind My contacts. */
  currentUser?: string
  /** Second line of the account row. */
  currentUserEmail?: string
  /** Owners for the filter and owner menus. */
  owners?: CrmOwner[]
  /** Initial tasks for the Tasks page and the sidebar follow ups. */
  defaultTasks?: CrmTask[]
  /** Called when a task is added or checked off. */
  onTasksChange?: (tasks: CrmTask[]) => void
  /** ISO day that relative dates, Going cold and overdue tasks are measured from. */
  today?: string
  /** Workspace name in the sidebar. */
  workspace?: string
  /** Closed won target shown on the Deals page. */
  monthlyTarget?: number
  /** Saved view the people table opens on. */
  defaultView?: CrmView
  /** Page the screen opens on. */
  defaultPage?: CrmPage
  /** ISO currency for deal amounts. */
  currency?: string
  /** Locale for number formatting. */
  locale?: string
  /** Name of the people page. */
  title?: string
  /** Extra class on the root. */
  className?: string
}

type SortKey = 'name' | 'company' | 'tag' | 'pipeline' | 'touch'
type ColKey = 'company' | 'tag' | 'pipeline' | 'touch' | 'owner'
const tones = ['var(--tone-teal)', 'var(--tone-sky)', 'var(--tone-orchid)', 'var(--tone-violet)', 'var(--tone-rose)', 'var(--tone-amber)']
const toneFor = (s: string) => tones[[...s].reduce((n, ch) => n + ch.charCodeAt(0), 0) % tones.length]
const tagClass: Record<CrmTag, string> = { Customer: styles.tagCustomer, Lead: styles.tagLead, Partner: '', 'At risk': styles.tagAtrisk }
const allTags: CrmTag[] = ['Customer', 'Lead', 'Partner', 'At risk']
const colDefs: { id: ColKey; label: string; width: string }[] = [
  { id: 'company', label: 'Company', width: 'minmax(8rem, 1.1fr)' },
  { id: 'tag', label: 'Status', width: '6.5rem' },
  { id: 'owner', label: 'Owner', width: '7rem' },
  { id: 'pipeline', label: 'Open pipeline', width: '7.5rem' },
  { id: 'touch', label: 'Last touch', width: '5.5rem' },
]

/** A CRM workspace: a people table with saved views, filters, sorting and bulk actions, a record panel, and Companies, Deals and Tasks pages. */
export function CrmWorkspace({
  contacts: contactsProp,
  defaultContacts = sampleContacts,
  onContactsChange,
  stages = ['Qualified', 'Proposal', 'Negotiation', 'Won'],
  selectedId: selectedProp,
  defaultSelectedId,
  onSelectedChange,
  currentUser = 'Ryan Sullivan',
  currentUserEmail = 'ryan@vela.so',
  owners = sampleOwners,
  defaultTasks = sampleTasks,
  onTasksChange,
  today = '2026-11-12',
  workspace = 'Vela',
  monthlyTarget = 250000,
  defaultView = 'all',
  defaultPage = 'people',
  currency = 'USD',
  locale = 'en-US',
  title = 'Contacts',
  className,
}: CrmWorkspaceProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const later = useTimeout()
  const gridRef = useRef<HTMLDivElement>(null)
  const [inner, setInner] = useState(defaultContacts)
  const contacts = contactsProp ?? inner
  const commit = (next: CrmContact[]) => {
    if (contactsProp === undefined) setInner(next)
    onContactsChange?.(next)
  }
  const [tasks, setTasks] = useState(defaultTasks)
  const [page, setPage] = useState<CrmPage>(defaultPage)
  const [view, setView] = useState<CrmView>(defaultView)
  const [query, setQuery] = useState('')
  const [statusSel, setStatusSel] = useState<string[]>([])
  const [ownerSel, setOwnerSel] = useState<string[]>([])
  const [cols, setCols] = useState<string[]>(['company', 'tag', 'pipeline', 'touch'])
  const [sort, setSort] = useState<{ key: SortKey; dir: 'asc' | 'desc' }>({ key: 'touch', dir: 'desc' })
  const [checked, setChecked] = useState<string[]>([])
  const [selState, setSelState] = useState(defaultSelectedId ?? defaultContacts[0]?.id ?? '')
  const selectedId = selectedProp ?? selState
  const [panel, setPanel] = useState<'closed' | 'record' | 'new'>('closed')
  const [followOpen, setFollowOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const [announce, setAnnounce] = useState('')
  const [taskTitle, setTaskTitle] = useState('')

  const lastStage = stages.length - 1
  const fmt = useMemo(() => new Intl.NumberFormat(locale, { style: 'currency', currency, maximumFractionDigits: 0 }), [locale, currency])
  const select = (id: string) => { setSelState(id); onSelectedChange?.(id) }
  const pipelineOf = (c: CrmContact) => openPipeline(c, lastStage)
  const isCold = (c: CrmContact) => !!c.lastContactAt && dayDiff(c.lastContactAt, today) >= 14

  const counts = {
    mine: contacts.filter((c) => c.owner === currentUser).length,
    starred: contacts.filter((c) => c.starred).length,
    cold: contacts.filter(isCold).length,
    deals: contacts.reduce((n, c) => n + c.deals.length, 0),
    companies: new Set(contacts.map((c) => c.company)).size,
    tasks: tasks.filter((t) => !t.done).length,
  }

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase()
    const list = contacts.filter((c) => {
      if (view === 'mine' && c.owner !== currentUser) return false
      if (view === 'starred' && !c.starred) return false
      if (view === 'cold' && !(!!c.lastContactAt && dayDiff(c.lastContactAt, today) >= 14)) return false
      if (statusSel.length && !statusSel.includes(c.tag)) return false
      if (ownerSel.length && !ownerSel.includes(c.owner)) return false
      return !q || [c.name, c.company, c.role, c.email].some((v) => v.toLowerCase().includes(q))
    })
    const pipe = (c: CrmContact) => openPipeline(c, stages.length - 1)
    const key = (c: CrmContact): string | number => {
      switch (sort.key) {
        case 'name': return c.name
        case 'company': return c.company
        case 'tag': return c.tag
        case 'pipeline': return pipe(c)
        default: return c.lastContactAt ?? ''
      }
    }
    return list.sort((a, b) => {
      const x = key(a)
      const y = key(b)
      const r = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y))
      return sort.dir === 'asc' ? r : -r
    })
  }, [contacts, view, query, statusSel, ownerSel, sort, currentUser, today, stages.length])

  const totalPipeline = rows.reduce((n, c) => n + pipelineOf(c), 0)
  const selected = contacts.find((c) => c.id === selectedId)
  const visibleCols = colDefs.filter((c) => cols.includes(c.id))
  const gridCols = `2rem minmax(10rem, 1.5fr) ${visibleCols.map((c) => c.width).join(' ')}`

  const update = (id: string, patch: Partial<CrmContact>) => commit(contacts.map((c) => (c.id === id ? { ...c, ...patch } : c)))
  const toggleStar = (c: CrmContact) => { update(c.id, { starred: !c.starred }); setAnnounce(`${c.name} ${c.starred ? 'removed from' : 'added to'} favorites.`) }
  const toggleCheck = (id: string) => setChecked((v) => (v.includes(id) ? v.filter((x) => x !== id) : [...v, id]))
  const openRecord = (id: string) => { select(id); setPanel('record') }
  const goPage = (p: CrmPage, v: CrmView = 'all') => { setPage(p); setView(v); setChecked([]) }
  const sortBy = (key: SortKey) => setSort((s) => (s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: key === 'name' || key === 'company' ? 'asc' : 'desc' }))
  const addActivity = (c: CrmContact, a: Omit<CrmActivity, 'id' | 'date' | 'author'>) => ({ ...a, id: `${c.id}-${c.activity.length + 1}-${a.kind}`, date: today, author: currentUser })

  const copyCsv = async () => {
    const lines = [['Name', 'Company', 'Status', 'Owner', 'Email', 'Open pipeline'], ...rows.map((c) => [c.name, c.company, c.tag, c.owner, c.email, String(pipelineOf(c))])]
    const csv = lines.map((l) => l.map((v) => `"${v.replace(/"/g, '""')}"`).join(',')).join('\n')
    try { await navigator.clipboard.writeText(csv); setCopied(true); setAnnounce('CSV copied.') } catch { setAnnounce('Could not copy the CSV.') }
    later(() => setCopied(false), 1800)
  }

  const onGridKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget || !rows.length) return
    const i = Math.max(0, rows.findIndex((r) => r.id === selectedId))
    const go = (n: number) => { e.preventDefault(); const id = rows[Math.max(0, Math.min(rows.length - 1, n))].id; select(id) }
    const k = e.key.toLowerCase()
    if (e.key === 'ArrowDown' || k === 'j') go(i + 1)
    else if (e.key === 'ArrowUp' || k === 'k') go(i - 1)
    else if (e.key === 'Home') go(0)
    else if (e.key === 'End') go(rows.length - 1)
    else if (e.key === 'Enter') { e.preventDefault(); openRecord(rows[i].id) }
    else if (e.key === ' ' || k === 'x') { e.preventDefault(); toggleCheck(rows[i].id) }
    else if (k === 's') { e.preventDefault(); toggleStar(rows[i]) }
    else if (e.key === 'Escape') { if (checked.length) setChecked([]); else setPanel('closed') }
  }

  const sortIcon = (k: SortKey) => sort.key === k && (sort.dir === 'asc' ? <ArrowUp size={12} aria-hidden /> : <ArrowDown size={12} aria-hidden />)
  const ariaSort = (k: SortKey) => (sort.key === k ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none')
  const fade = reduced ? transitions.instant : { duration: duration.fast, ease: easing.standard }
  const slide = reduced ? transitions.instant : transitions.collapse

  const followUps = tasks.filter((t) => !t.done).sort((a, b) => a.due.localeCompare(b.due)).slice(0, 3)

  const sidebar = (collapse: ReactNode) => (
    <>
      <SideBrand name={workspace} mark={<CircleDot size={14} />} collapse={collapse} />
      <SideItem icon={Contact} label={title} count={contacts.length} active={page === 'people' && view === 'all'} onClick={() => goPage('people')} />
      <SideItem icon={Building2} label="Companies" count={counts.companies} active={page === 'companies'} onClick={() => goPage('companies')} />
      <SideItem icon={HandCoins} label="Deals" count={counts.deals} active={page === 'deals'} onClick={() => goPage('deals')} />
      <SideItem icon={ListChecks} label="Tasks" count={counts.tasks} active={page === 'tasks'} onClick={() => goPage('tasks')} />
      <SideLabel>Saved lists</SideLabel>
      <SideItem icon={Users} label="My contacts" count={counts.mine} active={page === 'people' && view === 'mine'} onClick={() => goPage('people', 'mine')} />
      <SideItem icon={Star} label="Favorites" count={counts.starred} active={page === 'people' && view === 'starred'} onClick={() => goPage('people', 'starred')} />
      <SideItem icon={Clock} label="Going cold" count={counts.cold} active={page === 'people' && view === 'cold'} onClick={() => goPage('people', 'cold')} />
      <SideLabel chevron={false}>{' '}</SideLabel>
      <button type="button" className={cx(styles.followBtn)} style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', paddingLeft: 'var(--space-2)', fontSize: 'var(--text-xs)' }} aria-expanded={followOpen} onClick={() => setFollowOpen((v) => !v)}>
        <ListTodo size={15} aria-hidden /><span style={{ flex: 1 }}>Follow ups</span>
        <motion.span style={{ display: 'inline-flex' }} animate={{ rotate: followOpen ? 90 : 0 }} transition={fade}><ChevronRight size={12} aria-hidden /></motion.span>
      </button>
      <AnimatePresence initial={false}>
        {followOpen && (
          <motion.div className={styles.sideSub} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={slide}>
            {followUps.map((t) => {
              const who = contacts.find((c) => c.id === t.contactId)
              return <button key={t.id} type="button" className={styles.followBtn} onClick={() => { goPage('people'); if (who) openRecord(who.id) }}>{t.title}<span className={styles.muted}>{who?.name} · {dayDiff(t.due, today) > 0 ? 'Overdue' : formatDay(t.due, today).replace('Yesterday', 'Overdue')}</span></button>
            })}
            {!followUps.length && <span className={styles.followBtn}>Nothing to follow up.</span>}
          </motion.div>
        )}
      </AnimatePresence>
      <SideAccount name={currentUser} email={currentUserEmail} />
    </>
  )

  const cellFor = (c: CrmContact, id: ColKey) => {
    if (id === 'company') return <div key={id} className={styles.cell}><span className={styles.mark} style={{ ['--mark' as string]: toneFor(c.company) }} aria-hidden>{c.company[0]}</span>{c.company}</div>
    if (id === 'tag') return <div key={id} className={styles.cell}><span className={cx(styles.status, tagClass[c.tag])}>{c.tag}</span></div>
    if (id === 'owner') return <div key={id} className={styles.cell}>{c.owner}</div>
    if (id === 'pipeline') { const p = pipelineOf(c); return <div key={id} className={cx(styles.cell, styles.right, !p && styles.muted)} style={{ justifyContent: 'flex-end' }}>{p ? fmt.format(p) : 'No open deals'}</div> }
    return <div key={id} className={cx(styles.cell, isCold(c) && styles.cold)}>{formatDay(c.lastContactAt, today, c.lastContact)}{isCold(c) && <span className={styles.muted}> cold</span>}</div>
  }
  const headFor = (id: ColKey) => {
    const keyMap: Partial<Record<ColKey, SortKey>> = { company: 'company', tag: 'tag', pipeline: 'pipeline', touch: 'touch' }
    const k = keyMap[id]
    const label = colDefs.find((c) => c.id === id)?.label ?? id
    return <div key={id} role="columnheader" aria-sort={k ? ariaSort(k) : undefined} className={cx(styles.cell, id === 'pipeline' && styles.right)} style={id === 'pipeline' ? { justifyContent: 'flex-end' } : undefined}>
      {k ? <button type="button" className={cx(styles.headBtn, sort.key === k && styles.headOn)} onClick={() => sortBy(k)}>{label}{sortIcon(k)}</button> : label}
    </div>
  }

  const people = (
    <>
      <div className={styles.slot}>
        <AnimatePresence initial={false}>
          {checked.length === 0 ? (
            <motion.div key="filters" className={styles.slotLayer} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={fade}>
              <label className={styles.search}><Search size={14} aria-hidden /><input type="search" aria-label="Search contacts" placeholder="Search contacts" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') setQuery('') }} /></label>
              <FilterMenu label="Status" icon={CircleDot} options={allTags.map((t) => ({ id: t, label: t }))} selected={statusSel} onChange={setStatusSel} />
              <FilterMenu label="Owner" icon={Users} options={owners.map((o) => ({ id: o.name, label: o.name }))} selected={ownerSel} onChange={setOwnerSel} />
              <span className={styles.spacer} />
              <FilterMenu label="Properties" icon={Columns3} bare badge={false} options={colDefs.map((c) => ({ id: c.id, label: c.label }))} selected={cols} onChange={setCols} />
            </motion.div>
          ) : (
            <motion.div key="bulk" className={styles.slotLayer} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={fade}>
              <span className={styles.bulkCount} role="status">{checked.length} selected</span>
              <select className={styles.select} aria-label="Set status for selected" value="" onChange={(e) => { if (!e.target.value) return; commit(contacts.map((c) => (checked.includes(c.id) ? { ...c, tag: e.target.value as CrmTag } : c))); setAnnounce(`Status set for ${checked.length} people.`) }}>
                <option value="">Set status</option>
                {allTags.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
              <select className={styles.select} aria-label="Set owner for selected" value="" onChange={(e) => { if (!e.target.value) return; commit(contacts.map((c) => (checked.includes(c.id) ? { ...c, owner: e.target.value } : c))); setAnnounce(`Owner set for ${checked.length} people.`) }}>
                <option value="">Set owner</option>
                {owners.map((o) => <option key={o.name} value={o.name}>{o.name}</option>)}
              </select>
              <Button size="sm" variant="secondary" onClick={() => { commit(contacts.map((c) => (checked.includes(c.id) ? { ...c, starred: true } : c))); setAnnounce('Added to favorites.') }}>Favorite</Button>
              <span className={styles.spacer} />
              <Button size="sm" variant="ghost" onClick={() => setChecked([])}>Clear</Button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <div className={styles.tableWrap}>
        <div ref={gridRef} className={cx(styles.grid, checked.length > 0 && styles.anyChecked)} role="grid" aria-label="Contacts" aria-rowcount={rows.length + 1} tabIndex={0} aria-activedescendant={rows.some((r) => r.id === selectedId) ? `${uid}-row-${selectedId}` : undefined} onKeyDown={onGridKey} style={{ ['--cols' as string]: gridCols }}>
          <div role="row" className={cx(styles.gridRow, styles.head)}>
            <div role="columnheader" className={cx(styles.cell, styles.check)}><input type="checkbox" aria-label="Select all" checked={rows.length > 0 && rows.every((r) => checked.includes(r.id))} onChange={(e) => setChecked(e.target.checked ? rows.map((r) => r.id) : [])} /></div>
            <div role="columnheader" aria-sort={ariaSort('name')} className={styles.cell}><button type="button" className={cx(styles.headBtn, sort.key === 'name' && styles.headOn)} onClick={() => sortBy('name')}>Person{sortIcon('name')}</button></div>
            {visibleCols.map((c) => headFor(c.id))}
          </div>
          <div className={styles.body} role="rowgroup">
            {rows.map((c) => (
              <div key={c.id} id={`${uid}-row-${c.id}`} role="row" aria-selected={checked.includes(c.id)} aria-current={panel === 'record' && selectedId === c.id ? 'true' : undefined} className={cx(styles.gridRow, selectedId === c.id && styles.rowSelected, checked.includes(c.id) && styles.rowChecked)} onClick={() => openRecord(c.id)}>
                <div role="gridcell" className={cx(styles.cell, styles.check)} onClick={(e) => e.stopPropagation()}><input type="checkbox" aria-label={`Select ${c.name}`} checked={checked.includes(c.id)} onChange={() => toggleCheck(c.id)} tabIndex={-1} /></div>
                <div role="gridcell" className={cx(styles.cell, styles.person)}>
                  <img className={styles.avatar} src={v2Avatar(c.name)} alt="" />
                  <span className={styles.personName}>{c.name}</span>
                  <button type="button" tabIndex={-1} className={cx(styles.starBtn, !c.starred && styles.starOff)} aria-pressed={!!c.starred} aria-label={`${c.starred ? 'Remove' : 'Add'} ${c.name} ${c.starred ? 'from' : 'to'} favorites`} onClick={(e) => { e.stopPropagation(); toggleStar(c) }}><Star size={13} fill={c.starred ? 'currentColor' : 'none'} aria-hidden /></button>
                </div>
                {visibleCols.map((col) => cellFor(c, col.id))}
              </div>
            ))}
          </div>
          {!rows.length && <p className={styles.empty}>No people match these filters.</p>}
        </div>
      </div>
      <div className={styles.foot}>
        <span className={styles.count}><InlineCounter value={rows.length} /> of {contacts.length} people</span>
        <span className={styles.count}>Open pipeline <InlineCounter value={totalPipeline} prefix="$" /></span>
      </div>
    </>
  )

  const companies = useMemo(() => {
    const map = new Map<string, CrmContact[]>()
    for (const c of contacts) map.set(c.company, [...(map.get(c.company) ?? []), c])
    return [...map.entries()].map(([name, list]) => ({ name, list, pipe: list.reduce((n, c) => n + openPipeline(c, stages.length - 1), 0) })).sort((a, b) => b.pipe - a.pipe)
  }, [contacts, stages.length])

  const wonTotal = contacts.reduce((n, c) => n + c.deals.filter((d) => d.stage === lastStage).reduce((m, d) => m + d.amount, 0), 0)

  const moveDeal = (c: CrmContact, dealId: string, dir: 1 | -1) => {
    const d = c.deals.find((x) => x.id === dealId)
    if (!d) return
    const stage = Math.max(0, Math.min(lastStage, d.stage + dir))
    update(c.id, { deals: c.deals.map((x) => (x.id === dealId ? { ...x, stage } : x)), activity: [addActivity(c, { kind: 'deal', title: `${d.name} moved to ${stages[stage]}`, at: 'Now' }), ...c.activity] })
    setAnnounce(`${d.name} moved to ${stages[stage]}.`)
  }

  const setTaskList = (next: CrmTask[]) => { setTasks(next); onTasksChange?.(next) }
  const addTask = (e: FormEvent) => {
    e.preventDefault()
    const t = taskTitle.trim()
    if (!t || !contacts.length) return
    setTaskList([...tasks, { id: `${uid}-t${tasks.length}`, title: t, contactId: selectedId || contacts[0].id, due: today }])
    setTaskTitle('')
    setAnnounce('Task added.')
  }

  const dealsPage = (
    <div className={styles.pageBody}>
      <div className={styles.target}>
        <div className={styles.targetLine}><span>Won this month</span><span className={styles.count}><InlineCounter value={wonTotal} prefix="$" /> of {fmt.format(monthlyTarget)}</span></div>
        <div className={styles.meter} role="progressbar" aria-label="Closed won against target" aria-valuemin={0} aria-valuemax={monthlyTarget} aria-valuenow={Math.min(wonTotal, monthlyTarget)}>
          <motion.div className={styles.meterFill} initial={reduced ? false : { scaleX: 0 }} animate={{ scaleX: Math.min(1, wonTotal / monthlyTarget) }} transition={reduced ? transitions.instant : transitions.spring} />
        </div>
      </div>
      <div className={styles.board}>
        {stages.map((s, si) => {
          const items = contacts.flatMap((c) => c.deals.filter((d) => d.stage === si).map((d) => ({ c, d })))
          return (
            <section key={s} className={styles.column} aria-label={s}>
              <h3 className={styles.columnHead}><span>{s}</span><span className={styles.muted}>{items.length}</span></h3>
              {items.map(({ c, d }) => (
                <motion.article key={d.id} layout={!reduced} transition={reduced ? transitions.instant : transitions.layout} className={styles.card}>
                  <span>{d.name}</span>
                  <span className={styles.cardMeta}>{c.name}, {c.company}</span>
                  <span>{fmt.format(d.amount)}</span>
                  <div className={styles.cardActions}>
                    <button type="button" className={styles.mini} disabled={si === 0} aria-label={`Move ${d.name} to ${stages[si - 1] ?? s}`} onClick={() => moveDeal(c, d.id, -1)}>Back</button>
                    <button type="button" className={styles.mini} disabled={si === lastStage} aria-label={`Move ${d.name} to ${stages[si + 1] ?? s}`} onClick={() => moveDeal(c, d.id, 1)}>Advance</button>
                  </div>
                </motion.article>
              ))}
            </section>
          )
        })}
      </div>
    </div>
  )

  const tasksPage = (
    <div className={styles.pageBody}>
      <ul className={styles.taskList} aria-label="Tasks">
        <AnimatePresence initial={false}>
          {tasks.filter((t) => !t.done).sort((a, b) => a.due.localeCompare(b.due)).map((t) => {
            const who = contacts.find((c) => c.id === t.contactId)
            const late = dayDiff(t.due, today) > 0
            return (
              <motion.li key={t.id} className={styles.taskWrap} initial={reduced ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={slide}>
                <label className={styles.task}>
                  <input type="checkbox" checked={false} onChange={() => { setTaskList(tasks.map((x) => (x.id === t.id ? { ...x, done: true } : x))); setAnnounce(`${t.title} completed.`) }} aria-label={`Complete ${t.title}`} />
                  <span className={styles.taskTitle}>{t.title}<span className={styles.muted}> · {who?.name}</span></span>
                  <span className={late ? styles.overdue : styles.muted}>{late ? `Overdue, ${formatDay(t.due, today)}` : formatDay(t.due, today)}</span>
                </label>
              </motion.li>
            )
          })}
        </AnimatePresence>
      </ul>
      {counts.tasks === 0 && <p className={styles.empty}>All caught up.</p>}
      <form className={styles.taskForm} onSubmit={addTask}>
        <input className={styles.input} aria-label="New task" placeholder="Add a task for the selected person" value={taskTitle} onChange={(e) => setTaskTitle(e.target.value)} />
        <Button type="submit" disabled={!taskTitle.trim()}>Add task</Button>
      </form>
    </div>
  )

  const companiesPage = (
    <div className={styles.pageBody}>
      <div role="table" aria-label="Companies" className={styles.grid} style={{ ['--cols' as string]: 'minmax(8rem, 1.2fr) minmax(8rem, 2fr) 7.5rem', minWidth: 0, padding: 0 }}>
        <div role="row" className={cx(styles.gridRow, styles.head)}><div role="columnheader">Company</div><div role="columnheader">People</div><div role="columnheader" className={styles.right}>Open pipeline</div></div>
        <div className={styles.body} role="rowgroup">
          {companies.map((co) => (
            <div key={co.name} role="row" className={styles.gridRow}>
              <div role="cell" className={styles.cell}><span className={styles.mark} style={{ ['--mark' as string]: toneFor(co.name) }} aria-hidden>{co.name[0]}</span>{co.name}</div>
              <div role="cell" className={styles.cell}>{co.list.map((c) => c.name).join(', ')}</div>
              <div role="cell" className={cx(styles.cell, !co.pipe && styles.muted)} style={{ justifyContent: 'flex-end' }}>{co.pipe ? fmt.format(co.pipe) : 'No open deals'}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )

  const pageTitle = page === 'people' ? title : page === 'companies' ? 'Companies' : page === 'deals' ? 'Deals' : 'Tasks'

  return (
    <WorkspaceShell
      className={className}
      label={`${workspace} CRM`}
      sidebar={sidebar}
      title={pageTitle}
      actions={page === 'people' ? (
        <>
          <Button size="sm" variant="secondary" onClick={copyCsv} style={{ minWidth: '6.5rem' }}><Copy size={14} aria-hidden />{copied ? 'Copied' : 'Copy CSV'}</Button>
          <Button size="sm" onClick={() => setPanel('new')}><Plus size={14} aria-hidden />New contact</Button>
        </>
      ) : null}
      panel={page === 'people' && panel !== 'closed' ? (panel === 'new'
        ? <NewPerson key="new" owners={owners} currentUser={currentUser} onClose={() => setPanel('closed')} onCreate={(c) => { commit([c, ...contacts]); select(c.id); setPanel('record'); setAnnounce(`${c.name} added.`) }} idBase={`${uid}-n${contacts.length}`} today={today} />
        : selected ? <RecordPanel key={selected.id} c={selected} stages={stages} owners={owners} today={today} fmt={fmt} onClose={() => setPanel('closed')} onUpdate={(patch) => update(selected.id, patch)} onMove={(dealId, dir) => moveDeal(selected, dealId, dir)} onAnnounce={setAnnounce} addActivity={(a) => addActivity(selected, a)} reduced={reduced} later={later} currentUser={currentUser} /> : null) : null}
      panelLabel="Contact record"
      onPanelClose={() => setPanel('closed')}
    >
      {page === 'people' ? people : page === 'companies' ? companiesPage : page === 'deals' ? dealsPage : tasksPage}
      <span className={styles.live} role="status" aria-live="polite">{announce}</span>
    </WorkspaceShell>
  )
}

type RecordProps = {
  c: CrmContact
  stages: string[]
  owners: CrmOwner[]
  today: string
  fmt: Intl.NumberFormat
  currentUser: string
  reduced: boolean
  later: (fn: () => void, ms: number) => void
  onClose: () => void
  onUpdate: (patch: Partial<CrmContact>) => void
  onMove: (dealId: string, dir: 1 | -1) => void
  onAnnounce: (text: string) => void
  addActivity: (a: Omit<CrmActivity, 'id' | 'date' | 'author'>) => CrmActivity
}

function RecordPanel({ c, stages, owners, today, fmt, currentUser, reduced, later, onClose, onUpdate, onMove, onAnnounce, addActivity }: RecordProps) {
  const uid = useId()
  const [section, setSection] = useState<'timeline' | 'deals'>('timeline')
  const [note, setNote] = useState('')
  const [copied, setCopied] = useState(false)
  const slide = reduced ? transitions.instant : transitions.collapse
  const saveNote = () => {
    const text = note.trim()
    if (!text) return
    onUpdate({ activity: [addActivity({ kind: 'note', title: 'Note added', body: text, at: 'Now' }), ...c.activity] })
    setNote('')
    onAnnounce('Note saved.')
  }
  const logCall = () => {
    onUpdate({ lastContactAt: today, activity: [addActivity({ kind: 'call', title: 'Call logged', at: 'Now' }), ...c.activity] })
    onAnnounce('Call logged.')
  }
  const copyEmail = async () => {
    try { await navigator.clipboard.writeText(c.email); setCopied(true); onAnnounce('Email copied.') } catch { onAnnounce('Could not copy the email.') }
    later(() => setCopied(false), 1800)
  }
  const onSectionKey = (e: KeyboardEvent) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') setSection((s) => (s === 'timeline' ? 'deals' : 'timeline')) }
  return (
    <div className={styles.rec}>
      <div className={styles.recHead}>
        <img className={styles.recAvatar} src={v2Avatar(c.name, 192)} alt="" />
        <div style={{ flex: 1, minWidth: 0 }}><h2 className={styles.recName}>{c.name}</h2><p className={styles.recSub}>{c.role}, {c.company || 'Not added'}</p></div>
        <PanelClose onClick={onClose} />
      </div>
      <div className={styles.quick}>
        <Button size="sm" variant="secondary" onClick={copyEmail} style={{ minWidth: '7rem' }}><Copy size={14} aria-hidden />{copied ? 'Copied' : 'Copy email'}</Button>
        <Button size="sm" variant="secondary" onClick={logCall}><Phone size={14} aria-hidden />Log call</Button>
        <Button size="sm" variant="secondary" aria-pressed={!!c.starred} onClick={() => onUpdate({ starred: !c.starred })}><Star size={14} fill={c.starred ? 'currentColor' : 'none'} aria-hidden />{c.starred ? 'Favorite' : 'Favorite'}</Button>
      </div>
      <dl className={styles.fields}>
        <div className={styles.fieldRow}><dt>Status</dt><dd><select className={styles.select} aria-label="Status" value={c.tag} onChange={(e) => onUpdate({ tag: e.target.value as CrmTag })}>{allTags.map((t) => <option key={t}>{t}</option>)}</select></dd></div>
        <div className={styles.fieldRow}><dt>Owner</dt><dd><select className={styles.select} aria-label="Owner" value={c.owner} onChange={(e) => onUpdate({ owner: e.target.value })}>{[...new Set([c.owner, ...owners.map((o) => o.name)])].map((o) => <option key={o}>{o}</option>)}</select></dd></div>
        <div className={styles.fieldRow}><dt>Email</dt><dd>{c.email}</dd></div>
        <div className={styles.fieldRow}><dt>Phone</dt><dd>{c.phone}</dd></div>
        <div className={styles.fieldRow}><dt>Location</dt><dd>{c.location}</dd></div>
      </dl>
      <LayoutGroup id={uid}>
        <div className={styles.sections} role="tablist" aria-label="Record sections" onKeyDown={onSectionKey}>
          {(['timeline', 'deals'] as const).map((s) => (
            <button key={s} type="button" role="tab" aria-selected={section === s} tabIndex={section === s ? 0 : -1} className={cx(styles.section, section === s && styles.sectionOn)} onClick={() => setSection(s)}>
              {s === 'timeline' ? 'Timeline' : `Deals ${c.deals.length}`}
              {section === s && <motion.span layoutId="rec-underline" className={styles.underline} transition={reduced ? transitions.instant : transitions.morph} />}
            </button>
          ))}
        </div>
      </LayoutGroup>
      {section === 'timeline' ? (
        <>
          <div className={styles.composer}>
            <textarea className={styles.input} aria-label="Add a note" placeholder="Add a note" value={note} onChange={(e) => setNote(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); saveNote() } }} />
            <div><Button size="sm" disabled={!note.trim()} onClick={saveNote}>Save note</Button></div>
          </div>
          <ul className={styles.timeline} aria-label="Timeline">
            <AnimatePresence initial={false}>
              {c.activity.map((a) => (
                <motion.li key={a.id} className={styles.tlWrap} initial={reduced ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} transition={slide}>
                  <div className={styles.tl}><span>{a.title}</span>{a.body && <span className={styles.cardMeta}>{a.body}</span>}<span className={styles.tlMeta}>{formatDay(a.date, today)} · {a.at}{a.author ? ` · ${a.author}` : ''}</span></div>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        </>
      ) : (
        <div style={{ display: 'grid', gap: 'var(--space-2)' }}>
          {c.deals.map((d) => (
            <div key={d.id} className={styles.dealRow}>
              <span>{d.name}</span>
              <span className={styles.cardMeta}>{fmt.format(d.amount)} · {stages[d.stage]}</span>
              <div className={styles.track} role="img" aria-label={`Stage ${stages[d.stage]}, ${d.stage + 1} of ${stages.length}`}>
                {stages.map((s, i) => <motion.span key={s} className={cx(styles.seg, i <= d.stage && (d.stage === stages.length - 1 ? styles.segWon : styles.segOn))} initial={reduced ? false : { scaleX: 0 }} animate={{ scaleX: 1 }} transition={reduced ? transitions.instant : { ...transitions.enter, delay: i * stagger.item }} />)}
              </div>
              <div className={styles.cardActions}>
                <button type="button" className={styles.mini} disabled={d.stage === 0} onClick={() => onMove(d.id, -1)}>Back</button>
                <button type="button" className={styles.mini} disabled={d.stage === stages.length - 1} onClick={() => onMove(d.id, 1)}>Advance</button>
              </div>
            </div>
          ))}
          {!c.deals.length && <p className={styles.empty}>No deals yet.</p>}
        </div>
      )}
      <span className={styles.tlMeta}>Signed in as {currentUser}</span>
    </div>
  )
}

function NewPerson({ owners, currentUser, onClose, onCreate, idBase, today }: { owners: CrmOwner[]; currentUser: string; onClose: () => void; onCreate: (c: CrmContact) => void; idBase: string; today: string }) {
  const [f, setF] = useState({ name: '', company: '', email: '', tag: 'Lead' as CrmTag, owner: currentUser })
  const [err, setErr] = useState('')
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!f.name.trim()) { setErr('Enter a name.'); return }
    onCreate({ id: idBase, name: f.name.trim(), role: 'Contact', company: f.company.trim(), email: f.email.trim(), phone: '', location: '', owner: f.owner, tag: f.tag, lastContact: today, lastContactAt: today, deals: [], activity: [] })
  }
  return (
    <form className={styles.form} onSubmit={submit} noValidate onKeyDown={(e) => { if (e.key === 'Escape') onClose() }}>
      <div className={styles.recHead}><h2 className={styles.recName} style={{ flex: 1 }}>New contact</h2><PanelClose onClick={onClose} /></div>
      <label className={styles.formField}>Name<input className={styles.input} value={f.name} aria-invalid={!!err} autoFocus onChange={(e) => { setF({ ...f, name: e.target.value }); setErr('') }} /></label>
      {err && <p role="alert" className={styles.overdue}>{err}</p>}
      <label className={styles.formField}>Company<input className={styles.input} value={f.company} onChange={(e) => setF({ ...f, company: e.target.value })} /></label>
      <label className={styles.formField}>Email<input className={styles.input} type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></label>
      <label className={styles.formField}>Status<select className={styles.select} value={f.tag} onChange={(e) => setF({ ...f, tag: e.target.value as CrmTag })}>{allTags.map((t) => <option key={t}>{t}</option>)}</select></label>
      <label className={styles.formField}>Owner<select className={styles.select} value={f.owner} onChange={(e) => setF({ ...f, owner: e.target.value })}>{[...new Set([currentUser, ...owners.map((o) => o.name)])].map((o) => <option key={o}>{o}</option>)}</select></label>
      <div><Button type="submit">Add contact</Button></div>
    </form>
  )
}
