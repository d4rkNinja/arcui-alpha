'use client'
export { FilterBuilderDemo } from './filter-builder-demo'
import { iconSize } from '../../../design-system/tokens/tokens'
import { AnimatePresence, motion } from 'motion/react'
import { ChevronDown, Plus, X } from 'lucide-react'
import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode, type SelectHTMLAttributes } from 'react'
import { collapse, swap, transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { cx } from '../../../utilities/cx'
import { Button } from '../../actions/button/button'
import { CopyButton } from '../../actions/copy-button/copy-button'
import s from './filter-builder.module.css'

export type FilterFieldType = 'text' | 'number' | 'select' | 'date'
export type FilterJoin = 'and' | 'or'

export interface FilterField {
  /** Stable key of the field. */
  id: string
  /** Name shown in the field menu and in the query text. */
  label: string
  /** Decides which operators and which value control the row offers. */
  type: FilterFieldType
  /** Choices for a select field. */
  options?: string[]
}

export interface FilterRow {
  /** Stable identifier of the row. */
  id: string
  /** Id of the chosen field. */
  field: string
  /** Operator key, one of those offered for the field type. */
  operator: string
  /** The value as text. Dates use yyyy-mm-dd. */
  value: string
  /** How this row joins the one above it. Ignored on the first row. */
  join: FilterJoin
}

export interface FilterBuilderProps {
  /** Fields that can be filtered. */
  fields?: FilterField[]
  /** Rows present on first render. */
  defaultRows?: FilterRow[]
  /** Called with the rows and the readable query whenever either changes. */
  onChange?: (rows: FilterRow[], query: string) => void
  /** Heading of the builder. */
  title?: string
  /** Class on the root element. */
  className?: string
  /** Inline styles on the root element. */
  style?: CSSProperties
  /** Shown at the top right, such as how many records match. */
  summary?: ReactNode
  /** The filtered results, shown under the rows on the same surface. */
  children?: ReactNode
}

const operators: Record<FilterFieldType, Array<{ key: string; label: string }>> = {
  text: [
    { key: 'contains', label: 'contains' },
    { key: 'not-contains', label: 'does not contain' },
    { key: 'is', label: 'is' },
    { key: 'starts', label: 'starts with' },
  ],
  number: [
    { key: 'is', label: 'is' },
    { key: 'is-not', label: 'is not' },
    { key: 'gt', label: 'is greater than' },
    { key: 'lt', label: 'is less than' },
    { key: 'gte', label: 'is at least' },
    { key: 'lte', label: 'is at most' },
  ],
  select: [
    { key: 'is', label: 'is' },
    { key: 'is-not', label: 'is not' },
  ],
  date: [
    { key: 'is', label: 'is' },
    { key: 'before', label: 'is before' },
    { key: 'after', label: 'is after' },
  ],
}

const sampleFields: FilterField[] = [
  { id: 'name', label: 'Name', type: 'text' },
  { id: 'plan', label: 'Plan', type: 'select', options: ['Free', 'Pro', 'Team'] },
  { id: 'seats', label: 'Seats', type: 'number' },
  { id: 'created', label: 'Created', type: 'date' },
]

const sampleRows: FilterRow[] = [
  { id: 'row-1', field: 'plan', operator: 'is', value: 'Pro', join: 'and' },
  { id: 'row-2', field: 'seats', operator: 'gte', value: '5', join: 'and' },
  { id: 'row-3', field: 'name', operator: 'contains', value: 'lee', join: 'or' },
]

function defaultValue(field: FilterField) {
  return field.type === 'select' ? (field.options?.[0] ?? '') : ''
}

function readableValue(field: FilterField, value: string) {
  if (field.type === 'date') {
    const [year, month, day] = value.split('-').map(Number)
    if (!year || !month || !day) return value
    return new Date(year, month - 1, day).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
  }
  return field.type === 'number' ? value : `"${value}"`
}

/** Turns rows into one readable sentence. Rows without a value are left out. */
export function filterQuery(rows: FilterRow[], fields: FilterField[]) {
  const parts: string[] = []
  rows.forEach((row) => {
    const field = fields.find((entry) => entry.id === row.field)
    if (!field || row.value.trim() === '') return
    const operator = operators[field.type].find((entry) => entry.key === row.operator)?.label ?? row.operator
    const clause = `${field.label} ${operator} ${readableValue(field, row.value)}`
    parts.push(parts.length ? `${row.join} ${clause}` : clause)
  })
  return parts.join(' ')
}

/** A native select without its own box: the platform picker on touch, one segment of the filter token everywhere. */
function Picker({ className, children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <span className={cx(s.segment, s.picker, className)}><select className={s.select} {...props}>{children}</select><ChevronDown size={iconSize.sm} aria-hidden="true" /></span>
}

/** Filters as one token per row, joined by and or or, with operators that follow the field type and the readable query under the title. */
export function FilterBuilder({ fields = sampleFields, defaultRows = sampleRows, onChange, title = 'Filters', className, style, summary, children }: FilterBuilderProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const [rows, setRows] = useState<FilterRow[]>(defaultRows)
  const serial = useRef(0)
  const first = useRef(true)
  const onChangeRef = useRef(onChange)
  const addRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    onChangeRef.current = onChange
  })

  const query = filterQuery(rows, fields)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    onChangeRef.current?.(rows, query)
  }, [rows, query])

  const patch = (id: string, change: Partial<FilterRow>) => setRows((list) => list.map((row) => (row.id === id ? { ...row, ...change } : row)))
  const add = () => {
    const field = fields[0]
    if (!field) return
    setRows((list) => [...list, { id: `${uid}-row-${serial.current++}`, field: field.id, operator: operators[field.type][0]!.key, value: defaultValue(field), join: 'and' }])
  }
  const remove = (id: string) => {
    setRows((list) => list.filter((entry) => entry.id !== id))
    // The focused button leaves with its row, so focus moves to the control that brings one back.
    addRef.current?.focus()
  }
  const changeField = (row: FilterRow, id: string) => {
    const field = fields.find((entry) => entry.id === id)
    if (!field) return
    patch(row.id, { field: id, operator: operators[field.type][0]!.key, value: defaultValue(field) })
  }

  return (
    <section className={cx(s.root, className)} style={style} aria-labelledby={`${uid}-title`}>
      <header className={s.head}>
        <h3 className={s.title} id={`${uid}-title`}>{title}</h3>
        {summary !== undefined && <span className={s.summary} role="status">{summary}</span>}
        <div className={s.query}>
          <p className={s.sentence}>{query || 'Showing everything'}</p>
          <CopyButton value={query} label="Copy query" iconOnly variant="plain" disabled={!query} className={s.copy} />
        </div>
      </header>

      <div className={s.body}>
        <ul className={s.list} aria-label="Filter rows">
          <AnimatePresence initial={false}>
            {rows.map((row, index) => {
              const field = fields.find((entry) => entry.id === row.field) ?? fields[0]
              if (!field) return null
              const n = index + 1
              return (
                <motion.li
                  key={row.id}
                  className={s.rowWrap}
                  initial={reduced ? false : collapse.initial}
                  animate={collapse.animate}
                  exit={reduced ? { opacity: 0 } : collapse.exit}
                  transition={reduced ? transitions.instant : transitions.collapse}
                >
                  <div className={s.row}>
                    {index === 0 ? (
                      <span className={s.where}>Where</span>
                    ) : (
                      <button type="button" className={s.join} aria-label={`Join for filter ${n}: ${row.join}. Switch to ${row.join === 'and' ? 'or' : 'and'}`} onClick={() => patch(row.id, { join: row.join === 'and' ? 'or' : 'and' })}>
                        <AnimatePresence mode="popLayout" initial={false}>
                          <motion.span key={row.join} {...swap(row.join === 'or' ? 1 : -1)}>{row.join}</motion.span>
                        </AnimatePresence>
                      </button>
                    )}
                    <div className={s.token}>
                      <Picker className={s.field} aria-label={`Field for filter ${n}`} value={field.id} onChange={(event) => changeField(row, event.target.value)}>
                        {fields.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}
                      </Picker>
                      <Picker className={s.operator} aria-label={`Operator for filter ${n}`} value={row.operator} onChange={(event) => patch(row.id, { operator: event.target.value })}>
                        {operators[field.type].map((entry) => <option key={entry.key} value={entry.key}>{entry.label}</option>)}
                      </Picker>
                      {field.type === 'select' ? (
                        <Picker className={s.value} aria-label={`Value for filter ${n}`} value={row.value} onChange={(event) => patch(row.id, { value: event.target.value })}>
                          {(field.options ?? []).map((option) => <option key={option} value={option}>{option}</option>)}
                        </Picker>
                      ) : (
                        <span className={cx(s.segment, s.value)}>
                          <input
                            className={s.input}
                            aria-label={`Value for filter ${n}`}
                            type={field.type === 'number' ? 'number' : field.type === 'date' ? 'date' : 'text'}
                            value={row.value}
                            placeholder={field.type === 'date' ? undefined : 'Add a value'}
                            onChange={(event) => patch(row.id, { value: event.target.value })}
                          />
                        </span>
                      )}
                      <Button type="button" iconOnly size="sm" variant="ghost" className={s.remove} aria-label={`Remove filter ${n}`} onClick={() => remove(row.id)}>
                        <X size={iconSize.md} aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                </motion.li>
              )
            })}
          </AnimatePresence>
        </ul>
        {!rows.length && <p className={s.empty}>No filters yet. Every record is shown.</p>}
        <div className={s.actions}>
          <Button ref={addRef} type="button" size="sm" variant="soft" onClick={add} disabled={!fields.length}><Plus size={iconSize.md} aria-hidden="true" />Add filter</Button>
          {rows.length > 1 && <Button type="button" size="sm" variant="ghost" onClick={() => { setRows([]); addRef.current?.focus() }}>Clear all</Button>}
        </div>
      </div>
      {children}
    </section>
  )
}
