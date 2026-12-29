/** Demo scene: narrowing a support queue with faceted filters. */
import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { CircleDot, Flag, Tag, UserRound } from 'lucide-react'
import { iconSize } from '../../design-system/tokens/tokens'
import { collapse } from '../../design-system/motion/presets'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import { Button } from '../../components/actions/button/button'
import { Avatar } from '../../components/data-display/avatar/avatar'
import { Badge, type BadgeTone } from '../../components/data-display/badge/badge'
import { FilterToolbar, type FilterChip, type FilterField } from '../../components/data-display/filter-toolbar/filter-toolbar'
import s from './filter-toolbar.module.css'

const tickets = [
  { id: 1042, title: 'Charged twice for March', customer: 'Dana Ortiz', status: 'Open', priority: 'Urgent', owner: 'Priya Nair', topic: 'Billing' },
  { id: 1041, title: 'Cannot export audit logs', customer: 'Ben Carter', status: 'Open', priority: 'Normal', owner: 'Priya Nair', topic: 'Access' },
  { id: 1038, title: 'SSO setup for Okta', customer: 'Mei Tanaka', status: 'Waiting', priority: 'Normal', owner: 'Hana Sato', topic: 'Access' },
  { id: 1036, title: 'Invoice is missing our VAT number', customer: 'Luis Romero', status: 'Open', priority: 'Normal', owner: 'Priya Nair', topic: 'Billing' },
  { id: 1031, title: 'Webhooks arrive out of order', customer: 'Sam Okafor', status: 'Solved', priority: 'Urgent', owner: 'Tomás Rivera', topic: 'API' },
  { id: 1027, title: 'Raise the rate limit on our key', customer: 'Ines Duarte', status: 'Waiting', priority: 'Low', owner: 'Tomás Rivera', topic: 'API' },
]
type Ticket = (typeof tickets)[number]
type Key = 'status' | 'priority' | 'owner' | 'topic'
const tone: Record<string, BadgeTone> = { Urgent: 'danger', Normal: 'neutral', Low: 'neutral' }
const options = (key: Key) => [...new Set(tickets.map((t) => t[key]))].map((value) => ({ value, hint: tickets.filter((t) => t[key] === value).length }))
const fields: FilterField[] = [
  { id: 'status', label: 'Status', icon: <CircleDot size={iconSize.sm} aria-hidden="true" />, options: options('status') },
  { id: 'priority', label: 'Priority', icon: <Flag size={iconSize.sm} aria-hidden="true" />, options: options('priority') },
  { id: 'owner', label: 'Owner', icon: <UserRound size={iconSize.sm} aria-hidden="true" />, options: options('owner') },
  { id: 'topic', label: 'Topic', icon: <Tag size={iconSize.sm} aria-hidden="true" />, options: options('topic') },
]
const initial: FilterChip[] = [{ id: 'status', label: 'Status', value: 'Open' }, { id: 'owner', label: 'Owner', value: 'Priya Nair' }]

export function FilterToolbarDemo() {
  const [filters, setFilters] = useState(initial)
  const shown = tickets.filter((t: Ticket) => filters.every((f) => t[f.id as Key] === f.value))
  return (
    <div className={s.scene}>
      <section className={s.card} aria-label="Support tickets">
        <header>
          <h2 className={s.title}>Support tickets</h2>
          <p className={s.sub} role="status">{shown.length} of {tickets.length} sample tickets</p>
        </header>
        <FilterToolbar
          variant="plain"
          filters={filters}
          onRemove={(id) => setFilters((all) => all.filter((f) => f.id !== id))}
          onClearAll={() => setFilters([])}
          addFilter={{ fields, onAdd: (chip) => setFilters((all) => (all.some((f) => f.id === chip.id) ? all.map((f) => (f.id === chip.id ? chip : f)) : [...all, chip])) }}
        />
        <ul className={s.list}>
          <AnimatePresence initial={false}>
            {shown.map((t) => (
              <motion.li key={t.id} className={s.item} {...collapse}>
                <div className={s.row}>
                  <Avatar name={t.customer} src={v2Avatar(t.customer)} size="md" />
                  <span className={s.what}>
                    <strong>{t.title}</strong>
                    <span>#{t.id} from {t.customer}</span>
                  </span>
                  <Badge tone={tone[t.priority]}>{t.priority}</Badge>
                </div>
              </motion.li>
            ))}
            {!shown.length && (
              <motion.li key="empty" className={s.item} {...collapse}>
                <div className={s.empty}>
                  <p>No tickets match these filters.</p>
                  <Button size="sm" variant="secondary" onClick={() => setFilters([])}>Clear filters</Button>
                </div>
              </motion.li>
            )}
          </AnimatePresence>
        </ul>
      </section>
    </div>
  )
}
