'use client'
import { iconSize } from '../../../design-system/tokens/tokens'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowDown, ArrowUp, ChevronsUpDown, RotateCcw, Search } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { enter, fade, transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { Swap } from '../../kit/kit'
import { Button } from '../../actions/button/button'
import { Checkbox } from '../../inputs/checkbox/checkbox'
import { DataGrid } from './record-table-grid'
import demo from './record-table-grid.module.css'
import styles from './record-table.module.css'

export { DataGrid, sampleRows, formatCell, parseCell } from './record-table-grid'
export type { DataGridProps, GridColumn, GridRow, GridValue, GridSort, GridDensity, GridColumnType } from './record-table-grid'

export type Column<T> = { key: keyof T & string; label: string; render?: (row: T) => ReactNode }
export type RecordTableProps<T extends { id: string }> = {
  /** Rows to list. Each needs a unique id. Four sample tide stations when omitted. */
  rows?: T[]
  /** Columns in display order. The first one names the row. */
  columns?: Column<T>[]
  /** Title of the panel. Also names the table and its search box. */
  label?: string
  /** Turns the first cell of each row into a button that calls this with the row. */
  onOpen?: (row: T) => void
  /** Called with the ids of the rows taken out of the list. */
  onRemove?: (ids: string[]) => void
  /** Shows the search box in the header band. */
  searchable?: boolean
  /** Shown when the search leaves no rows. */
  empty?: string
}
type Station = { id: string; name: string; basin: string; gauges: number }
const stations: Station[] = [{ id: '1', name: 'Skerry pier', basin: 'Estuary', gauges: 3 }, { id: '2', name: 'North jetty', basin: 'Open coast', gauges: 1 }, { id: '3', name: 'Gull Rock', basin: 'Open coast', gauges: 2 }, { id: '4', name: 'Outer buoy', basin: 'Deep water', gauges: 5 }]
const stationColumns: Column<Station>[] = [{ key: 'name', label: 'Station' }, { key: 'basin', label: 'Basin' }, { key: 'gauges', label: 'Gauges' }]

/** A framed list with search in the header band, sortable columns, row checkboxes at the right edge and removal with undo in the footer. */
export function RecordTable<T extends { id: string }>({ rows = stations as unknown as T[], columns = stationColumns as unknown as Column<T>[], label = 'Stations', onOpen, onRemove, searchable = true, empty = 'No station matches that search.' }: RecordTableProps<T>) {
  const reduced = useReducedMotion()
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<{ key: keyof T & string; dir: 1 | -1 } | null>(null)
  const [selected, setSelected] = useState<string[]>([])
  const [removed, setRemoved] = useState<string[]>([])
  const live = rows.filter((r) => !removed.includes(r.id))
  let shown = live.filter((r) => columns.some((c) => String(r[c.key]).toLowerCase().includes(query.toLowerCase())))
  if (sort) shown = [...shown].sort((a, b) => sort.dir * String(a[sort.key]).localeCompare(String(b[sort.key]), 'en', { numeric: true }))
  const all = shown.length > 0 && shown.every((r) => selected.includes(r.id))
  const bar = reduced ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } } : enter
  const rowMotion = reduced ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } } : fade
  return (
    <section className={styles.panel} data-house="" aria-label={label}>
      <div className={styles.band}>
      <header className={styles.head}>
        <h3 className={styles.title}>{label}</h3>
        <span className={styles.tally}>{shown.length} of {live.length}</span>
        {searchable && (
          <label className={styles.search}>
            <Search size={iconSize.sm} aria-hidden="true" />
            <input type="search" aria-label={`Search ${label.toLowerCase()}`} placeholder={`Search ${label.toLowerCase()}`} value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape' && query) { e.preventDefault(); setQuery('') } }} />
          </label>
        )}
      </header>
      <AnimatePresence initial={false}>
        {selected.length > 0 && (
          <motion.div className={styles.bulk} {...bar} role="toolbar" aria-label="Selection actions">
            <Swap id={selected.length}>{selected.length} selected</Swap>
            <span className={styles.bulkActions}>
              <Button size="sm" variant="ghost" onClick={() => setSelected([])}>Clear</Button>
              <Button size="sm" variant="danger" onClick={() => { setRemoved([...removed, ...selected]); onRemove?.(selected); setSelected([]) }}>Remove</Button>
            </span>
          </motion.div>
        )}
      </AnimatePresence>
      </div>
      <div className={styles.scroll} tabIndex={0} role="region" aria-label={`${label} table`}>
        <table className={styles.table}>
          <thead>
            <tr>
              {columns.map((c) => (
                <th key={c.key} scope="col" aria-sort={sort?.key === c.key ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'}>
                  <button type="button" className={styles.sortBtn} onClick={() => setSort({ key: c.key, dir: sort?.key === c.key && sort.dir === 1 ? -1 : 1 })}>
                    {c.label}
                    <span className={styles.arrow} aria-hidden="true">{sort?.key !== c.key ? <ChevronsUpDown size={iconSize.xs} /> : sort.dir === 1 ? <ArrowUp size={iconSize.xs} /> : <ArrowDown size={iconSize.xs} />}</span>
                  </button>
                </th>
              ))}
              <th scope="col" className={styles.pick}><Checkbox aria-label="Select all" checked={all} onCheckedChange={(v) => setSelected(v ? shown.map((r) => r.id) : [])} /></th>
            </tr>
          </thead>
          <tbody>
            <AnimatePresence initial={false}>
              {shown.map((r) => (
                <motion.tr key={r.id} layout={reduced ? false : 'position'} {...rowMotion} transition={transitions.layout} aria-selected={selected.includes(r.id)}>
                  {columns.map((c, i) => (
                    <td key={c.key}>{i === 0 && onOpen ? <button type="button" className={styles.openBtn} onClick={() => onOpen(r)}>{c.render?.(r) ?? String(r[c.key])}</button> : c.render?.(r) ?? String(r[c.key])}</td>
                  ))}
                  <td className={styles.pick}><Checkbox aria-label={`Select ${String(r[columns[0].key])}`} checked={selected.includes(r.id)} onCheckedChange={(v) => setSelected(v ? [...selected, r.id] : selected.filter((x) => x !== r.id))} /></td>
                </motion.tr>
              ))}
            </AnimatePresence>
          </tbody>
        </table>
      </div>
      {!shown.length && <p className={styles.empty} role="status">{empty}</p>}
      {removed.length > 0 && (
        <footer className={styles.foot}>
          <span role="status">{removed.length} taken off the list</span>
          <Button size="sm" variant="secondary" onClick={() => setRemoved([])}>Undo</Button>
        </footer>
      )}
    </section>
  )
}

/** The tide station grid on ten thousand sample rows, with a Reset that restores the data and the view. */
export function RecordTableDemo() {
  const [run, setRun] = useState(0)
  return (
    <div className={demo.demo} data-house="">
      <DataGrid key={run} label="Tide stations" />
      <div className={demo.demoFoot}>
        <span>Sample stations. Edits stay in this page.</span>
        <Button size="sm" variant="ghost" onClick={() => setRun((n) => n + 1)}><RotateCcw size={iconSize.sm} aria-hidden="true" /> Reset</Button>
      </div>
    </div>
  )
}
