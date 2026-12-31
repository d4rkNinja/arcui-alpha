'use client'
export { FilterBuilderDemo } from './filter-builder-demo'
import { iconSize } from '../../../design-system/tokens/tokens'
import { AnimatePresence, motion } from 'motion/react'
import { Plus, X } from 'lucide-react'
import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { collapse, swap, transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { cx } from '../../../utilities/cx'
import { Button } from '../../actions/button/button'
import { CopyButton } from '../../actions/copy-button/copy-button'
import { Select } from '../select/select'
import { Combobox } from '../combobox/combobox'
import { MultiSelect } from '../multi-select/multi-select'
import { SearchField } from '../search-field/search-field'
import { DatePicker } from '../date-picker/date-picker'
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
  /** Individual choices for any-of and none-of comparisons. */
  values?: string[]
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
    { key: 'any', label: 'is any of' },
    { key: 'none', label: 'is none of' },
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
    if (!field) return
    const choices = multiple(row.operator) ? row.values ?? [row.value] : [row.value]
    const value = choices.filter(v => v.trim()).map(v => readableValue(field, v)).join(', ')
    if (!value) return
    const operator = operators[field.type].find((entry) => entry.key === row.operator)?.label ?? row.operator
    const clause = `${field.label} ${operator} ${value}`
    parts.push(parts.length ? `${row.join} ${clause}` : clause)
  })
  return parts.join(' ')
}

function multiple(operator: string) {
  return operator === 'any' || operator === 'none'
}

function localDate(date?: Date) {
  return date ? [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-') : ''
}

/** Combine text searches, choices, numbers and dates with AND or OR. Copy the resulting query or use the rows to filter records. */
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
    patch(row.id, { field: id, values: undefined, operator: operators[field.type][0]!.key, value: defaultValue(field) })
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
              const label = 'Value for filter ' + n
              const options = (field.options ?? []).map(value => ({ value, label: value }))
              const choices = row.values ?? (row.value ? [row.value] : [])
              const update = (value: string) => patch(row.id, { value })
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
                      <div className={s.segment}>
                        <Select variant="inline" label={'Field for filter ' + n} value={field.id} onValueChange={id => changeField(row, id)}
                          options={fields.map(entry => ({ value: entry.id, label: entry.label }))} />
                      </div>
                      <div className={cx(s.segment, s.operator)}>
                        <Select variant="inline" label={'Operator for filter ' + n} value={row.operator}
                          onValueChange={operator => patch(row.id, { operator, values: multiple(operator) ? choices : undefined, value: choices[0] ?? '' })}
                          options={operators[field.type].map(entry => ({ value: entry.key, label: entry.label }))} />
                      </div>
                      <div key={field.id} className={cx(s.segment, s.value)}>
                        {field.type === 'select' ? multiple(row.operator) ? (
                          <MultiSelect label={label} options={options} value={choices} placeholder="Choose values"
                            onValueChange={values => patch(row.id, { values, value: values[0] ?? '' })} />
                        ) : (
                          <Combobox label={label} placeholder="Search options" options={options} value={row.value} onValueChange={update} />
                        ) : field.type === 'date' ? (
                          <DatePicker label={label} value={row.value ? new Date(row.value + 'T00:00:00') : undefined} onChange={date => update(localDate(date))} />
                        ) : field.type === 'text' ? (
                          <SearchField label={label} placeholder={'Search ' + field.label.toLowerCase()} value={row.value} onValueChange={update} />
                        ) : (
                          <input className={s.input} aria-label={label} type="number" value={row.value} placeholder="Add a value" onChange={event => update(event.target.value)} />
                        )}
                      </div>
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
        <AnimatePresence initial={false}>
          {!rows.length && (
            <motion.p key="empty" className={s.empty} initial={reduced ? false : collapse.initial} animate={collapse.animate} exit={reduced ? { opacity: 0 } : collapse.exit} transition={reduced ? transitions.instant : transitions.collapse}>
              No filters yet. Every record is shown.
            </motion.p>
          )}
        </AnimatePresence>
        <div className={s.actions}>
          <Button ref={addRef} type="button" size="sm" variant="soft" onClick={add} disabled={!fields.length}><Plus size={iconSize.md} aria-hidden="true" />Add filter</Button>
          {rows.length > 1 && <Button type="button" size="sm" variant="ghost" onClick={() => { setRows([]); addRef.current?.focus() }}>Clear all</Button>}
        </div>
      </div>
      {children}
    </section>
  )
}
