'use client'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowDown, ArrowUp, RotateCcw } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { enter, fade, transitions } from '../../../design-system/motion/presets'
import { kit, Row, Stack, Swap } from '../../kit/kit'
import { Button } from '../../actions/button/button'
import { Checkbox } from '../../inputs/checkbox/checkbox'
import { DataGrid } from './record-table-grid'
import demo from './record-table-grid.module.css'

export { DataGrid, sampleRows, formatCell, parseCell } from './record-table-grid'
export type { DataGridProps, GridColumn, GridRow, GridValue, GridSort, GridDensity, GridColumnType } from './record-table-grid'

export type Column<T> = { key: keyof T & string; label: string; render?: (row: T) => ReactNode }
export type RecordTableProps<T extends { id: string }> = {
  rows?: T[]
  columns?: Column<T>[]
  label?: string
  onOpen?: (row: T) => void
  onRemove?: (ids: string[]) => void
  searchable?: boolean
  empty?: string
}
type Person = { id: string; name: string; role: string; seats: number }
const people: Person[] = [{ id: '1', name: 'Ana Ruiz', role: 'Admin', seats: 3 }, { id: '2', name: 'Marc Bell', role: 'Editor', seats: 1 }, { id: '3', name: 'Ines Okafor', role: 'Viewer', seats: 2 }, { id: '4', name: 'Theo Park', role: 'Editor', seats: 5 }]
const peopleColumns: Column<Person>[] = [{ key: 'name', label: 'Name' }, { key: 'role', label: 'Role' }, { key: 'seats', label: 'Seats' }]

/** Searchable, sortable, selectable table with animated rows and bulk remove with undo. */
export function RecordTable<T extends { id: string }>({ rows = people as unknown as T[], columns = peopleColumns as unknown as Column<T>[], label = 'Records', onOpen, onRemove, searchable = true, empty = 'Nothing matches.' }: RecordTableProps<T>) {
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<{ key: keyof T & string; dir: 1 | -1 } | null>(null)
  const [selected, setSelected] = useState<string[]>([])
  const [removed, setRemoved] = useState<string[]>([])
  let shown = rows.filter((r) => !removed.includes(r.id) && columns.some((c) => String(r[c.key]).toLowerCase().includes(query.toLowerCase())))
  if (sort) shown = [...shown].sort((a, b) => sort.dir * String(a[sort.key]).localeCompare(String(b[sort.key]), 'en', { numeric: true }))
  const all = shown.length > 0 && shown.every((r) => selected.includes(r.id))
  return (
    <Stack>
      {searchable && <input className={kit.input} type="search" aria-label={`Search ${label.toLowerCase()}`} placeholder="Search" value={query} onChange={(e) => setQuery(e.target.value)} />}
      <AnimatePresence>
        {selected.length > 0 && (
          <motion.div className={`${kit.tile} ${kit.row} ${kit.between} ${kit.wrap}`} {...enter} role="toolbar" aria-label="Selection actions" style={{ flexDirection: 'row' }}>
            <Swap id={selected.length}>{selected.length} selected</Swap>
            <Row>
              <Button size="sm" variant="ghost" onClick={() => setSelected([])}>Clear</Button>
              <Button size="sm" variant="danger" onClick={() => { setRemoved([...removed, ...selected]); onRemove?.(selected); setSelected([]) }}>Remove</Button>
            </Row>
          </motion.div>
        )}
      </AnimatePresence>
      <div className={kit.scroll} tabIndex={0} role="region" aria-label={`${label} table`}>
        <table className={kit.table}>
          <thead>
            <tr>
              <th scope="col"><Checkbox aria-label="Select all" checked={all} onCheckedChange={(v) => setSelected(v ? shown.map((r) => r.id) : [])} /></th>
              {columns.map((c) => (
                <th key={c.key} scope="col" aria-sort={sort?.key === c.key ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'}>
                  <button type="button" className={kit.bare} onClick={() => setSort({ key: c.key, dir: sort?.key === c.key && sort.dir === 1 ? -1 : 1 })}>
                    {c.label} {sort?.key === c.key && (sort.dir === 1 ? <ArrowUp size={12} aria-hidden="true" /> : <ArrowDown size={12} aria-hidden="true" />)}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <AnimatePresence initial={false}>
              {shown.map((r) => (
                <motion.tr key={r.id} layout="position" {...fade} transition={transitions.layout} aria-selected={selected.includes(r.id)}>
                  <td><Checkbox aria-label={`Select ${String(r[columns[0].key])}`} checked={selected.includes(r.id)} onCheckedChange={(v) => setSelected(v ? [...selected, r.id] : selected.filter((x) => x !== r.id))} /></td>
                  {columns.map((c, i) => (
                    <td key={c.key}>{i === 0 && onOpen ? <button type="button" className={kit.bare} onClick={() => onOpen(r)}>{c.render?.(r) ?? String(r[c.key])}</button> : c.render?.(r) ?? String(r[c.key])}</td>
                  ))}
                </motion.tr>
              ))}
            </AnimatePresence>
          </tbody>
        </table>
      </div>
      {!shown.length && <p className={kit.muted} role="status">{empty}</p>}
      {removed.length > 0 && <Row><span role="status">{removed.length} removed</span><Button size="sm" variant="secondary" onClick={() => setRemoved([])}>Undo</Button></Row>}
    </Stack>
  )
}

/** The spreadsheet grid on ten thousand sample renewals, with a Reset that restores the data and the view. */
export function RecordTableDemo() {
  const [run, setRun] = useState(0)
  return (
    <div className={demo.demo}>
      <div className={demo.demoHead}>
        <h3 className={demo.demoTitle}>Renewals</h3>
        <Button size="sm" variant="ghost" onClick={() => setRun((n) => n + 1)}><RotateCcw size={14} aria-hidden="true" /> Reset</Button>
      </div>
      <DataGrid key={run} label="Renewals" />
    </div>
  )
}
