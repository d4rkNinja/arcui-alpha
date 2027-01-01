'use client'
import { useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { collapse, transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { cx } from '../../../utilities/cx'
import { Button } from '../../actions/button/button'
import { AnimatedCounter } from '../../data-display/animated-counter/animated-counter'
import { FilterBuilder, type FilterField, type FilterRow } from './filter-builder'
import s from './filter-builder.module.css'

const fields: FilterField[] = [
  { id: 'name', label: 'Name', type: 'text' },
  { id: 'plan', label: 'Plan', type: 'select', options: ['Free', 'Pro', 'Team'] },
  { id: 'seats', label: 'Seats', type: 'number' },
  { id: 'created', label: 'Created', type: 'date' },
]

const startRows: FilterRow[] = [
  { id: 'row-1', field: 'plan', operator: 'any', value: 'Pro', values: ['Pro', 'Team'], join: 'and' },
  { id: 'row-2', field: 'created', operator: 'after', value: '2025-01-01', join: 'and' },
  { id: 'row-3', field: 'name', operator: 'contains', value: 'lee', join: 'or' },
]

type Account = { name: string; plan: string; seats: number; created: string }
const accounts: Account[] = [
  { name: 'Ashlee Romero', plan: 'Pro', seats: 9, created: '2025-02-11' },
  { name: 'Northwind Labs', plan: 'Pro', seats: 14, created: '2025-05-03' },
  { name: 'Devon Park', plan: 'Free', seats: 1, created: '2026-01-19' },
  { name: 'Leeds Analytics', plan: 'Team', seats: 32, created: '2024-11-30' },
  { name: 'Priya Raman', plan: 'Pro', seats: 3, created: '2026-04-08' },
  { name: 'Harbor Studio', plan: 'Team', seats: 21, created: '2025-06-22' },
  { name: 'Cobalt Health', plan: 'Pro', seats: 6, created: '2025-12-01' },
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
  if (row.values) {
    const included = row.values.includes(String(raw))
    return row.operator === 'none' ? !included : included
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

/** The builder and the accounts it filters on one surface, so every edit rewrites the results underneath. */
export function FilterBuilderDemo() {
  const reduced = useReducedMotion()
  const [rows, setRows] = useState<FilterRow[]>(startRows)
  // The builder owns its rows, so starting over mounts a fresh one.
  const [round, setRound] = useState(0)
  const matches = useMemo(() => accounts.filter((account) => matching(rows, account)), [rows])
  return (
    <div className={s.demo}>
      <FilterBuilder
        key={round}
        title="Filter accounts"
        fields={fields}
        defaultRows={startRows}
        onChange={(next) => setRows(next)}
        summary={<><AnimatedCounter value={matches.length} size="sm" /> of {accounts.length} shown</>}
      >
        <section className={s.results} aria-label="Matching accounts">
          <ul className={s.resultList}>
            <AnimatePresence initial={false}>
              {matches.map((account) => (
                <motion.li
                  key={account.name}
                  className={s.rowWrap}
                  initial={reduced ? false : collapse.initial}
                  animate={collapse.animate}
                  exit={reduced ? { opacity: 0 } : collapse.exit}
                  transition={reduced ? transitions.instant : transitions.collapse}
                >
                  <div className={s.result}>
                    <span className={s.resultMain}>
                      <span className={s.resultName}>{account.name}</span>
                      <span className={s.resultMeta}>Joined {shortDate(account.created)}</span>
                    </span>
                    <span className={s.resultAside}>
                      <span className={s.resultSeats}>{account.seats} {account.seats === 1 ? 'seat' : 'seats'}</span>
                      <span className={cx(s.plan, account.plan === 'Pro' && s.planPro)}>{account.plan}</span>
                    </span>
                  </div>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
          <AnimatePresence initial={false}>
            {!matches.length && (
              <motion.div key="none" className={s.rowWrap} initial={reduced ? false : collapse.initial} animate={collapse.animate} exit={reduced ? { opacity: 0 } : collapse.exit} transition={reduced ? transitions.instant : transitions.collapse}>
                <div className={s.noResults}>
                  <p>No account matches. Loosen a filter or start over.</p>
                  <Button size="sm" variant="secondary" type="button" onClick={() => { setRows(startRows); setRound((value) => value + 1) }}>Reset sample filters</Button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </section>
      </FilterBuilder>
      <p className={s.note}>Sample accounts, filtered in the browser.</p>
    </div>
  )
}
