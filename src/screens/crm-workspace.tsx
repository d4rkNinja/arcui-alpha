'use client'
import { AnimatePresence, LayoutGroup, motion } from 'motion/react'
import { ArrowDown, ArrowUp, ChevronRight, Columns3, Copy, PanelTop, Phone, Plus, Search, Star, X } from 'lucide-react'
import { useId, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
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
import styles from './crm-workspace.module.css'

export type { CrmActivity, CrmContact, CrmDeal, CrmOwner, CrmTag, CrmTask } from './crm-workspace-data'
export type CrmPage = 'people' | 'companies' | 'deals' | 'tasks'
export type CrmView = 'all' | 'mine' | 'starred' | 'cold'

export interface CrmWorkspaceProps {
  /** Controlled contacts. Pair with onContactsChange. */
  contacts?: CrmContact[]
  /** Initial contacts when uncontrolled. */
  defaultContacts?: CrmContact[]
  /** Called with the full list after any change: a call, a note, a star, a status or owner change, a contract moving stage or a new person. */
  onContactsChange?: (contacts: CrmContact[]) => void
  /** Contract stages in order. The last one counts as won. */
  stages?: string[]
  /** Controlled id of the person shown in the record panel. */
  selectedId?: string
  /** Initial selection when uncontrolled. */
  defaultSelectedId?: string
  /** Called when a row is clicked or reached with the arrow keys. */
  onSelectedChange?: (id: string) => void
  /** The signed in user: author of notes and calls, and the owner behind My contacts. */
  currentUser?: string
  /** Address shown beside the signed in user. */
  currentUserEmail?: string
  /** Owners for the filter and owner menus. */
  owners?: CrmOwner[]
  /** Initial tasks for the Tasks page and the follow ups list. */
  defaultTasks?: CrmTask[]
  /** Called when a task is added or checked off. */
  onTasksChange?: (tasks: CrmTask[]) => void
  /** ISO day that relative dates, Going cold and overdue tasks are measured from. */
  today?: string
  /** Team name in the header. */
  workspace?: string
  /** Closed won target shown on the Contracts page. */
  monthlyTarget?: number
  /** Saved list the people table opens on. */
  defaultView?: CrmView
  /** Page the screen opens on. */
  defaultPage?: CrmPage
  /** ISO currency for contract amounts. */
  currency?: string
  /** Locale for number formatting. */
  locale?: string
  /** Name of the people page. */
  title?: string
  /** Extra class on the root. */
  className?: string
}

type SortKey = 'name' | 'company' | 'pipeline' | 'touch'
type ColKey = 'company' | 'pipeline' | 'touch' | 'owner'
const tagClass: Record<CrmTag, string> = { Customer: styles.tagCustomer, Lead: styles.tagLead, Partner: '', 'At risk': styles.tagAtrisk }
/** Wording shown for each stored status. Groups on the people page run in this order. */
const tagLabel: Record<CrmTag, string> = { 'At risk': 'Needs attention', Lead: 'Scoping', Customer: 'Under contract', Partner: 'Referral partner' }
const allTags: CrmTag[] = ['At risk', 'Lead', 'Customer', 'Partner']
const colDefs: { id: ColKey; label: string; width: string }[] = [
  { id: 'company', label: 'Account', width: 'minmax(8rem, 1.1fr)' },
  { id: 'owner', label: 'Handled by', width: '7rem' },
  { id: 'pipeline', label: 'Open value', width: '7rem' },
  { id: 'touch', label: 'Quiet for', width: '5.5rem' },
]

type NavButtonProps = { label: string; count?: number; active: boolean; mark: string; reduced: boolean; onClick: () => void }

/** One entry in the section strip. The active entry carries a sliding rule. */
function NavButton({ label, count, active, mark, reduced, onClick }: NavButtonProps) {
  return (
    <button type="button" className={cx(styles.navBtn, active && styles.navBtnOn)} aria-current={active ? 'page' : undefined} onClick={onClick}>
      <span>{label}</span>
      {count !== undefined && <span className={styles.navCount}>{count}</span>}
      {active && <motion.span layoutId={mark} className={styles.navRule} transition={reduced ? transitions.instant : transitions.morph} />}
    </button>
  )
}

/** A client desk for a salvage team: clients grouped by relationship status with fold-away groups, status chips, sorting and bulk actions beside a record panel, plus Companies, Contracts and Tasks pages behind a collapsible section strip. */
export function CrmWorkspace({
  contacts: contactsProp,
  defaultContacts = sampleContacts,
  onContactsChange,
  stages = ['Enquiry', 'Survey', 'Quote', 'Contracted'],
  selectedId: selectedProp,
  defaultSelectedId,
  onSelectedChange,
  currentUser = 'Ingrid Salo',
  currentUserEmail = 'ingrid@kestrel-salvage.example',
  owners = sampleOwners,
  defaultTasks = sampleTasks,
  onTasksChange,
  today = '2026-11-12',
  workspace = 'Kestrel Salvage',
  monthlyTarget = 60000,
  defaultView = 'all',
  defaultPage = 'people',
  currency = 'USD',
  locale = 'en-US',
  title = 'Clients',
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
  const [cols, setCols] = useState<string[]>(['company', 'pipeline', 'touch'])
  const [sort, setSort] = useState<{ key: SortKey; dir: 'asc' | 'desc' }>({ key: 'touch', dir: 'asc' })
  const [folded, setFolded] = useState<CrmTag[]>([])
  const [checked, setChecked] = useState<string[]>([])
  const [selState, setSelState] = useState(defaultSelectedId ?? defaultContacts[0]?.id ?? '')
  const selectedId = selectedProp ?? selState
  const [panel, setPanel] = useState<'closed' | 'record' | 'new'>('closed')
  const [navOpen, setNavOpen] = useState(true)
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
  const groups = allTags.map((tag) => ({ tag, list: rows.filter((r) => r.tag === tag) })).filter((g) => g.list.length)
  const navRows = groups.filter((g) => !folded.includes(g.tag)).flatMap((g) => g.list)
  const quietCount = rows.filter(isCold).length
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
    const lines = [['Name', 'Account', 'Status', 'Handled by', 'Email', 'Open value'], ...rows.map((c) => [c.name, c.company, tagLabel[c.tag], c.owner, c.email, String(pipelineOf(c))])]
    const csv = lines.map((l) => l.map((v) => `"${v.replace(/"/g, '""')}"`).join(',')).join('\n')
    try { await navigator.clipboard.writeText(csv); setCopied(true); setAnnounce('List copied as CSV.') } catch { setAnnounce('Could not copy the list.') }
    later(() => setCopied(false), 1800)
  }

  const onGridKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget || !navRows.length) return
    const i = Math.max(0, navRows.findIndex((r) => r.id === selectedId))
    const go = (n: number) => { e.preventDefault(); const id = navRows[Math.max(0, Math.min(navRows.length - 1, n))].id; select(id) }
    const k = e.key.toLowerCase()
    if (e.key === 'ArrowDown' || k === 'j') go(i + 1)
    else if (e.key === 'ArrowUp' || k === 'k') go(i - 1)
    else if (e.key === 'Home') go(0)
    else if (e.key === 'End') go(navRows.length - 1)
    else if (e.key === 'Enter') { e.preventDefault(); openRecord(navRows[i].id) }
    else if (e.key === ' ' || k === 'x') { e.preventDefault(); toggleCheck(navRows[i].id) }
    else if (k === 's') { e.preventDefault(); toggleStar(navRows[i]) }
    else if (e.key === 'Escape') { if (checked.length) setChecked([]); else setPanel('closed') }
  }

  const sortIcon = (k: SortKey) => sort.key === k && (sort.dir === 'asc' ? <ArrowUp size={12} aria-hidden /> : <ArrowDown size={12} aria-hidden />)
  const ariaSort = (k: SortKey) => (sort.key === k ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none')
  const fade = reduced ? transitions.instant : { duration: duration.fast, ease: easing.standard }
  const slide = reduced ? transitions.instant : transitions.collapse

  const followUps = tasks.filter((t) => !t.done).sort((a, b) => a.due.localeCompare(b.due)).slice(0, 3)

  const cellFor = (c: CrmContact, id: ColKey) => {
    if (id === 'company') return <div key={id} className={styles.cell}><span className={styles.stack}><span className={styles.line1}>{c.company || 'No account'}</span><span className={styles.sub}>{c.location}</span></span></div>
    if (id === 'owner') return <div key={id} className={styles.cell}>{c.owner}</div>
    if (id === 'pipeline') { const p = pipelineOf(c); return <div key={id} className={cx(styles.cell, styles.right, !p && styles.muted)}>{p ? fmt.format(p) : 'Nothing open'}</div> }
    const quiet = c.lastContactAt ? dayDiff(c.lastContactAt, today) : null
    return <div key={id} className={cx(styles.cell, isCold(c) && styles.cold)}>{quiet === null ? c.lastContact : quiet <= 0 ? 'Spoke today' : quiet === 1 ? '1 day' : `${quiet} days`}</div>
  }
  const headFor = (id: ColKey) => {
    const keyMap: Partial<Record<ColKey, SortKey>> = { company: 'company', pipeline: 'pipeline', touch: 'touch' }
    const k = keyMap[id]
    const label = colDefs.find((c) => c.id === id)?.label ?? id
    return <div key={id} role="columnheader" aria-sort={k ? ariaSort(k) : undefined} className={cx(styles.cell, id === 'pipeline' && styles.right)}>
      {k ? <button type="button" className={cx(styles.headBtn, sort.key === k && styles.headOn)} onClick={() => sortBy(k)}>{label}{sortIcon(k)}</button> : label}
    </div>
  }
  const toggleFold = (tag: CrmTag) => setFolded((f) => (f.includes(tag) ? f.filter((x) => x !== tag) : [...f, tag]))
  const bodyRows = 1 + groups.length + navRows.length

  const people = (
    <>
      <div className={styles.slot}>
        <AnimatePresence initial={false}>
          {checked.length === 0 ? (
            <motion.div key="filters" className={styles.slotLayer} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={fade}>
              <label className={styles.search}><Search size={14} aria-hidden /><input type="search" aria-label="Find a client" placeholder="Name, account or role" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') setQuery('') }} /></label>
              <div className={styles.chips} role="group" aria-label="Show statuses">
                {allTags.map((t) => (
                  <button key={t} type="button" className={cx(styles.chip, tagClass[t], statusSel.includes(t) && styles.chipOn)} aria-pressed={statusSel.includes(t)} onClick={() => setStatusSel((v) => (v.includes(t) ? v.filter((x) => x !== t) : [...v, t]))}>
                    {tagLabel[t]} <span className={styles.chipCount}>{contacts.filter((c) => c.tag === t).length}</span>
                  </button>
                ))}
              </div>
              <select className={styles.select} aria-label="Handled by" value={ownerSel[0] ?? ''} onChange={(e) => setOwnerSel(e.target.value ? [e.target.value] : [])}>
                <option value="">Everyone</option>
                {owners.map((o) => <option key={o.name} value={o.name}>{o.name}</option>)}
              </select>
              <FilterMenu label="Row details" icon={Columns3} bare badge={false} options={colDefs.map((c) => ({ id: c.id, label: c.label }))} selected={cols} onChange={setCols} />
            </motion.div>
          ) : (
            <motion.div key="bulk" className={styles.slotLayer} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={fade}>
              <span className={styles.bulkCount} role="status">{checked.length} selected</span>
              <select className={styles.select} aria-label="Set status for selected" value="" onChange={(e) => { if (!e.target.value) return; commit(contacts.map((c) => (checked.includes(c.id) ? { ...c, tag: e.target.value as CrmTag } : c))); setAnnounce(`Status set for ${checked.length} people.`) }}>
                <option value="">Set status</option>
                {allTags.map((t) => <option key={t} value={t}>{tagLabel[t]}</option>)}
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
        <div ref={gridRef} className={cx(styles.grid, checked.length > 0 && styles.anyChecked)} role="grid" aria-label="Clients by status" aria-rowcount={bodyRows} tabIndex={0} aria-activedescendant={navRows.some((r) => r.id === selectedId) ? `${uid}-row-${selectedId}` : undefined} onKeyDown={onGridKey} style={{ ['--cols' as string]: gridCols }}>
          <div role="row" className={cx(styles.gridRow, styles.head)}>
            <div role="columnheader" className={cx(styles.cell, styles.check)}><input type="checkbox" aria-label="Select all" checked={rows.length > 0 && rows.every((r) => checked.includes(r.id))} onChange={(e) => setChecked(e.target.checked ? rows.map((r) => r.id) : [])} /></div>
            <div role="columnheader" aria-sort={ariaSort('name')} className={styles.cell}><button type="button" className={cx(styles.headBtn, sort.key === 'name' && styles.headOn)} onClick={() => sortBy('name')}>Client{sortIcon('name')}</button></div>
            {visibleCols.map((c) => headFor(c.id))}
          </div>
          {groups.map((g) => {
            const open = !folded.includes(g.tag)
            const sum = g.list.reduce((n, c) => n + pipelineOf(c), 0)
            return (
              <div key={g.tag} role="rowgroup" aria-label={tagLabel[g.tag]} className={styles.group}>
                <div role="row" className={styles.groupHead}>
                  <div role="gridcell" className={styles.groupCell}>
                    <button type="button" className={styles.groupBtn} aria-expanded={open} aria-label={`${tagLabel[g.tag]}, ${g.list.length} ${g.list.length === 1 ? 'client' : 'clients'}`} onClick={() => toggleFold(g.tag)}>
                      <motion.span className={styles.chev} initial={false} animate={{ rotate: open ? 90 : 0 }} transition={fade}><ChevronRight size={12} aria-hidden /></motion.span>
                      <span className={cx(styles.status, tagClass[g.tag])}>{tagLabel[g.tag]}</span>
                      <span className={styles.muted}>{g.list.length}</span>
                    </button>
                    <span className={styles.groupSum}>{sum ? fmt.format(sum) : 'Nothing open'}</span>
                  </div>
                </div>
                <AnimatePresence initial={false}>
                  {open && (
                    <motion.div key="rows" className={styles.body} initial={reduced ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={slide}>
                      {g.list.map((c) => (
                        <div key={c.id} id={`${uid}-row-${c.id}`} role="row" aria-selected={checked.includes(c.id)} aria-current={panel === 'record' && selectedId === c.id ? 'true' : undefined} className={cx(styles.gridRow, selectedId === c.id && styles.rowSelected, checked.includes(c.id) && styles.rowChecked)} onClick={() => openRecord(c.id)}>
                          <div role="gridcell" className={cx(styles.cell, styles.check)} onClick={(e) => e.stopPropagation()}><input type="checkbox" aria-label={`Select ${c.name}`} checked={checked.includes(c.id)} onChange={() => toggleCheck(c.id)} tabIndex={-1} /></div>
                          <div role="gridcell" className={cx(styles.cell, styles.person)}>
                            <img className={styles.avatar} src={v2Avatar(c.name)} alt="" />
                            <span className={styles.stack}><span className={cx(styles.line1, styles.personName)}>{c.name}</span><span className={styles.sub}>{c.role}</span></span>
                            <button type="button" tabIndex={-1} className={cx(styles.starBtn, !c.starred && styles.starOff)} aria-pressed={!!c.starred} aria-label={`${c.starred ? 'Remove' : 'Add'} ${c.name} ${c.starred ? 'from' : 'to'} favorites`} onClick={(e) => { e.stopPropagation(); toggleStar(c) }}><Star size={13} fill={c.starred ? 'currentColor' : 'none'} aria-hidden /></button>
                          </div>
                          {visibleCols.map((col) => cellFor(c, col.id))}
                        </div>
                      ))}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )
          })}
          {!rows.length && <p className={styles.empty}>No clients match these filters.</p>}
        </div>
      </div>
      <div className={styles.foot}>
        <span className={styles.count}>{groups.length} {groups.length === 1 ? 'group' : 'groups'}, {quietCount} quiet for two weeks or more</span>
        <button type="button" className={styles.footBtn} onClick={copyCsv}><Copy size={12} aria-hidden />{copied ? 'Copied' : 'Copy list as CSV'}</button>
        <span className={styles.count}>Open value <InlineCounter value={totalPipeline} prefix="$" /> across {rows.length} clients</span>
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
      <div className={styles.stages}>
        {stages.map((s, si) => {
          const items = contacts.flatMap((c) => c.deals.filter((d) => d.stage === si).map((d) => ({ c, d })))
          const subtotal = items.reduce((n, { d }) => n + d.amount, 0)
          return (
            <section key={s} className={styles.stage} aria-label={s}>
              <h3 className={styles.stageHead}><span>{s}</span><span className={styles.muted}>{items.length} · {fmt.format(subtotal)}</span></h3>
              {items.map(({ c, d }) => (
                <motion.article key={d.id} layout={!reduced} transition={reduced ? transitions.instant : transitions.layout} className={styles.line}>
                  <span className={styles.lineName}>{d.name}</span>
                  <span className={styles.cardMeta}>{c.name}, {c.company}</span>
                  <span className={styles.lineAmount}>{fmt.format(d.amount)}</span>
                  <div className={styles.cardActions}>
                    <button type="button" className={styles.mini} disabled={si === 0} aria-label={`Move ${d.name} to ${stages[si - 1] ?? s}`} onClick={() => moveDeal(c, d.id, -1)}>Back</button>
                    <button type="button" className={styles.mini} disabled={si === lastStage} aria-label={`Move ${d.name} to ${stages[si + 1] ?? s}`} onClick={() => moveDeal(c, d.id, 1)}>Advance</button>
                  </div>
                </motion.article>
              ))}
              {!items.length && <p className={styles.stageEmpty}>No contracts at this stage.</p>}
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
      <div role="table" aria-label="Companies" className={cx(styles.grid, styles.plainGrid)} style={{ ['--cols' as string]: 'minmax(8rem, 1.2fr) minmax(8rem, 2fr) 7.5rem' }}>
        <div role="row" className={cx(styles.gridRow, styles.head)}><div role="columnheader">Company</div><div role="columnheader">People</div><div role="columnheader" className={styles.right}>Open pipeline</div></div>
        <div className={styles.body} role="rowgroup">
          {companies.map((co) => (
            <div key={co.name} role="row" className={styles.gridRow}>
              <div role="cell" className={styles.cell}>{co.name}</div>
              <div role="cell" className={styles.cell}>{co.list.map((c) => c.name).join(', ')}</div>
              <div role="cell" className={cx(styles.cell, styles.right, !co.pipe && styles.muted)}>{co.pipe ? fmt.format(co.pipe) : 'No open deals'}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )

  const pageTitle = page === 'people' ? title : page === 'companies' ? 'Companies' : page === 'deals' ? 'Contracts' : 'Tasks'
  const showPanel = page === 'people' && panel !== 'closed' && (panel === 'new' || !!selected)
  const panelLabel = panel === 'new' ? 'New client' : 'Client record'

  return (
    <div className={cx(styles.root, className)} data-house role="region" aria-label={`${workspace} client desk`}>
      <header className={styles.header}>
        <button type="button" className={styles.iconButton} aria-label={navOpen ? 'Hide navigation' : 'Show navigation'} aria-expanded={navOpen} aria-controls={`${uid}-nav`} onClick={() => setNavOpen((v) => !v)}>
          <PanelTop size={16} aria-hidden />
        </button>
        <h1 className={styles.title}>{pageTitle}</h1>
        <span className={styles.meta}>{workspace}</span>
        <div className={styles.actions}>
          {page === 'people' && (
            <Button size="sm" onClick={() => setPanel('new')}><Plus size={14} aria-hidden />Add client</Button>
          )}
        </div>
      </header>

      <AnimatePresence initial={false}>
        {navOpen && (
          <motion.div key="nav" id={`${uid}-nav`} className={styles.navWrap} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={slide}>
            <LayoutGroup id={uid}>
              <nav className={styles.nav} aria-label="Sections">
                <div className={styles.navRow}>
                  <NavButton label={title} count={contacts.length} active={page === 'people' && view === 'all'} mark="page" reduced={reduced} onClick={() => goPage('people')} />
                  <NavButton label="Companies" count={counts.companies} active={page === 'companies'} mark="page" reduced={reduced} onClick={() => goPage('companies')} />
                  <NavButton label="Contracts" count={counts.deals} active={page === 'deals'} mark="page" reduced={reduced} onClick={() => goPage('deals')} />
                  <NavButton label="Tasks" count={counts.tasks} active={page === 'tasks'} mark="page" reduced={reduced} onClick={() => goPage('tasks')} />
                  <span className={styles.spacer} />
                  <button type="button" className={styles.follow} aria-expanded={followOpen} onClick={() => setFollowOpen((v) => !v)}>
                    <span>Follow ups</span>
                    <motion.span className={styles.chev} animate={{ rotate: followOpen ? 90 : 0 }} transition={fade}><ChevronRight size={12} aria-hidden /></motion.span>
                  </button>
                </div>
                <div className={styles.navRow}>
                  <span className={styles.navLabel}>Saved lists</span>
                  <NavButton label="My contacts" count={counts.mine} active={page === 'people' && view === 'mine'} mark="list" reduced={reduced} onClick={() => goPage('people', 'mine')} />
                  <NavButton label="Favorites" count={counts.starred} active={page === 'people' && view === 'starred'} mark="list" reduced={reduced} onClick={() => goPage('people', 'starred')} />
                  <NavButton label="Going cold" count={counts.cold} active={page === 'people' && view === 'cold'} mark="list" reduced={reduced} onClick={() => goPage('people', 'cold')} />
                </div>
              </nav>
            </LayoutGroup>
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence initial={false}>
        {followOpen && (
          <motion.ul key="follow" className={styles.followList} aria-label="Follow ups" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={slide}>
            {followUps.map((t) => {
              const who = contacts.find((c) => c.id === t.contactId)
              return (
                <li key={t.id}>
                  <button type="button" className={styles.followBtn} onClick={() => { goPage('people'); if (who) openRecord(who.id) }}>
                    <span>{t.title}</span>
                    <span className={styles.muted}>{who?.name} · {dayDiff(t.due, today) > 0 ? 'Overdue' : formatDay(t.due, today)}</span>
                  </button>
                </li>
              )
            })}
            {!followUps.length && <li className={styles.followNone}>Nothing to follow up.</li>}
          </motion.ul>
        )}
      </AnimatePresence>

      <div className={cx(styles.split, showPanel && styles.splitOpen)}>
        <div className={styles.page}>
          {page === 'people' ? people : page === 'companies' ? companiesPage : page === 'deals' ? dealsPage : tasksPage}
        </div>
        <AnimatePresence initial={false}>
          {showPanel && (
            <motion.aside key="panel" className={styles.panel} aria-label={panelLabel} initial={reduced ? { opacity: 0 } : { opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={reduced ? { opacity: 0 } : { opacity: 0, x: 16, transition: transitions.exit }} transition={reduced ? transitions.instant : transitions.enter}>
              {panel === 'new'
                ? <NewPerson key="new" owners={owners} currentUser={currentUser} onClose={() => setPanel('closed')} onCreate={(c) => { commit([c, ...contacts]); select(c.id); setPanel('record'); setAnnounce(`${c.name} added.`) }} idBase={`${uid}-n${contacts.length}`} today={today} />
                : selected ? <RecordPanel key={selected.id} c={selected} stages={stages} owners={owners} today={today} fmt={fmt} onClose={() => setPanel('closed')} onUpdate={(patch) => update(selected.id, patch)} onMove={(dealId, dir) => moveDeal(selected, dealId, dir)} onAnnounce={setAnnounce} addActivity={(a) => addActivity(selected, a)} reduced={reduced} later={later} currentUser={currentUser} email={currentUserEmail} /> : null}
            </motion.aside>
          )}
        </AnimatePresence>
      </div>
      <span className={styles.live} role="status" aria-live="polite">{announce}</span>
    </div>
  )
}

function PanelClose({ onClick }: { onClick: () => void }) {
  return <button type="button" className={styles.iconButton} aria-label="Close panel" onClick={onClick}><X size={16} aria-hidden /></button>
}

type RecordProps = {
  c: CrmContact
  stages: string[]
  owners: CrmOwner[]
  today: string
  fmt: Intl.NumberFormat
  currentUser: string
  email: string
  reduced: boolean
  later: (fn: () => void, ms: number) => void
  onClose: () => void
  onUpdate: (patch: Partial<CrmContact>) => void
  onMove: (dealId: string, dir: 1 | -1) => void
  onAnnounce: (text: string) => void
  addActivity: (a: Omit<CrmActivity, 'id' | 'date' | 'author'>) => CrmActivity
}

function RecordPanel({ c, stages, owners, today, fmt, currentUser, email, reduced, later, onClose, onUpdate, onMove, onAnnounce, addActivity }: RecordProps) {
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
        <div className={styles.recTitle}><h2 className={styles.recName}>{c.name}</h2><p className={styles.recSub}>{c.role}, {c.company || 'Not added'}</p></div>
        <PanelClose onClick={onClose} />
      </div>
      <div className={styles.recBody}>
        <div className={styles.quick}>
          <Button size="sm" variant="secondary" onClick={copyEmail} className={styles.wide}><Copy size={14} aria-hidden />{copied ? 'Copied' : 'Copy email'}</Button>
          <Button size="sm" variant="secondary" onClick={logCall}><Phone size={14} aria-hidden />Log call</Button>
          <Button size="sm" variant="secondary" aria-pressed={!!c.starred} onClick={() => onUpdate({ starred: !c.starred })}><Star size={14} fill={c.starred ? 'currentColor' : 'none'} aria-hidden />Favorite</Button>
        </div>
        <dl className={styles.fields}>
          <div className={styles.fieldRow}><dt>Status</dt><dd><select className={styles.select} aria-label="Status" value={c.tag} onChange={(e) => onUpdate({ tag: e.target.value as CrmTag })}>{allTags.map((t) => <option key={t} value={t}>{tagLabel[t]}</option>)}</select></dd></div>
          <div className={styles.fieldRow}><dt>Handled by</dt><dd><select className={styles.select} aria-label="Handled by" value={c.owner} onChange={(e) => onUpdate({ owner: e.target.value })}>{[...new Set([c.owner, ...owners.map((o) => o.name)])].map((o) => <option key={o}>{o}</option>)}</select></dd></div>
          <div className={styles.fieldRow}><dt>Email</dt><dd>{c.email}</dd></div>
          <div className={styles.fieldRow}><dt>Phone</dt><dd>{c.phone}</dd></div>
          <div className={styles.fieldRow}><dt>Port</dt><dd>{c.location}</dd></div>
        </dl>
        <LayoutGroup id={uid}>
          <div className={styles.sections} role="tablist" aria-label="Record sections" onKeyDown={onSectionKey}>
            {(['timeline', 'deals'] as const).map((s) => (
              <button key={s} type="button" role="tab" aria-selected={section === s} tabIndex={section === s ? 0 : -1} className={cx(styles.section, section === s && styles.sectionOn)} onClick={() => setSection(s)}>
                {s === 'timeline' ? 'Timeline' : `Deals ${c.deals.length}`}
                {section === s && <motion.span layoutId="rec-rule" className={styles.navRule} transition={reduced ? transitions.instant : transitions.morph} />}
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
          <div className={styles.dealList}>
            {c.deals.map((d) => (
              <div key={d.id} className={styles.dealRow}>
                <span>{d.name}</span>
                <span className={styles.cardMeta}>{fmt.format(d.amount)} · {stages[d.stage]}</span>
                <div className={styles.track} role="img" aria-label={`Stage ${stages[d.stage]}, ${d.stage + 1} of ${stages.length}`} style={{ ['--stages' as string]: stages.length }}>
                  {stages.map((s, i) => <motion.span key={s} className={cx(styles.seg, i <= d.stage && (d.stage === stages.length - 1 ? styles.segWon : styles.segOn))} initial={reduced ? false : { scaleX: 0 }} animate={{ scaleX: 1 }} transition={reduced ? transitions.instant : { ...transitions.enter, delay: i * stagger.item }} />)}
                </div>
                <div className={styles.cardActions}>
                  <button type="button" className={styles.mini} disabled={d.stage === 0} onClick={() => onMove(d.id, -1)}>Back</button>
                  <button type="button" className={styles.mini} disabled={d.stage === stages.length - 1} onClick={() => onMove(d.id, 1)}>Advance</button>
                </div>
              </div>
            ))}
            {!c.deals.length && <p className={styles.empty}>No contracts yet.</p>}
          </div>
        )}
        <span className={styles.tlMeta}>Signed in as {currentUser}, {email}</span>
      </div>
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
      <div className={styles.recHead}><h2 className={cx(styles.recName, styles.recTitle)}>New client</h2><PanelClose onClick={onClose} /></div>
      <div className={styles.recBody}>
        <label className={styles.formField}>Name<input className={styles.input} value={f.name} aria-invalid={!!err} autoFocus onChange={(e) => { setF({ ...f, name: e.target.value }); setErr('') }} /></label>
        {err && <p role="alert" className={styles.overdue}>{err}</p>}
        <label className={styles.formField}>Company<input className={styles.input} value={f.company} onChange={(e) => setF({ ...f, company: e.target.value })} /></label>
        <label className={styles.formField}>Email<input className={styles.input} type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></label>
        <label className={styles.formField}>Status<select className={styles.select} value={f.tag} onChange={(e) => setF({ ...f, tag: e.target.value as CrmTag })}>{allTags.map((t) => <option key={t} value={t}>{tagLabel[t]}</option>)}</select></label>
        <label className={styles.formField}>Handled by<select className={styles.select} value={f.owner} onChange={(e) => setF({ ...f, owner: e.target.value })}>{[...new Set([currentUser, ...owners.map((o) => o.name)])].map((o) => <option key={o}>{o}</option>)}</select></label>
        <div><Button type="submit">Save client</Button></div>
      </div>
    </form>
  )
}
