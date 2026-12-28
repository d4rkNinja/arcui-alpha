'use client'
import { iconSize } from '../../../design-system/tokens/tokens'
import { useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Users } from 'lucide-react'
import { transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { cx } from '../../../utilities/cx'
import { FilterBuilder, type FilterField, type FilterRow } from './filter-builder'
import s from './filter-builder.module.css'

const fields: FilterField[] = [
  { id: 'name', label: 'Name', type: 'text' },
  { id: 'plan', label: 'Plan', type: 'select', options: ['Free', 'Pro', 'Team'] },
  { id: 'seats', label: 'Seats', type: 'number' },
  { id: 'created', label: 'Created', type: 'date' },
]

const startRows: FilterRow[] = [
  { id: 'row-1', field: 'plan', operator: 'is', value: 'Pro', join: 'and' },
  { id: 'row-2', field: 'seats', operator: 'gte', value: '5', join: 'and' },
  { id: 'row-3', field: 'name', operator: 'contains', value: 'lee', join: 'or' },
]

type Account = { name: string; plan: string; seats: number; created: string }
const accounts: Account[] = [
  { name: 'Lee & Sons Millinery', plan: 'Pro', seats: 9, created: '2024-02-11' },
  { name: 'Northwind Textiles', plan: 'Pro', seats: 14, created: '2024-05-03' },
  { name: 'Alden Booth', plan: 'Free', seats: 1, created: '2025-01-19' },
  { name: 'Leeward Ferries', plan: 'Team', seats: 32, created: '2023-11-30' },
  { name: 'Marisol Finch', plan: 'Pro', seats: 3, created: '2025-04-08' },
  { name: 'Bracken Coffee', plan: 'Free', seats: 2, created: '2024-09-14' },
  { name: 'Hollis Green', plan: 'Team', seats: 21, created: '2024-06-22' },
  { name: 'Peerless Type', plan: 'Pro', seats: 6, created: '2024-12-01' },
]

const text = (a: string, b: string) => a.toLowerCase().includes(b.toLowerCase())
function rowMatches(row: FilterRow, account: Account): boolean {
  const raw = account[row.field as keyof Account]
  if (raw === undefined) return true
  if (row.field === 'seats') {
    const value = Number(row.value)
    if (Number.isNaN(value) || row.value.trim() === '') return true
    const seats = account.seats
    switch (row.operator) {
      case 'is': return seats === value
      case 'is-not': return seats !== value
      case 'gt': return seats > value
      case 'lt': return seats < value
      case 'gte': return seats >= value
      case 'lte': return seats <= value
      default: return true
    }
  }
  if (row.field === 'created') {
    if (!row.value) return true
    switch (row.operator) {
      case 'is': return account.created === row.value
      case 'before': return account.created < row.value
      case 'after': return account.created > row.value
      default: return true
    }
  }
  const value = String(raw)
  switch (row.operator) {
    case 'contains': return text(value, row.value)
    case 'not-contains': return !text(value, row.value)
    case 'is': return value.toLowerCase() === row.value.toLowerCase()
    case 'is-not': return value.toLowerCase() !== row.value.toLowerCase()
    case 'starts': return value.toLowerCase().startsWith(row.value.toLowerCase())
    default: return true
  }
}

function matching(rows: FilterRow[], account: Account): boolean {
  let result: boolean | null = null
  for (const row of rows) {
    if (row.value.trim() === '') continue
    const hit = rowMatches(row, account)
    result = result === null ? hit : row.join === 'and' ? result && hit : result || hit
  }
  return result ?? true
}

const shortDate = (iso: string) => {
  const [year, month, day] = iso.split('-').map(Number)
  return new Date(year, month - 1, day).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

/** The reference state: the builder above the account list it filters, so every edit rewrites the results underneath. */
export function FilterBuilderDemo() {
  const reduced = useReducedMotion()
  const [rows, setRows] = useState<FilterRow[]>(startRows)
  const matches = useMemo(() => accounts.filter((account) => matching(rows, account)), [rows])
  return (
    <div className={s.demo} data-house="">
      <div className={s.demoHead}>
        <h3 className={s.demoTitle}><Users size={iconSize.md} aria-hidden="true" />Customer accounts</h3>
        <span className={s.demoCount}>{matches.length} of {accounts.length} shown</span>
      </div>
      <FilterBuilder fields={fields} defaultRows={startRows} onChange={(next) => setRows(next)} />
      <section className={s.results} aria-label="Matching accounts" aria-live="polite">
        <ul className={s.resultList}>
          <AnimatePresence initial={false}>
            {matches.map((account) => (
              <motion.li
                key={account.name}
                className={s.result}
                initial={reduced ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={reduced ? transitions.instant : transitions.enter}
              >
                <span className={s.resultMain}>
                  <strong className={s.resultName}>{account.name}</strong>
                  <span className={s.resultMeta}>Joined {shortDate(account.created)}</span>
                </span>
                <span className={s.resultAside}>
                  <span className={s.resultSeats}>{account.seats} {account.seats === 1 ? 'seat' : 'seats'}</span>
                  <span className={cx(s.plan, account.plan === 'Pro' && s.planPro, account.plan === 'Team' && s.planTeam)}>{account.plan}</span>
                </span>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
        {!matches.length && <p className={s.noResults}>No account matches every filter. Loosen one or clear them all.</p>}
      </section>
      <p className={s.muted}>Sample records. The list is filtered in the browser and nothing is queried.</p>
    </div>
  )
}
