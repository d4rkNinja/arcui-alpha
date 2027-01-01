'use client'
export { FilterBuilderDemo } from './filter-builder-demo'
import { iconSize } from '../../../design-system/tokens/tokens'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowUpDown, Plus, X } from 'lucide-react'
import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { collapse, fade, swap, transitions } from '../../../design-system/motion/presets'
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
  const listRef = useRef<HTMLUListElement>(null)
  /** The row to hand focus to once it has rendered. */
  const wantFocus = useRef<string | null>(null)
  useEffect(() => {
    onChangeRef.current = onChange
  })

  const query = filterQuery(rows, fields)
  const waiting = rows.filter((row) => !filterQuery([row], fields)).length
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    onChangeRef.current?.(rows, query)
  }, [rows, query])
  // A new row takes focus on its first control, so a keyboard user carries straight on.
  useEffect(() => {
    const id = wantFocus.current
    if (!id) return
    wantFocus.current = null
    listRef.current?.querySelector<HTMLElement>(`[data-row="${CSS.escape(id)}"] button[aria-label^="Field"]`)?.focus({ preventScroll: true })
  }, [rows])

  const patch = (id: string, change: Partial<FilterRow>) => setRows((list) => list.map((row) => (row.id === id ? { ...row, ...change } : row)))
  const add = () => {
    const field = fields[0]
    if (!field) return
    const id = `${uid}-row-${serial.current++}`
    wantFocus.current = id
    setRows((list) => [...list, { id, field: field.id, operator: operators[field.type][0]!.key, value: defaultValue(field), join: 'and' }])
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
  const grow = {
    initial: reduced ? (false as const) : collapse.initial,
    animate: collapse.animate,
    exit: reduced ? { opacity: 0, transition: transitions.instant } : collapse.exit,
    transition: reduced ? transitions.instant : transitions.collapse,
  }
  const replace = reduced ? { initial: false as const, animate: { opacity: 1 }, exit: { opacity: 0, transition: { duration: 0 } } } : swap(1)

  return (
    <section className={cx(s.root, className)} style={style} aria-labelledby={`${uid}-title`}>
      <header className={s.head}>
        <h3 className={s.title} id={`${uid}-title`}>{title}</h3>
        {summary !== undefined && <span className={s.summary} role="status">{summary}</span>}
      </header>

      <div className={s.body}>
        <ul ref={listRef} className={s.list} aria-label="Filter rows">
          <AnimatePresence initial={false}>
            {rows.map((row, index) => {
              const field = fields.find((entry) => entry.id === row.field) ?? fields[0]
              if (!field) return null
              const n = index + 1
              const label = 'Value for filter ' + n
              const options = (field.options ?? []).map(value => ({ value, label: value }))
              const choices = row.values ?? (row.value ? [row.value] : [])
              const update = (value: string) => patch(row.id, { value })
              const many = field.type === 'select' && multiple(row.operator)
              return (
                <motion.li key={row.id} className={s.rowWrap} data-row={row.id} {...grow}>
                  <div className={s.row}>
                    {index === 0 ? (
                      <span className={s.where}>Where</span>
                    ) : (
                      // reuse-ok: a two-state toggle whose label rolls between the two words
                      <button type="button" className={s.join} aria-label={`Join for filter ${n}: ${row.join}. Switch to ${row.join === 'and' ? 'or' : 'and'}`} onClick={() => patch(row.id, { join: row.join === 'and' ? 'or' : 'and' })}>
                        <span className={s.joinWord}>
                          <AnimatePresence mode="popLayout" initial={false}>
                            <motion.span key={row.join} {...(reduced ? {} : swap(row.join === 'or' ? 1 : -1))}>{row.join}</motion.span>
                          </AnimatePresence>
                        </span>
                        <ArrowUpDown className={s.joinIcon} size={iconSize.xs} aria-hidden="true" />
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
                      <div className={cx(s.segment, s.value)}>
                        {/* The control changes kind with the field and condition, so the old one hands over to the new. */}
                        <AnimatePresence mode="popLayout" initial={false}>
                          <motion.div key={`${field.id}-${many}`} className={s.control} {...replace}>
                            {field.type === 'select' ? many ? (
                              <MultiSelect label={label} options={options} value={choices} placeholder="Choose values"
                                onValueChange={values => patch(row.id, { values, value: values[0] ?? '' })} />
                            ) : (
                              <Combobox label={label} placeholder="Search options" options={options} value={row.value} onValueChange={update} />
                            ) : field.type === 'date' ? (
                              <DatePicker label={label} value={row.value ? new Date(row.value + 'T00:00:00') : undefined} onChange={date => update(localDate(date))} />
                            ) : field.type === 'text' ? (
                              <SearchField label={label} placeholder={'Search ' + field.label.toLowerCase()} value={row.value} onValueChange={update} />
                            ) : (
                              <input className={s.input} aria-label={label} type="number" inputMode="numeric" value={row.value} placeholder="Add a number" onChange={event => update(event.target.value)} />
                            )}
                          </motion.div>
                        </AnimatePresence>
                      </div>
                      <Button type="button" iconOnly size="sm" variant="ghost" className={s.remove} aria-label={`Remove filter ${n}`} onClick={() => remove(row.id)}>
                        <X size={iconSize.sm} aria-hidden="true" />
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
            <motion.div key="empty" className={s.emptySlot} {...grow}>
              <p className={s.empty}>No filters yet. Every record is shown.</p>
            </motion.div>
          )}
        </AnimatePresence>
        <div className={s.actions}>
          <Button ref={addRef} type="button" size="sm" variant="secondary" onClick={add} disabled={!fields.length}><Plus size={iconSize.sm} aria-hidden="true" />Add filter</Button>
          <AnimatePresence initial={false}>
            {rows.length > 1 && (
              <motion.span key="clear" className={s.clear} {...fade}>
                <Button type="button" size="sm" variant="ghost" onClick={() => { setRows([]); addRef.current?.focus() }}>Clear all</Button>
              </motion.span>
            )}
          </AnimatePresence>
        </div>
        <div className={s.query}>
          <div className={s.sentence}>
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.p key={query} data-empty={query ? undefined : ''} {...replace}>{query || 'Showing everything'}</motion.p>
            </AnimatePresence>
            <AnimatePresence initial={false}>
              {waiting > 0 && (
                <motion.div key="waiting" className={s.waitingSlot} {...grow}>
                  <p className={s.waiting}>{waiting === 1 ? '1 filter needs a value' : `${waiting} filters need a value`}</p>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          <CopyButton value={query} label="Copy query" iconOnly variant="plain" disabled={!query} className={s.copy} />
        </div>
      </div>
      {children}
    </section>
  )
}
