/** Demo scene: narrowing and sorting a support queue. All tickets are sample data. */
import { useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowUpDown, CalendarDays, CircleDot, Flag, Tag, Type, UserRound } from 'lucide-react'
import { duration, iconSize } from '../../../design-system/tokens/tokens'
import { fade, transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { v2Avatar } from '../../../utilities/arc/v2-avatars'
import { Button } from '../../actions/button/button'
import { DropdownMenu } from '../../overlays/dropdown-menu/dropdown-menu'
import { Switch } from '../../inputs/switch/switch'
import { AnimatedCounter } from '../animated-counter/animated-counter'
import { Avatar } from '../avatar/avatar'
import { Badge } from '../badge/badge'
import { FilterToolbar, filterOperators, type FilterChip, type FilterField } from './filter-toolbar'
import s from './filter-toolbar-demo.module.css'

const people = ['Priya Nair', 'Hana Sato', 'Tomás Rivera', 'Amara Okoye', 'Jonas Weber', 'Lucía Ferrer']
const customers = ['Dana Ortiz', 'Ben Carter', 'Mei Tanaka', 'Luis Romero', 'Sam Okafor', 'Ines Duarte', 'Kofi Mensah', 'Elena Petrova', 'Noah Fischer', 'Aisha Rahman']
const subjects: [string, string][] = [
  ['Charged twice for March', 'Billing'], ['Cannot export audit logs', 'Access'], ['SSO setup for Okta', 'Access'], ['Invoice is missing our VAT number', 'Billing'],
  ['Webhooks arrive out of order', 'API'], ['Raise the rate limit on our key', 'API'], ['Refund for the unused seats on the annual plan', 'Billing'], ['Two-factor codes never arrive by text message', 'Access'],
  ['Dashboard charts stay empty after the import', 'Reporting'], ['Schedule the weekly summary for Monday morning', 'Reporting'], ['Pagination skips records at the page boundary', 'API'], ['Change the billing contact', 'Billing'],
  ['Invited teammate sees an expired link', 'Access'], ['CSV export drops the currency column', 'Reporting'], ['Request: sandbox keys for contractors', 'API'], ['Upgrade proration looks wrong', 'Billing'],
  ['Cannot remove a former employee', 'Access'], ['Custom date ranges reset on reload', 'Reporting'], ['Timeouts on bulk update calls', 'API'], ['Tax ID rejected for a Brazilian entity', 'Billing'],
  ['SCIM sync creates duplicate users', 'Access'], ['Scheduled report went out twice', 'Reporting'], ['Idempotency keys expire too early', 'API'], ['Receipts show the old company name', 'Billing'],
  ['Password reset email lands in spam', 'Access'], ['Add a percentage view to the funnel chart', 'Reporting'], ['Webhook signature fails after secret rotation', 'API'], ['Card declined although the bank approved it', 'Billing'],
  ['Role change did not remove admin access', 'Access'], ['Quarterly report is missing March', 'Reporting'], ['Sandbox and live keys look identical', 'API'], ['Credit note for a cancelled add-on', 'Billing'],
  ['Login loop on the mobile browser', 'Access'], ['Share a dashboard with a read-only link', 'Reporting'], ['Search endpoint returns stale results', 'API'], ['Invoice PDF cuts off long addresses', 'Billing'],
]
const statuses = ['Open', 'Waiting', 'Solved']
const priorities = ['Urgent', 'Normal', 'Low']
const tickets = subjects.map(([title, topic], index) => ({
  id: 1100 - index * 3,
  created: `2026-03-${String(18 - Math.floor(index / 2.2)).padStart(2, '0')}`,
  title,
  topic,
  customer: customers[(index * 3) % customers.length]!,
  status: statuses[index % 3 === 0 ? 2 : index % 4 === 1 ? 1 : 0]!,
  priority: priorities[index % 9 === 0 ? 0 : index % 5 === 0 ? 2 : 1]!,
  owner: people[(index * 5 + 1) % people.length]!,
}))
type Ticket = (typeof tickets)[number]
type Key = 'status' | 'priority' | 'owner' | 'topic'
type Sort = 'Newest' | 'Oldest' | 'Priority'
const sorts: Sort[] = ['Newest', 'Oldest', 'Priority']
const icon = (Glyph: typeof Tag) => <Glyph size={iconSize.sm} aria-hidden="true" />
const statusDot = (status: string) => <span className={s.dot} data-status={status} aria-hidden="true" />
const face = (name: string) => <Avatar name={name} src={v2Avatar(name)} size="sm" className={s.face} />

/** A filter's own chip never narrows its own counts, so the counts say what each choice would add. */
function matches(ticket: Ticket, filters: FilterChip[], skip?: string) {
  return filters.every((filter) => {
    if (filter.id === skip) return true
    const op = filter.operator
    if (filter.id === 'title') {
      const hay = ticket.title.toLowerCase(), needle = (filter.value ?? '').toLowerCase()
      return op === 'not-contains' ? !hay.includes(needle) : op === 'is' ? hay === needle : hay.includes(needle)
    }
    if (filter.id === 'created') {
      const day = filter.date ?? ''
      if (op === 'before') return ticket.created < day
      if (op === 'after') return ticket.created > day
      if (op === 'between') return ticket.created >= day && ticket.created <= (filter.dateEnd ?? day)
      return ticket.created === day
    }
    const value = ticket[filter.id as Key]
    const chosen = filter.values ?? [filter.value ?? '']
    const hit = chosen.includes(value)
    return op === 'none' || op === 'not' ? !hit : hit
  })
}

const initial: FilterChip[] = [
  { id: 'status', label: 'Status', value: 'Open', values: ['Open'], operator: 'any' },
  { id: 'owner', label: 'Owner', value: 'Priya Nair', values: ['Priya Nair'], operator: 'any' },
]

export function FilterToolbarDemo() {
  const reduced = useReducedMotion() ?? false
  const [filters, setFilters] = useState(initial)
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<Sort>('Newest')
  // A ref, so flipping it never restarts a lookup that is already open.
  const failing = useRef(false)
  const [fail, setFail] = useState(false)
  const needle = query.trim().toLowerCase()
  const found = tickets.filter((t) => matches(t, filters) && (!needle || [t.id, t.title, t.customer].join(' ').toLowerCase().includes(needle)))
  const shown = sort === 'Priority' ? [...found].sort((a, b) => priorities.indexOf(a.priority) - priorities.indexOf(b.priority)) : sort === 'Oldest' ? [...found].reverse() : found
  const signature = JSON.stringify(filters)
  // A row that stays slides to its new place only when the trip is short. A long trip would drag it across the
  // other rows, so it takes a new key and fades in where it lands.
  const order = shown.map((t) => t.id).join()
  const [travel, setTravel] = useState(() => ({ order, ids: shown.map((t) => t.id), trips: {} as Record<number, number> }))
  if (travel.order !== order) {
    const from = new Map(travel.ids.map((id, index) => [id, index]))
    const trips = { ...travel.trips }
    shown.forEach((t, index) => { const was = from.get(t.id); if (was !== undefined && Math.abs(was - index) > 2) trips[t.id] = (trips[t.id] ?? 0) + 1 })
    setTravel({ order, ids: shown.map((t) => t.id), trips })
  }
  // Derived from the data and the other filters, so the counts follow the list.
  const fields = useMemo<FilterField[]>(() => {
    const others = JSON.parse(signature) as FilterChip[]
    const counted = (key: Key, mark?: (value: string) => React.ReactNode) => (list: string[]) => list.map((value) => ({ value, icon: mark?.(value), hint: tickets.filter((t) => t[key] === value && matches(t, others, key)).length }))
    return [
      { id: 'status', label: 'Status', type: 'multi', icon: icon(CircleDot), operators: filterOperators('multi'), searchable: false, options: counted('status', statusDot)(statuses) },
      { id: 'priority', label: 'Priority', type: 'multi', icon: icon(Flag), operators: filterOperators('multi'), searchable: false, options: counted('priority')(priorities) },
      {
        id: 'owner', label: 'Owner', type: 'multi', icon: icon(UserRound), operators: filterOperators('multi'),
        // Simulated request: a real list would call the server here and honour the abort signal.
        loadOptions: (text, signal) => new Promise((resolve, reject) => {
          const timer = window.setTimeout(() => {
            if (failing.current) reject(new Error('Simulated failure'))
            else resolve(counted('owner', face)(people.filter((name) => name.toLowerCase().includes(text.toLowerCase()))))
          }, 420)
          signal.addEventListener('abort', () => { window.clearTimeout(timer); reject(new DOMException('Aborted', 'AbortError')) })
        }),
      },
      { id: 'topic', label: 'Topic', icon: icon(Tag), operators: filterOperators('select'), options: counted('topic')([...new Set(tickets.map((t) => t.topic))]) },
      { id: 'title', label: 'Subject', type: 'text', icon: icon(Type), operators: filterOperators('text') },
      { id: 'created', label: 'Created', type: 'date', icon: icon(CalendarDays), operators: filterOperators('date'), initialMonth: new Date(2026, 2, 1) },
    ]
  }, [signature])
  const reset = () => { setFilters([]); setQuery('') }
  // Leaving rows clear at once, the rest slide up, and arriving rows wait until there is room for them.
  const move = reduced ? { duration: 0 } : transitions.layout
  const row = {
    initial: fade.initial,
    animate: fade.animate,
    exit: { opacity: 0, transition: reduced ? { duration: 0 } : transitions.instant },
    transition: { ...fade.transition, delay: reduced ? 0 : duration.fast, layout: move },
  }
  const hidden = tickets.length - shown.length
  return (
    <div className={s.scene}>
      <section className={s.card} aria-label="Support tickets">
        <header>
          <h2 className={s.title}>Support tickets</h2>
          <p className={s.sub}>
            <span className={s.srOnly}>{`${shown.length} of ${tickets.length} sample tickets`}</span>
            {/* The wheel and its sentence are siblings, so only the line above reads as the full sentence. */}
            <span aria-hidden="true" className={s.roll}><AnimatedCounter value={shown.length} size="sm" /></span>
            <span aria-hidden="true">{` of ${tickets.length} sample tickets`}</span>
          </p>
        </header>
        <FilterToolbar
          variant="plain"
          filters={filters}
          resultCount={shown.length}
          search={{ value: query, onChange: setQuery, label: 'Search tickets', placeholder: 'Title, customer or number', maxWidth: 17 }}
          onRemove={(id) => setFilters((all) => all.filter((f) => f.id !== id))}
          onClearAll={() => setFilters([])}
          onReorder={setFilters}
          addFilter={{ fields, onAdd: (chip) => setFilters((all) => (all.some((f) => f.id === chip.id) ? all.map((f) => (f.id === chip.id ? chip : f)) : [...all, chip])) }}
        >
          <DropdownMenu label={sort} title="Sort tickets by" icon={<ArrowUpDown size={iconSize.sm} aria-hidden="true" />} items={sorts.map((value) => ({ label: value, checked: sort === value, onSelect: () => setSort(value) }))} />
        </FilterToolbar>
        <motion.ul className={s.list} layoutScroll aria-label="Tickets">
          <AnimatePresence initial={false} mode="popLayout">
            {shown.map((t) => (
              <motion.li key={`${t.id}-${travel.trips[t.id] ?? 0}`} className={s.item} layout={reduced ? false : 'position'} {...row}>
                <span className={s.state} title={t.status}>{statusDot(t.status)}<span className={s.srOnly}>{t.status}</span></span>
                <span className={s.what}>
                  <strong title={t.title}>{t.title}</strong>
                  <span>#{t.id} &middot; {t.customer} &middot; Mar {Number(t.created.slice(-2))}</span>
                </span>
                {t.priority === 'Urgent' && <Badge tone="danger">Urgent</Badge>}
                <span className={s.owner} title={`Owner: ${t.owner}`}>{face(t.owner)}</span>
              </motion.li>
            ))}
            {shown.length > 0 && hidden > 0 && (
              <motion.li key="hidden" className={s.hidden} layout={reduced ? false : 'position'} {...fade} transition={{ ...fade.transition, layout: move }}>
                {hidden} {hidden === 1 ? 'ticket' : 'tickets'} hidden by filters
              </motion.li>
            )}
            {!shown.length && (
              <motion.li key="empty" className={s.empty} {...fade}>
                <p>No tickets match these filters.</p>
                <Button size="sm" variant="secondary" onClick={reset}>Reset filters</Button>
              </motion.li>
            )}
          </AnimatePresence>
        </motion.ul>
      </section>
      <div className={s.simulate}>
        <Switch label="Fail the owner lookup (simulated)" checked={fail} onCheckedChange={(next) => { setFail(next); failing.current = next }} />
      </div>
    </div>
  )
}
