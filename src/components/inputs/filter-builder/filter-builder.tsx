'use client'
export { FilterBuilderDemo } from './filter-builder-demo'
import { iconSize } from '../../../design-system/tokens/tokens'
import { AnimatePresence, motion } from 'motion/react'
import { Check, ChevronDown, Copy, Plus, X } from 'lucide-react'
import { useEffect, useId, useRef, useState, type CSSProperties, type SelectHTMLAttributes } from 'react'
import { collapse, transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useTimeout } from '../../../hooks/use-timers'
import { cx } from '../../../utilities/cx'
import { Button } from '../../actions/button/button'
import { writeClipboard } from '../../../utilities/arc/use-copy-feedback'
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

/** A native select dressed as a system field: the platform picker on touch, our border, focus edge and chevron everywhere. */
function Picker({ className, children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <span className={cx(s.picker, className)}><select className={s.select} {...props}>{children}</select><ChevronDown size={iconSize.sm} aria-hidden="true" /></span>
}

/** Rows of field, operator and value joined by and or or, with operators that follow the field type and a readable query below. */
export function FilterBuilder({ fields = sampleFields, defaultRows = sampleRows, onChange, title = 'Filters', className, style }: FilterBuilderProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const [rows, setRows] = useState<FilterRow[]>(defaultRows)
  const [copied, setCopied] = useState(false)
  const serial = useRef(0)
  const first = useRef(true)
  const onChangeRef = useRef(onChange)
  const later = useTimeout()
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
    setRows((list) => [...list, { id: `${uid}-row-${serial.current++}`, field: field.id, operator: operators[field.type][0].key, value: defaultValue(field), join: 'and' }])
  }
  const changeField = (row: FilterRow, id: string) => {
    const field = fields.find((entry) => entry.id === id)
    if (!field) return
    patch(row.id, { field: id, operator: operators[field.type][0].key, value: defaultValue(field) })
  }
  const copy = () => {
    void writeClipboard(query).then(() => {
      setCopied(true)
      later(() => setCopied(false), 1600)
    })
  }

  const fade = reduced ? transitions.instant : transitions.collapse

  return (
    <section className={cx(s.root, className)} style={style} aria-labelledby={`${uid}-title`}>
      <div className={s.head}>
        <h3 className={s.title} id={`${uid}-title`}>{title}</h3>
        <span className={s.headActions}>
          {rows.length > 1 && <Button type="button" size="sm" variant="ghost" onClick={() => setRows([])}>Clear all</Button>}
          <Button type="button" size="sm" variant="secondary" onClick={add} disabled={!fields.length}><Plus size={iconSize.md} aria-hidden="true" />Add filter</Button>
        </span>
      </div>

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
                transition={fade}
              >
                <div className={s.row}>
                  <div className={s.join}>
                    {index === 0 ? (
                      <span className={s.where}>Where</span>
                    ) : (
                      <Picker aria-label={`Join for filter ${n}`} value={row.join} onChange={(event) => patch(row.id, { join: event.target.value as FilterJoin })}>
                        <option value="and">and</option>
                        <option value="or">or</option>
                      </Picker>
                    )}
                  </div>
                  <Picker aria-label={`Field for filter ${n}`} value={field.id} onChange={(event) => changeField(row, event.target.value)}>
                    {fields.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}
                  </Picker>
                  <Picker aria-label={`Operator for filter ${n}`} value={row.operator} onChange={(event) => patch(row.id, { operator: event.target.value })}>
                    {operators[field.type].map((entry) => <option key={entry.key} value={entry.key}>{entry.label}</option>)}
                  </Picker>
                  {field.type === 'select' ? (
                    <Picker className={s.value} aria-label={`Value for filter ${n}`} value={row.value} onChange={(event) => patch(row.id, { value: event.target.value })}>
                      {(field.options ?? []).map((option) => <option key={option} value={option}>{option}</option>)}
                    </Picker>
                  ) : (
                    <input
                      className={cx(s.input, s.value)}
                      aria-label={`Value for filter ${n}`}
                      type={field.type === 'number' ? 'number' : field.type === 'date' ? 'date' : 'text'}
                      value={row.value}
                      placeholder={field.type === 'text' ? 'Enter text' : undefined}
                      onChange={(event) => patch(row.id, { value: event.target.value })}
                    />
                  )}
                  <Button type="button" iconOnly size="sm" variant="ghost" className={s.remove} aria-label={`Remove filter ${n}`} onClick={() => setRows((list) => list.filter((entry) => entry.id !== row.id))}>
                    <X size={iconSize.md} aria-hidden="true" />
                  </Button>
                </div>
              </motion.li>
            )
          })}
        </AnimatePresence>
      </ul>
      {!rows.length && <p className={s.empty}>No filters. Every record is shown.</p>}

      <div className={s.query}>
        <div className={s.queryText}>
          <span className={s.queryLabel}>Query</span>
          <p className={s.sentence}>{query || 'Everything'}</p>
        </div>
        <Button type="button" size="sm" variant="secondary" className={s.copy} onClick={copy} disabled={!query}>
          {copied ? <Check size={iconSize.md} aria-hidden="true" /> : <Copy size={iconSize.md} aria-hidden="true" />}
          <span aria-live="polite">{copied ? 'Copied' : 'Copy'}</span>
        </Button>
      </div>
    </section>
  )
}
