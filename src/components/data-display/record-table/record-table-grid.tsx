'use client'
import { Select } from '../../inputs/select/select'
import * as Menu from '@radix-ui/react-dropdown-menu'
import { AnimatePresence, animate, motion, useMotionValue, useTransform } from 'motion/react'
import { ArrowDown, ArrowUp, Check, Copy, CornerUpLeft, CornerUpRight, Download, Eye, FileDown, ListFilter, Search, StretchHorizontal, Trash2, X } from 'lucide-react'
import { memo, useEffect, useId, useMemo, useRef, useState, type ClipboardEvent, type CSSProperties, type KeyboardEvent, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type ReactNode, useSyncExternalStore } from 'react'
import { defocus, transitions } from '../../../design-system/motion/presets'
import { blur as blurToken, distance, duration, easing, iconSize, spring } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useTimeout } from '../../../hooks/use-timers'
import { clamp, seeded } from '../../../utilities/cx'
import styles from './record-table-grid.module.css'

/** A cell value. Empty number cells hold null. */
export type GridValue = string | number | null
/** One row. The id must be unique and stable. */
export type GridRow = { id: string; [key: string]: GridValue }
export type GridColumnType = 'text' | 'number' | 'currency' | 'percent' | 'select' | 'date'
export type GridDensity = 'compact' | 'standard' | 'comfortable'
export type GridSort = { key: string; dir: 'asc' | 'desc' }
export type GridColumn = {
  /** Row field this column reads and writes. */
  key: string
  /** Header text. Also used in CSV files and copied text. */
  label: string
  /** Starting width in px. */
  width?: number
  /** Number, currency and percent columns align right, parse typed numbers and get a figure in the totals row at the bottom. */
  type?: GridColumnType
  /** Decimal places shown for numbers. */
  decimals?: number
  /** False locks the column. Edits, pastes, fills and clears skip it. */
  editable?: boolean
  /** Choices of a select column. */
  options?: string[]
  /** Pinned columns are drawn first and stay on the left edge while the grid scrolls sideways. */
  pinned?: boolean
  /** Shows the person's initials in a small square marker before the text. */
  avatar?: boolean
  /** What the totals row shows. Sum for number and currency and average for percent when omitted. */
  aggregate?: 'sum' | 'average' | 'count' | 'none'
}
export type DataGridProps = {
  /** Accessible name of the grid, shown as its title. Also names the exported CSV file. */
  label?: string
  /** Column definitions in the order they are given. */
  columns?: GridColumn[]
  /** Rows the grid starts with. Ten thousand sample accounts when omitted. */
  defaultRows?: GridRow[]
  /** Called with the whole row list after every edit, fill, paste, clear, delete, undo or redo. */
  onRowsChange?: (rows: GridRow[]) => void
  /** Tallest the grid grows before it scrolls, in px. */
  maxHeight?: number
  /** Starting row height: 32, 40 or 48px. */
  defaultDensity?: GridDensity
  /** Shows six placeholder rows. */
  loading?: boolean
  /** Shown when there are no rows at all. */
  emptyMessage?: string
}

const GUTTER = 48
const HEAD = 44
const FILTER = 40
const TOTAL = 40
const BUFFER = 6
const rowHeights: Record<GridDensity, number> = { compact: 32, standard: 40, comfortable: 48 }
/** The smallest row on a coarse pointer, matching --touch-target. */
const TOUCH = 44
function watchPointer(notify: () => void) {
  const media = window.matchMedia?.('(pointer: coarse)')
  media?.addEventListener('change', notify)
  return () => media?.removeEventListener('change', notify)
}
const isNumeric = (t?: GridColumnType) => t === 'number' || t === 'currency' || t === 'percent'

const owners = ['Ava Mitchell', 'Daniel Kim', 'Emma Collins', 'Marcus Johnson', 'Priya Raman', 'Leo Martins', 'Hana Sato', 'Sam Okafor']
const regions = ['North America', 'Europe', 'Asia Pacific', 'Latin America', 'Middle East']
const statuses = ['Active', 'At risk', 'Trial', 'Paused', 'Churned']
const companies = ['Northwind', 'Fernhill', 'Cobalt', 'Juniper', 'Marlow', 'Tidal', 'Vale', 'Parcel', 'Lumen', 'Cedar', 'Brightline', 'Harbor', 'Pinecrest', 'Atlas', 'Meridian', 'Summit', 'Quartz', 'Larkspur', 'Ironwood', 'Beacon', 'Orchard', 'Saffron', 'Granite', 'Willow']
const head: [string, string, string, string][] = [
  ['Northwind', 'Ava Mitchell', 'North America', 'Active'], ['Fernhill', 'Daniel Kim', 'Europe', 'Active'], ['Cobalt', 'Daniel Kim', 'Europe', 'At risk'],
  ['Juniper', 'Marcus Johnson', 'Asia Pacific', 'Trial'], ['Marlow', 'Emma Collins', 'North America', 'Paused'], ['Tidal', 'Marcus Johnson', 'Latin America', 'Active'],
  ['Vale', 'Priya Raman', 'Middle East', 'At risk'],
]

/** Sample customer accounts: deterministic, so the first render never changes. */
export function sampleRows(count = 10000): GridRow[] {
  const r = seeded(7)
  const pick = <T,>(list: T[]) => list[Math.floor(r() * list.length)]
  return Array.from({ length: count }, (_, i) => {
    const h = head[i]
    const day = new Date(Date.UTC(2026, 0, 1) + Math.floor(r() * 540) * 86400000).toISOString().slice(0, 10)
    return {
      id: `r${i + 1}`,
      account: h ? h[0] : `${companies[i % companies.length]}${i >= companies.length ? ` ${Math.floor(i / companies.length) + 1}` : ''}`,
      owner: h ? h[1] : pick(owners), region: h ? h[2] : pick(regions), status: h ? h[3] : pick(statuses),
      revenue: Math.round(40 + r() * 960) * 100, usage: Math.round(40 + r() * 58), renews: day,
    }
  })
}
const sampleColumns: GridColumn[] = [
  { key: 'account', label: 'Account', width: 168, pinned: true },
  { key: 'owner', label: 'Owner', width: 188, type: 'select', options: owners, avatar: true },
  { key: 'region', label: 'Region', width: 148, type: 'select', options: regions },
  { key: 'status', label: 'Status', width: 112, type: 'select', options: statuses },
  { key: 'revenue', label: 'Annual revenue', width: 148, type: 'currency' },
  { key: 'usage', label: 'Seat usage', width: 112, type: 'percent' },
  { key: 'renews', label: 'Renews', width: 136, type: 'date' },
]

/* ---------- pure helpers ---------- */
const empty = (v: GridValue | undefined) => v === null || v === undefined || v === ''
const dayFormat = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
const isoDay = /^\d{4}-\d{2}-\d{2}$/
const validDay = (t: string) => {
  if (!isoDay.test(t)) return false
  const d = new Date(`${t}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === t
}
const collator = new Intl.Collator('en-US', { numeric: true, sensitivity: 'base' })
const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/** Display text: en-US grouping, $ for currency, % for percent, a true minus for negatives. */
export function formatCell(v: GridValue | undefined, col: GridColumn): string {
  if (empty(v)) return ''
  if (typeof v === 'number') {
    const body = Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: col.decimals ?? 0, maximumFractionDigits: col.decimals ?? 0 })
    const sign = v < 0 ? '\u2212' : ''
    return col.type === 'currency' ? `${sign}$${body}` : col.type === 'percent' ? `${sign}${body}%` : `${sign}${body}`
  }
  if (col.type === 'date' && validDay(String(v))) return dayFormat.format(new Date(`${v}T00:00:00Z`))
  return String(v)
}

/** Reads typed or pasted text. Numbers accept $, %, commas, spaces and accounting parentheses. */
export function parseCell(text: string, col: GridColumn): { ok: true; value: GridValue } | { ok: false } {
  const t = text.trim()
  if (col.type === 'select') {
    if (!t) return { ok: true, value: null }
    const hit = (col.options ?? []).find((o) => o.toLowerCase() === t.toLowerCase())
    return hit ? { ok: true, value: hit } : { ok: false }
  }
  if (isNumeric(col.type)) {
    if (!t) return { ok: true, value: null }
    const negative = /^\(.*\)$/.test(t)
    const cleaned = t.replace(/[$%,\s()]/g, '').replace('\u2212', '-')
    const n = Number(cleaned)
    return cleaned === '' || !Number.isFinite(n) ? { ok: false } : { ok: true, value: negative ? -n : n }
  }
  if (col.type === 'date') {
    if (!t) return { ok: true, value: null }
    const m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(t)
    if (!m) return { ok: false }
    const iso = `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`
    return validDay(iso) ? { ok: true, value: iso } : { ok: false }
  }
  return { ok: true, value: text }
}

function numberTest(expr: string): ((n: number) => boolean) | null | 'invalid' {
  const t = expr.trim().replace(/[$,%\s]/g, '')
  if (!t) return null
  const range = /^(-?\d+(?:\.\d+)?)\.\.(-?\d+(?:\.\d+)?)$/.exec(t)
  if (range) return (n) => n >= Number(range[1]) && n <= Number(range[2])
  const m = /^(>=|<=|!=|>|<|=)?(-?\d+(?:\.\d+)?)$/.exec(t)
  if (!m) return 'invalid'
  const x = Number(m[2])
  switch (m[1]) {
    case '>': return (n) => n > x
    case '>=': return (n) => n >= x
    case '<': return (n) => n < x
    case '<=': return (n) => n <= x
    case '!=': return (n) => n !== x
    default: return (n) => n === x
  }
}
const numberFilterInvalid = (expr: string) => numberTest(expr) === 'invalid'

function buildOrder(rows: GridRow[], cols: GridColumn[], sort: GridSort[], filters: Record<string, string>, search: string): number[] {
  const tests: ((row: GridRow) => boolean)[] = []
  for (const col of cols) {
    const f = filters[col.key]
    if (!f || !f.trim()) continue
    if (isNumeric(col.type)) {
      const test = numberTest(f)
      if (test && test !== 'invalid') tests.push((row) => typeof row[col.key] === 'number' && test(row[col.key] as number))
    } else {
      const exact = f.startsWith('='), exclude = f.startsWith('!')
      const q = plain(exact || exclude ? f.slice(1).trim() : f.trim())
      tests.push((row) => {
        const text = plain(formatCell(row[col.key], col))
        const hit = exact ? text === q : text.includes(q)
        return exclude ? !hit : hit
      })
    }
  }
  const terms = plain(search).split(/\s+/).filter(Boolean)
  if (terms.length) tests.push((row) => { const line = plain(cols.map((c) => formatCell(row[c.key], c)).join(' ')); return terms.every((t) => line.includes(t)) })
  const idx: number[] = []
  for (let i = 0; i < rows.length; i++) if (tests.every((t) => t(rows[i]))) idx.push(i)
  const keys = sort.flatMap((s) => { const col = cols.find((c) => c.key === s.key); return col ? [{ col, dir: s.dir === 'asc' ? 1 : -1 }] : [] })
  if (!keys.length) return idx
  return idx.sort((x, y) => {
    for (const k of keys) {
      const a = rows[x][k.col.key], b = rows[y][k.col.key]
      if (empty(a) || empty(b)) { if (empty(a) && empty(b)) continue; return empty(a) ? 1 : -1 }
      const c = typeof a === 'number' && typeof b === 'number' ? a - b : collator.compare(String(a), String(b))
      if (c) return c * k.dir
    }
    return x - y
  })
}

function parseTsv(text: string): string[][] {
  const out: string[][] = []
  let row: string[] = [], cell = '', quoted = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (quoted) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++ } else quoted = false } else cell += ch }
    else if (ch === '"' && cell === '') quoted = true
    else if (ch === '\t') { row.push(cell); cell = '' }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); out.push(row); row = []; cell = '' }
    else cell += ch
  }
  if (cell !== '' || row.length) { row.push(cell); out.push(row) }
  return out
}
const toTsv = (m: string[][]) => m.map((r) => r.map((c) => (/[\t\n"]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join('\t')).join('\n')
const toCsv = (m: string[][]) => m.map((r) => r.map((c) => (/[,"\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(',')).join('\r\n')

/** Values for a fill: an evenly spaced number run continues its series, anything else repeats. */
function extend(source: GridValue[], count: number): GridValue[] {
  const nums = source.every((v) => typeof v === 'number') ? (source as number[]) : null
  const step = nums && nums.length > 1 ? nums[1] - nums[0] : 0
  const series = nums && nums.length > 1 && nums.every((v, i) => i === 0 || Math.abs(v - nums[i - 1] - step) < 1e-9)
  return Array.from({ length: count }, (_, i) => (series && nums ? nums[nums.length - 1] + step * (i + 1) : source[i % source.length]))
}

/* ---------- small parts ---------- */
/** A number that rolls to its new value. */
function Roll({ value, format }: { value: number; format: (n: number) => string }) {
  const reduced = useReducedMotion()
  const mv = useMotionValue(value)
  const text = useTransform(mv, format)
  useEffect(() => {
    if (reduced) { mv.set(value); return }
    // A tween, not the digit spring: a count that falls by thousands must not lag behind the rows it describes.
    const controls = animate(mv, value, { duration: duration.slow, ease: [...easing.enter] })
    return () => controls.stop()
  }, [value, reduced, mv])
  return <motion.span>{text}</motion.span>
}

function Box({ checked, mixed, label, onChange, tab }: { checked: boolean; mixed?: boolean; label: string; onChange: () => void; tab?: boolean }) {
  return (
    <button type="button" role="checkbox" aria-checked={mixed ? 'mixed' : checked} aria-label={label} tabIndex={tab ? 0 : -1} className={styles.box} data-on={checked || mixed || undefined} onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); onChange() }}>
      {mixed ? <span className={styles.dash} aria-hidden="true" /> : checked ? <Check size={iconSize.xs} strokeWidth={3} aria-hidden="true" /> : null}
    </button>
  )
}

function Editor({ col, label, initial, typed, onCommit, onCancel }: { col: GridColumn; label: string; initial: string; typed: boolean; onCommit: (text: string, dr: number, dc: number, refocus: boolean) => boolean; onCancel: () => void }) {
  const [draft, setDraft] = useState(initial)
  const [bad, setBad] = useState(false)
  const done = useRef(false)
  const submit = (dr: number, dc: number) => { if (onCommit(draft, dr, dc, true)) done.current = true; else setBad(true) }
  const keys = (e: KeyboardEvent<HTMLElement>) => {
    e.stopPropagation()
    if (e.key === 'Escape') { e.preventDefault(); done.current = true; onCancel(); return }
    if (e.key === 'Enter') { e.preventDefault(); submit(e.shiftKey ? -1 : 1, 0); return }
    if (e.key === 'Tab') { e.preventDefault(); submit(0, e.shiftKey ? -1 : 1); return }
    if (typed && col.type !== 'select') {
      const move: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }
      const m = move[e.key]
      if (m) { e.preventDefault(); submit(m[0], m[1]) }
    }
  }
  const blur = () => { if (done.current) return; done.current = true; if (!onCommit(draft, 0, 0, false)) onCancel() }
  const common = { autoFocus: true, className: styles.editor, 'aria-label': label, 'aria-invalid': bad || undefined, 'data-invalid': bad || undefined, onKeyDown: keys, onBlur: blur } as const
  if (col.type === 'select') {
    return (
      <div className={styles.editor}>
        <Select variant="inline" label={label} defaultOpen value={draft ? 'option:' + draft : 'none'}
          options={[{ value: 'none', label: 'None' }, ...(col.options ?? []).map(label => ({ value: 'option:' + label, label }))]}
          onValueChange={value => {
            done.current = true
            if (!onCommit(value === 'none' ? '' : value.slice('option:'.length), 0, 0, true)) onCancel()
          }}
          onOpenChange={open => { if (!open && !done.current) onCancel() }} />
      </div>
    )
  }
  return (
    <input {...common} value={draft} inputMode={isNumeric(col.type) ? 'decimal' : undefined} onFocus={(e) => { const n = e.currentTarget.value.length; e.currentTarget.setSelectionRange(n, n) }} onChange={(e) => { setDraft(e.target.value); setBad(false) }} />
  )
}

type RowProps = {
  ri: number; row: GridRow; cols: GridColumn[]; lefts: number[]; widths: number[]; h: number; gid: string; pinned: number
  rng: string; active: number; fill: string; flash: string; checked: boolean; reduced: boolean
  editC: number; editNode: ReactNode; onCheck: (id: string) => void
  /** True when the row mounts because the view was sorted or filtered. */
  arriving: boolean; ring: string
}
const BodyRow = memo(function BodyRow(p: RowProps) {
  const { ri, row, cols, lefts, widths, h, gid, pinned } = p
  const [r0, r1, c0, c1] = p.rng ? p.rng.split(',').map(Number) : [-1, -1, -1, -1]
  const [f0, f1] = p.fill ? p.fill.split(',').map(Number) : [-1, -1]
  const flashed = p.flash ? p.flash.split(',').map(Number) : []
  const [settle, setSettle] = useState(p.arriving)
  return (
    <div role="row" aria-rowindex={ri + 2} aria-selected={p.checked} className={styles.row} data-checked={p.checked || undefined} data-settle={settle || undefined} onAnimationEnd={(e) => { if (e.target === e.currentTarget) setSettle(false) }} style={{ height: h, transform: `translateY(${ri * h}px)` }}>
      <div role="rowheader" className={styles.gutter} data-r={ri} data-gutter="" style={{ width: GUTTER }}>
        <span className={styles.num} aria-hidden="true">{ri + 1}</span>
        <span className={styles.gutterBox}><Box checked={p.checked} label={`Select ${String(row[cols[0]?.key ?? 'id'] ?? ri + 1)}`} onChange={() => p.onCheck(row.id)} /></span>
      </div>
      {cols.map((col, ci) => {
        const inRange = p.rng !== '' && ci >= c0 && ci <= c1
        const active = p.active === ci
        const editing = p.editC === ci
        const text = formatCell(row[col.key], col)
        return (
          <div key={col.key} role="gridcell" id={`${gid}-${ri}-${ci}`} aria-colindex={ci + 2} aria-selected={inRange} aria-readonly={col.editable === false || undefined}
            className={styles.cell} data-r={ri} data-c={ci} data-pinned={ci < pinned || undefined} data-end={isNumeric(col.type) || undefined}
            data-range={inRange || undefined} data-et={(inRange && ri === r0) || undefined} data-eb={(inRange && ri === r1) || undefined} data-el={(inRange && ci === c0) || undefined} data-er={(inRange && ci === c1) || undefined}
            data-fill={(p.fill !== '' && ci >= f0 && ci <= f1) || undefined} data-flash={flashed.includes(ci) || undefined}
            style={{ width: widths[ci], left: ci < pinned ? lefts[ci] : undefined, flexGrow: ci === cols.length - 1 ? 1 : 0 }}>
            {editing ? p.editNode : (
              <span className={styles.value}>
                {col.avatar && text && <span className={styles.initials} aria-hidden="true">{initialsOf(text)}</span>}
                <span className={styles.text}>{text}</span>
              </span>
            )}
            {active && <motion.span key={p.ring} className={styles.active} layoutId={p.reduced ? undefined : p.ring} transition={spring.snappy} aria-hidden="true" />}
            {inRange && ri === r1 && ci === c1 && !editing && <span className={styles.handle} data-handle="" aria-hidden="true" />}
          </div>
        )
      })}
    </div>
  )
})

const emptyFilters: Record<string, string> = {}
const plural = (n: number, word: string) => `${n.toLocaleString('en-US')} ${word}${n === 1 ? '' : 's'}`
const initialsOf = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase()

/** A spreadsheet grid: range selection, inline editing, fill handle, clipboard, undo, animated sorting, filters and a totals row over thousands of rows. */
export function DataGrid({ label = 'Accounts', columns = sampleColumns, defaultRows, onRowsChange, maxHeight = 440, defaultDensity, loading = false, emptyMessage = 'No rows yet' }: DataGridProps) {
  const gid = useId()
  const reduced = useReducedMotion()
  const later = useTimeout()
  const flashLater = useTimeout()
  const scroller = useRef<HTMLDivElement>(null)
  const [rows, setRows] = useState<GridRow[]>(() => defaultRows ?? sampleRows())
  const [sort, setSort] = useState<GridSort[]>([])
  const [filters, setFilters] = useState(emptyFilters)
  const [search, setSearch] = useState('')
  const [showFilters, setShowFilters] = useState(false)
  const [hidden, setHidden] = useState<string[]>([])
  const [chosen, setDensity] = useState<GridDensity | undefined>(defaultDensity)
  const [system, setSystem] = useState<GridDensity>('standard')
  const root = useRef<HTMLDivElement>(null)
  // Until someone picks a row height, follow the density of the page or subtree around the grid.
  useEffect(() => {
    const host = root.current?.closest('[data-density]')
    if (!host) return
    const read = () => { const value = host.getAttribute('data-density'); setSystem(value === 'compact' || value === 'comfortable' ? value : 'standard') }
    read()
    const observer = new MutationObserver(read)
    observer.observe(host, { attributes: true, attributeFilter: ['data-density'] })
    return () => observer.disconnect()
  }, [])
  const density = chosen ?? system
  const [widthOf, setWidthOf] = useState<Record<string, number>>({})
  const [checked, setChecked] = useState<string[]>([])
  const [sel, setSel] = useState({ ar: 0, ac: 0, fr: 0, fc: 0 })
  const [edit, setEdit] = useState<{ r: number; c: number; typed: string | null } | null>(null)
  const [history, setHistory] = useState<{ past: GridRow[][]; future: GridRow[][] }>({ past: [], future: [] })
  const [status, setStatus] = useState('')
  const [flash, setFlash] = useState<Map<number, string>>(new Map())
  const [fillTo, setFillTo] = useState<number | null>(null)
  const [first, setFirst] = useState(0)
  // Sorting gives every row a new identity, so none of them slides across another; filtering keeps them and closes the gaps.
  const [sorted, setSorted] = useState(0)
  const [viewed, setViewed] = useState(0)
  const [arriving, setArriving] = useState(false)
  const settleLater = useTimeout()

  const ordered = useMemo(() => [...columns.filter((c) => c.pinned), ...columns.filter((c) => !c.pinned)], [columns])
  const cols = useMemo(() => ordered.filter((c) => !hidden.includes(c.key)), [ordered, hidden])
  const pinned = cols.filter((c) => c.pinned).length
  const widths = cols.map((c) => widthOf[c.key] ?? c.width ?? 140)
  const lefts = widths.reduce<number[]>((acc, _w, i) => { acc.push(i === 0 ? GUTTER : acc[i - 1] + widths[i - 1]); return acc }, [])
  const total = GUTTER + widths.reduce((a, b) => a + b, 0)
  const pinnedWidth = GUTTER + widths.slice(0, pinned).reduce((a, b) => a + b, 0)
  const [order, setOrder] = useState<number[]>(() => buildOrder(rows, cols, sort, filters, search))
  // A finger needs a full target on every row, whichever row height is chosen.
  const coarse = useSyncExternalStore(watchPointer, () => window.matchMedia?.('(pointer: coarse)').matches ?? false, () => false)
  const h = coarse ? Math.max(rowHeights[density], TOUCH) : rowHeights[density]
  const headH = HEAD + (showFilters ? FILTER : 0) + TOTAL
  const view = (next: Partial<{ rows: GridRow[]; sort: GridSort[]; filters: Record<string, string>; search: string; cols: GridColumn[] }>) => {
    setOrder(buildOrder(next.rows ?? rows, next.cols ?? cols, next.sort ?? sort, next.filters ?? filters, next.search ?? search))
    // The selection ring glides between cells, but appears in place when the rows under it change.
    setViewed((n) => n + 1)
    setArriving(true)
    settleLater(() => setArriving(false), duration.deliberate * 1000)
  }
  const announce = (message: string) => { setStatus(message); later(() => setStatus(''), 3200) }
  const focusGrid = () => scroller.current?.focus({ preventScroll: true })
  const maxR = order.length - 1, maxC = cols.length - 1
  const range = { r0: Math.min(sel.ar, sel.fr), r1: Math.max(sel.ar, sel.fr), c0: Math.min(sel.ac, sel.fc), c1: Math.max(sel.ac, sel.fc) }
  const checkedSet = useMemo(() => new Set(checked), [checked])

  /* ----- data changes ----- */
  const markFlash = (cells: [number, number][]) => {
    const next = new Map<number, string>()
    for (const [r, c] of cells) next.set(r, next.has(r) ? `${next.get(r)},${c}` : String(c))
    setFlash(next)
    flashLater(() => setFlash(new Map()), 900)
  }
  const commit = (next: GridRow[], message: string, cells: [number, number][] = [], track = true) => {
    if (track) setHistory((hst) => ({ past: [...hst.past.slice(-99), rows], future: [] }))
    setRows(next)
    onRowsChange?.(next)
    if (next.length !== rows.length) view({ rows: next })
    if (cells.length) markFlash(cells)
    announce(message)
  }
  const patch = (changes: { r: number; c: number; value: GridValue }[], message: string, flashIt = false): boolean => {
    const next = rows.slice()
    const copies = new Map<number, GridRow>()
    const done: [number, number][] = []
    for (const ch of changes) {
      const idx = order[ch.r], col = cols[ch.c]
      if (idx === undefined || !col || col.editable === false) continue
      const row = copies.get(idx) ?? { ...next[idx] }
      row[col.key] = ch.value
      copies.set(idx, row)
      next[idx] = row
      done.push([ch.r, ch.c])
    }
    if (!copies.size) { announce('This column is locked'); return false }
    commit(next, message, flashIt ? done : [])
    return true
  }
  const undo = () => {
    const prev = history.past[history.past.length - 1]
    if (!prev) return
    setHistory({ past: history.past.slice(0, -1), future: [rows, ...history.future] })
    setRows(prev); onRowsChange?.(prev)
    if (prev.length !== rows.length) view({ rows: prev })
    announce('Last change undone')
  }
  const redo = () => {
    const next = history.future[0]
    if (!next) return
    setHistory({ past: [...history.past, rows], future: history.future.slice(1) })
    setRows(next); onRowsChange?.(next)
    if (next.length !== rows.length) view({ rows: next })
    announce('Change restored')
  }
  const valueAt = (r: number, c: number): GridValue => rows[order[r]]?.[cols[c]?.key] ?? null
  const clearRange = () => {
    const changes: { r: number; c: number; value: GridValue }[] = []
    for (let r = range.r0; r <= range.r1; r++) for (let c = range.c0; c <= range.c1; c++) changes.push({ r, c, value: cols[c]?.type === 'text' || !cols[c]?.type ? '' : null })
    patch(changes, 'Cells emptied')
  }
  const fillRange = (toRow: number) => {
    const changes: { r: number; c: number; value: GridValue }[] = []
    for (let c = range.c0; c <= range.c1; c++) {
      const source: GridValue[] = []
      for (let r = range.r0; r <= range.r1; r++) source.push(valueAt(r, c))
      extend(source, toRow - range.r1).forEach((value, i) => changes.push({ r: range.r1 + 1 + i, c, value }))
    }
    if (changes.length && patch(changes, `Filled ${plural(changes.length, 'cell')} downward`, true)) setSel((s) => ({ ...s, fr: toRow, ar: Math.min(s.ar, range.r0), fc: s.fc }))
  }
  const fillDown = () => {
    if (range.r1 === range.r0) return
    const changes: { r: number; c: number; value: GridValue }[] = []
    for (let c = range.c0; c <= range.c1; c++) for (let r = range.r0 + 1; r <= range.r1; r++) changes.push({ r, c, value: valueAt(range.r0, c) })
    patch(changes, 'First value copied down', true)
  }
  const matrix = () => {
    const m: string[][] = []
    for (let r = range.r0; r <= range.r1; r++) { const line: string[] = []; for (let c = range.c0; c <= range.c1; c++) line.push(formatCell(valueAt(r, c), cols[c])); m.push(line) }
    return m
  }
  const onCopy = (e: ClipboardEvent<HTMLDivElement>) => {
    if (edit || !order.length) return
    e.preventDefault()
    e.clipboardData.setData('text/plain', toTsv(matrix()))
    announce(`Copied ${plural((range.r1 - range.r0 + 1) * (range.c1 - range.c0 + 1), 'cell')}`)
  }
  const onCut = (e: ClipboardEvent<HTMLDivElement>) => { onCopy(e); if (!edit) clearRange() }
  const onPaste = (e: ClipboardEvent<HTMLDivElement>) => {
    if (edit || !order.length) return
    e.preventDefault()
    const m = parseTsv(e.clipboardData.getData('text/plain'))
    if (!m.length) return
    const w = Math.max(...m.map((r) => r.length)), hh = m.length
    const spanR = range.r1 - range.r0 + 1, spanC = range.c1 - range.c0 + 1
    const tile = spanR % hh === 0 && spanC % w === 0 && (spanR > hh || spanC > w)
    const rowsToFill = tile ? spanR : hh, colsToFill = tile ? spanC : w
    const changes: { r: number; c: number; value: GridValue }[] = []
    let skipped = 0
    for (let i = 0; i < rowsToFill; i++) for (let j = 0; j < colsToFill; j++) {
      const r = range.r0 + i, c = range.c0 + j
      if (r > maxR || c > maxC) continue
      const parsed = parseCell(m[i % hh][j % w] ?? '', cols[c])
      if (parsed.ok) changes.push({ r, c, value: parsed.value }); else skipped++
    }
    if (changes.length && patch(changes, `Pasted ${plural(changes.length, 'cell')}${skipped ? `, ${skipped} did not fit` : ''}`, true)) setSel({ ar: range.r0, ac: range.c0, fr: Math.min(maxR, range.r0 + rowsToFill - 1), fc: Math.min(maxC, range.c0 + colsToFill - 1) })
    else if (skipped) announce(`Skipped ${skipped} values that did not fit`)
  }

  /* ----- view changes ----- */
  const onSort = (key: string, additive: boolean) => {
    const cur = sort.find((s) => s.key === key)
    let next: GridSort[]
    if (additive) next = !cur ? [...sort, { key, dir: 'asc' }] : cur.dir === 'asc' ? sort.map((s) => (s.key === key ? { key, dir: 'desc' as const } : s)) : sort.filter((s) => s.key !== key)
    else next = !cur || sort.length > 1 ? [{ key, dir: 'asc' }] : cur.dir === 'asc' ? [{ key, dir: 'desc' }] : []
    setSort(next); setSorted((n) => n + 1); view({ sort: next })
    const name = cols.find((c) => c.key === key)?.label ?? key
    announce(next.find((s) => s.key === key) ? `Sorted by ${name} ${next.find((s) => s.key === key)?.dir === 'asc' ? 'ascending' : 'descending'}` : `Sort by ${name} cleared`)
  }
  const setFilter = (key: string, value: string) => { const next = { ...filters, [key]: value }; setFilters(next); view({ filters: next }) }
  const clearFilters = () => { setFilters(emptyFilters); setSearch(''); view({ filters: emptyFilters, search: '' }) }
  const toggleColumn = (key: string) => {
    const next = hidden.includes(key) ? hidden.filter((k) => k !== key) : [...hidden, key]
    setHidden(next)
    const nextCols = ordered.filter((c) => !next.includes(c.key))
    view({ cols: nextCols })
    setSel((s) => ({ ar: s.ar, ac: Math.min(s.ac, nextCols.length - 1), fr: s.fr, fc: Math.min(s.fc, nextCols.length - 1) }))
  }
  const onCheck = (id: string) => setChecked((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]))
  const allIds = order.map((i) => rows[i].id)
  const allChecked = allIds.length > 0 && allIds.every((id) => checkedSet.has(id))
  const toggleAll = () => setChecked(allChecked ? [] : allIds)
  const checkedRows = rows.filter((r) => checkedSet.has(r.id))
  const deleteChecked = () => {
    const next = rows.filter((r) => !checkedSet.has(r.id))
    commit(next, `Removed ${plural(checked.length, 'row')}`)
    setChecked([])
    view({ rows: next })
  }
  const exportCsv = (list: GridRow[]) => {
    const text = '\ufeff' + toCsv([cols.map((c) => c.label), ...list.map((r) => cols.map((c) => formatCell(r[c.key], c)))])
    const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url; a.download = `${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`
    document.body.appendChild(a); a.click(); a.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 0)
    announce(`Exported ${plural(list.length, 'row')}`)
  }
  const copyChecked = () => {
    const text = toTsv([cols.map((c) => c.label), ...checkedRows.map((r) => cols.map((c) => formatCell(r[c.key], c)))])
    void navigator.clipboard?.writeText(text).then(() => announce(`Copied ${plural(checkedRows.length, 'row')}`), () => announce('Could not copy to the clipboard'))
  }

  /* ----- editing ----- */
  const startEdit = (typed: string | null, at = sel) => {
    const col = cols[at.ac]
    if (!col || !order.length) return
    if (col.editable === false) { announce('This column is locked'); return }
    setEdit({ r: at.ar, c: at.ac, typed })
  }
  const commitEdit = (text: string, dr: number, dc: number, refocus: boolean): boolean => {
    if (!edit) return true
    const col = cols[edit.c]
    const parsed = parseCell(text, col)
    if (!parsed.ok) return false
    const old = valueAt(edit.r, edit.c)
    if (parsed.value !== old && !(empty(parsed.value) && empty(old))) patch([{ r: edit.r, c: edit.c, value: parsed.value }], `${col.label} changed`)
    setEdit(null)
    if (dr || dc) { const r = clamp(edit.r + dr, 0, maxR), c = clamp(edit.c + dc, 0, maxC); setSel({ ar: r, ac: c, fr: r, fc: c }) }
    if (refocus) focusGrid()
    return true
  }
  const cancelEdit = () => { setEdit(null); focusGrid() }

  /* ----- keyboard ----- */
  const go = (r: number, c: number, extendRange: boolean) => {
    const nr = clamp(r, 0, maxR), nc = clamp(c, 0, maxC)
    setSel((s) => (extendRange ? { ...s, fr: nr, fc: nc } : { ar: nr, ac: nc, fr: nr, fc: nc }))
  }
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (edit || e.target !== e.currentTarget) return
    const mod = e.ctrlKey || e.metaKey
    const k = e.key
    if (mod && !e.altKey) {
      const lower = k.toLowerCase()
      if (lower === 'a') { e.preventDefault(); setSel({ ar: 0, ac: 0, fr: maxR, fc: maxC }); return }
      if (lower === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return }
      if (lower === 'y') { e.preventDefault(); redo(); return }
      if (lower === 'd') { e.preventDefault(); fillDown(); return }
      if (k === 'Home') { e.preventDefault(); go(0, 0, e.shiftKey); return }
      if (k === 'End') { e.preventDefault(); go(maxR, maxC, e.shiftKey); return }
    }
    const arrows: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }
    const a = arrows[k]
    if (a) {
      e.preventDefault()
      const [br, bc] = e.shiftKey ? [sel.fr, sel.fc] : [sel.ar, sel.ac]
      go(mod ? (a[0] < 0 ? 0 : a[0] > 0 ? maxR : br) : br + a[0], mod ? (a[1] < 0 ? 0 : a[1] > 0 ? maxC : bc) : bc + a[1], e.shiftKey)
      return
    }
    if (k === 'Home') { e.preventDefault(); go(sel.ar, 0, e.shiftKey); return }
    if (k === 'End') { e.preventDefault(); go(sel.ar, maxC, e.shiftKey); return }
    if (k === 'PageDown' || k === 'PageUp') { e.preventDefault(); const page = Math.max(1, Math.floor((maxHeight - headH) / h)); go(sel.fr + (k === 'PageDown' ? page : -page), sel.fc, e.shiftKey); return }
    if (k === 'Tab') { const nc = sel.ac + (e.shiftKey ? -1 : 1); if (nc >= 0 && nc <= maxC) { e.preventDefault(); go(sel.ar, nc, false) } return }
    if (k === 'Enter' || k === 'F2') { e.preventDefault(); startEdit(null); return }
    if (k === 'Delete' || k === 'Backspace') { e.preventDefault(); clearRange(); return }
    if (k === 'Escape') { e.preventDefault(); if (range.r0 !== range.r1 || range.c0 !== range.c1) setSel((s) => ({ ...s, fr: s.ar, fc: s.ac })); else setChecked([]); return }
    if (k === ' ' && e.shiftKey) { e.preventDefault(); const ids: string[] = []; for (let r = range.r0; r <= range.r1; r++) ids.push(rows[order[r]].id); setChecked((c) => (ids.every((id) => c.includes(id)) ? c.filter((x) => !ids.includes(x)) : [...new Set([...c, ...ids])])); return }
    if (k.length === 1 && !mod && !e.altKey) { e.preventDefault(); startEdit(k) }
  }

  /* ----- pointer ----- */
  const drag = useRef<'range' | 'fill' | null>(null)
  const cellAt = (x: number, y: number) => {
    const el = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-r]')
    if (!el) return null
    return { r: Number(el.dataset.r), c: el.dataset.c === undefined ? null : Number(el.dataset.c) }
  }
  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return
    const target = e.target as HTMLElement
    if (target.closest('[data-editor]') || target.tagName === 'SELECT' || target.tagName === 'INPUT') return
    if (target.closest('[data-handle]')) { drag.current = 'fill'; if (e.pointerType === 'mouse') e.currentTarget.setPointerCapture(e.pointerId); setFillTo(range.r1); e.preventDefault(); return }
    const cell = target.closest<HTMLElement>('[data-r]')
    if (!cell) return
    const r = Number(cell.dataset.r)
    if (cell.dataset.c === undefined) { setSel({ ar: r, ac: 0, fr: r, fc: maxC }); focusGrid(); return }
    const c = Number(cell.dataset.c)
    if (e.shiftKey) setSel((s) => ({ ...s, fr: r, fc: c }))
    else setSel({ ar: r, ac: c, fr: r, fc: c })
    drag.current = 'range'
    if (e.pointerType === 'mouse') e.currentTarget.setPointerCapture(e.pointerId)
    if (document.activeElement !== e.currentTarget) { e.preventDefault(); focusGrid() }
  }
  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!drag.current) return
    const at = cellAt(e.clientX, e.clientY)
    if (!at) return
    if (drag.current === 'range' && at.c !== null) setSel((s) => (s.fr === at.r && s.fc === at.c ? s : { ...s, fr: at.r, fc: at.c as number }))
    if (drag.current === 'fill') setFillTo(Math.max(range.r1, Math.min(maxR, at.r)))
  }
  const endDrag = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId)
    if (drag.current === 'fill' && fillTo !== null && fillTo > range.r1) fillRange(fillTo)
    drag.current = null
    setFillTo(null)
  }
  const onDoubleClick = (e: ReactMouseEvent<HTMLDivElement>) => {
    const at = cellAt(e.clientX, e.clientY)
    if (at && at.c !== null) startEdit(null, { ar: at.r, ac: at.c, fr: at.r, fc: at.c })
  }
  const tapped = useRef<string>('')
  const onClick = (e: ReactMouseEvent<HTMLDivElement>) => {
    const cell = (e.target as HTMLElement).closest<HTMLElement>('[data-c]')
    if (!cell || (e.nativeEvent as PointerEvent).pointerType !== 'touch') return
    const key = `${cell.dataset.r},${cell.dataset.c}`
    if (tapped.current === key) startEdit(null, { ar: Number(cell.dataset.r), ac: Number(cell.dataset.c), fr: 0, fc: 0 })
    tapped.current = key
  }
  const resizing = useRef<{ x: number; w: number } | null>(null)

  /* ----- scrolling ----- */
  const onScroll = () => { const el = scroller.current; if (el) setFirst(Math.floor(el.scrollTop / h)) }
  useEffect(() => {
    const el = scroller.current
    if (!el) return
    const top = sel.fr * h, bottom = top + h
    const visible = el.clientHeight - headH
    if (top < el.scrollTop) el.scrollTop = top
    else if (visible > 0 && bottom > el.scrollTop + visible) el.scrollTop = bottom - visible
    if (sel.fc >= pinned && lefts[sel.fc] !== undefined) {
      const left = lefts[sel.fc], right = left + widths[sel.fc]
      if (left < el.scrollLeft + pinnedWidth) el.scrollLeft = left - pinnedWidth
      else if (right > el.scrollLeft + el.clientWidth) el.scrollLeft = right - el.clientWidth
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel.fr, sel.fc])

  /* ----- derived display ----- */
  const viewRows = Math.ceil((maxHeight - headH) / h)
  const start = Math.max(0, first - BUFFER)
  const end = Math.min(order.length, first + viewRows + BUFFER + 1)
  const totals = useMemo(() => cols.map((c) => {
    const kind = c.aggregate ?? (c.type === 'currency' || c.type === 'number' ? 'sum' : c.type === 'percent' ? 'average' : 'none')
    if (kind === 'none') return null
    let sum = 0, n = 0
    for (const i of order) { const v = rows[i][c.key]; if (!empty(v)) { n++; if (typeof v === 'number') sum += v } }
    return { kind, value: kind === 'count' ? n : kind === 'average' ? (n ? sum / n : 0) : sum }
  }), [cols, order, rows])
  const stats = useMemo(() => {
    let count = 0, sum = 0, nums = 0
    for (let r = range.r0; r <= range.r1; r++) for (let c = range.c0; c <= range.c1; c++) {
      const v = rows[order[r]]?.[cols[c]?.key]
      if (!empty(v)) { count++; if (typeof v === 'number') { sum += v; nums++ } }
    }
    return { count, sum, nums }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, order, cols, sel])
  const address = `${String.fromCharCode(65 + Math.min(sel.ac, 25))}${sel.ar + 1}`
  const sortOf = (key: string) => { const i = sort.findIndex((s) => s.key === key); return i < 0 ? null : { dir: sort[i].dir, n: sort.length > 1 ? i + 1 : 0 } }
  const rngFor = (ri: number) => (ri >= range.r0 && ri <= range.r1 ? `${range.r0},${range.r1},${range.c0},${range.c1}` : '')
  const fillFor = (ri: number) => (fillTo !== null && ri > range.r1 && ri <= fillTo ? `${range.c0},${range.c1}` : '')
  const bulk = checked.length > 0
  // The outgoing face leaves almost at once, so the two never read on top of each other.
  const swap = {
    initial: { opacity: 0, y: reduced ? 0 : distance.sm },
    animate: { opacity: 1, y: 0, transition: { ...transitions.enter, delay: reduced ? 0 : duration.instant } },
    exit: { opacity: 0, transition: { duration: reduced ? 0 : duration.instant } },
  }
  const filtered = order.length !== rows.length
  const fmtRows = (n: number) => `${Math.round(n).toLocaleString('en-US')} rows`

  const body: ReactNode[] = []
  for (let ri = start; ri < end; ri++) {
    const row = rows[order[ri]]
    if (!row) continue
    const ed = edit && edit.r === ri ? edit : null
    const edCol = ed ? cols[ed.c] : null
    const current = ed ? String(valueAt(ri, ed.c) ?? '') : ''
    const typedKey = ed?.typed ?? null
    const initial = typedKey === null ? current : edCol?.type === 'select' ? (edCol.options ?? []).find((o) => o.toLowerCase().startsWith(typedKey.toLowerCase())) ?? current : typedKey
    body.push(
      <BodyRow key={`${sorted}:${row.id}`} arriving={arriving} ring={`${gid}-active-${viewed}`} ri={ri} row={row} cols={cols} lefts={lefts} widths={widths} h={h} gid={gid} pinned={pinned} rng={rngFor(ri)} active={ri === sel.ar ? sel.ac : -1}
        fill={fillFor(ri)} flash={flash.get(ri) ?? ''} checked={checkedSet.has(row.id)} reduced={reduced} onCheck={onCheck}
        editC={ed ? ed.c : -1}
        editNode={ed && edCol ? <Editor key={`${ri}-${ed.c}`} col={edCol} label={`${edCol.label}, row ${ri + 1}`} typed={typedKey !== null} initial={initial} onCommit={commitEdit} onCancel={cancelEdit} /> : null} />,
    )
  }

  const toolButton = (name: string, icon: ReactNode, onClick?: () => void, extra?: { disabled?: boolean; pressed?: boolean }) => (
    <button type="button" className={styles.tool} aria-label={name} title={name} disabled={extra?.disabled} aria-pressed={extra?.pressed} data-on={extra?.pressed || undefined} onClick={onClick}>{icon}</button>
  )

  return (
    <div ref={root} className={styles.root} data-house="" data-row-height={density}>
      <div className={styles.titleBand}>
        <div className={styles.heading}>
          <h3 className={styles.title}>{label}</h3>
          <span className={styles.rowCount}>
            <Roll value={order.length} format={fmtRows} />
            {filtered && <button type="button" className={styles.link} onClick={clearFilters}>Show every row</button>}
          </span>
        </div>
        <span className={styles.tools}>
          {toolButton('Download CSV', <FileDown size={iconSize.md} aria-hidden="true" />, () => exportCsv(order.map((i) => rows[i])))}
          <Menu.Root>
            <Menu.Trigger asChild>{toolButton('Row height', <StretchHorizontal size={iconSize.md} aria-hidden="true" />)}</Menu.Trigger>
            <Menu.Portal>
              <Menu.Content className={styles.menu} data-house="" align="end" sideOffset={6}>
                <Menu.Label className={styles.menuLabel}>Row height</Menu.Label>
                <Menu.RadioGroup value={density} onValueChange={(v) => setDensity(v as GridDensity)}>
                  {(['compact', 'standard', 'comfortable'] as const).map((d) => (
                    <Menu.RadioItem key={d} value={d} className={styles.menuItem}>
                      <span className={styles.menuCheck}><Menu.ItemIndicator><Check size={iconSize.sm} aria-hidden="true" /></Menu.ItemIndicator></span>{d[0].toUpperCase() + d.slice(1)}
                    </Menu.RadioItem>
                  ))}
                </Menu.RadioGroup>
              </Menu.Content>
            </Menu.Portal>
          </Menu.Root>
          <Menu.Root>
            <Menu.Trigger asChild>{toolButton('Fields', <Eye size={iconSize.md} aria-hidden="true" />)}</Menu.Trigger>
            <Menu.Portal>
              <Menu.Content className={styles.menu} data-house="" align="end" sideOffset={6}>
                <Menu.Label className={styles.menuLabel}>Show columns</Menu.Label>
                {ordered.map((c) => (
                  <Menu.CheckboxItem key={c.key} className={styles.menuItem} checked={!hidden.includes(c.key)} onSelect={(e) => e.preventDefault()} onCheckedChange={() => toggleColumn(c.key)}>
                    <span className={styles.menuCheck}><Menu.ItemIndicator><Check size={iconSize.sm} aria-hidden="true" /></Menu.ItemIndicator></span>{c.label}
                  </Menu.CheckboxItem>
                ))}
              </Menu.Content>
            </Menu.Portal>
          </Menu.Root>
          {toolButton('Narrow down', <ListFilter size={iconSize.md} aria-hidden="true" />, () => setShowFilters((v) => !v), { pressed: showFilters })}
        </span>
      </div>
      <div className={styles.toolbar}>
        <AnimatePresence mode="popLayout" initial={false}>
          {bulk ? (
            <motion.div key="bulk" className={styles.toolbarRow} role="toolbar" aria-label="Checked rows" {...swap}>
              <span className={styles.count}><Roll value={checked.length} format={(n) => `${Math.round(n)} selected`} /></span>
              <button type="button" className={styles.pillBtn} onClick={copyChecked}><Copy size={iconSize.sm} aria-hidden="true" /><span>Copy</span></button>
              <button type="button" className={styles.pillBtn} onClick={() => exportCsv(checkedRows)}><Download size={iconSize.sm} aria-hidden="true" /><span>Export</span></button>
              <button type="button" className={styles.pillBtn} data-danger="" onClick={deleteChecked}><Trash2 size={iconSize.sm} aria-hidden="true" /><span>Delete</span></button>
              <button type="button" className={styles.pillBtn} onClick={() => setChecked([])}><X size={iconSize.sm} aria-hidden="true" /><span>Clear</span></button>
            </motion.div>
          ) : (
            <motion.div key="tools" className={styles.toolbarRow} {...swap}>
              <label className={styles.search}>
                <Search size={iconSize.md} aria-hidden="true" />
                <input type="search" placeholder={`Find in ${label.toLowerCase()}`} aria-label={`Find in ${label.toLowerCase()}`} value={search}
                  onChange={(e) => { setSearch(e.target.value); view({ search: e.target.value }) }}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === 'ArrowDown') { e.preventDefault(); focusGrid() } else if (e.key === 'Escape') { if (search) { setSearch(''); view({ search: '' }) } else focusGrid() } }} />
              </label>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div ref={scroller} className={styles.scroller} role={'grid'} tabIndex={0} aria-label={label} aria-describedby={`${gid}-help`} aria-multiselectable="true" aria-rowcount={order.length + 2} aria-colcount={cols.length + 1} aria-busy={loading || undefined}
        aria-activedescendant={order.length && !edit ? `${gid}-${sel.ar}-${sel.ac}` : undefined}
        style={{ maxHeight, '--row-h': `${h}px`, '--head-h': `${HEAD}px`, '--filter-h': `${FILTER}px`, '--total-h': `${TOTAL}px` } as CSSProperties}
        onScroll={onScroll} onKeyDown={onKeyDown} onCopy={onCopy} onCut={onCut} onPaste={onPaste}
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={endDrag} onPointerCancel={endDrag} onDoubleClick={onDoubleClick} onClick={onClick}>
        <div className={styles.sizer} style={{ minWidth: total }}>
          <div role="row" aria-rowindex={1} className={styles.head}>
            <div role="columnheader" className={styles.hcell} data-gutter="" data-pinned="" style={{ width: GUTTER, left: 0 }}>
              <Box checked={allChecked} mixed={!allChecked && checked.length > 0} label="Check every row" onChange={toggleAll} tab />
            </div>
            {cols.map((c, ci) => {
              const s = sortOf(c.key)
              return (
                <div key={c.key} role="columnheader" aria-colindex={ci + 2} aria-sort={s ? (s.dir === 'asc' ? 'ascending' : 'descending') : undefined} className={styles.hcell} data-pinned={ci < pinned || undefined} data-end={isNumeric(c.type) || undefined} data-sorted={s ? '' : undefined}
                  style={{ width: widths[ci], left: ci < pinned ? lefts[ci] : undefined, flexGrow: ci === cols.length - 1 ? 1 : 0 }}>
                  <button type="button" className={styles.sortBtn} aria-label={`${c.label}, sort${s ? `, ${s.dir === 'asc' ? 'ascending' : 'descending'}${s.n ? `, priority ${s.n}` : ''}` : ''}. Alt and arrow keys resize.`}
                    onClick={(e) => onSort(c.key, e.shiftKey)}
                    onKeyDown={(e) => { if (e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); setWidthOf((w) => ({ ...w, [c.key]: clamp(widths[ci] + (e.key === 'ArrowRight' ? 16 : -16), 72, 560) })) } }}>
                    <span className={styles.text}>{c.label}</span>
                    {s && <motion.span key={s.dir} className={styles.sortIcon} initial={reduced ? false : { opacity: 0, y: s.dir === 'asc' ? 4 : -4, filter: defocus(blurToken.subtle) }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)', transitionEnd: { filter: 'none' } }} transition={transitions.press}>{s.dir === 'asc' ? <ArrowUp size={iconSize.xs} aria-hidden="true" /> : <ArrowDown size={iconSize.xs} aria-hidden="true" />}{s.n > 0 && <span className={styles.prio}>{s.n}</span>}</motion.span>}
                  </button>
                  <span className={styles.resize} aria-hidden="true"
                    onPointerDown={(e) => { e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); resizing.current = { x: e.clientX, w: widths[ci] } }}
                    onPointerMove={(e) => { const r = resizing.current; if (r && e.currentTarget.hasPointerCapture(e.pointerId)) setWidthOf((w) => ({ ...w, [c.key]: clamp(r.w + e.clientX - r.x, 72, 560) })) }}
                    onPointerUp={() => { resizing.current = null }} />
                </div>
              )
            })}
          </div>
          <AnimatePresence initial={false}>
          {showFilters && (
            <motion.div key="filters" role="row" aria-rowindex={2} className={styles.filters} initial={reduced ? false : { height: 0, opacity: 0 }} animate={{ height: FILTER, opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={reduced ? { duration: 0 } : transitions.collapse}>
              <div className={styles.hcell} data-gutter="" data-pinned="" style={{ width: GUTTER, left: 0 }} />
              {cols.map((c, ci) => {
                const bad = isNumeric(c.type) && numberFilterInvalid(filters[c.key] ?? '')
                return (
                  <div key={c.key} role="gridcell" className={styles.hcell} data-pinned={ci < pinned || undefined} style={{ width: widths[ci], left: ci < pinned ? lefts[ci] : undefined, flexGrow: ci === cols.length - 1 ? 1 : 0 }}>
                    <input className={styles.filterInput} placeholder="Match" aria-label={`Filter ${c.label}`} aria-invalid={bad || undefined} title={isNumeric(c.type) ? 'Use >100, <=5, =12 or 10..50' : 'Text to match. Start with = for an exact match or ! to leave matches out'}
                      value={filters[c.key] ?? ''} onChange={(e) => setFilter(c.key, e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === 'ArrowDown') { e.preventDefault(); focusGrid() } else if (e.key === 'Escape') { if (filters[c.key]) setFilter(c.key, ''); else focusGrid() } }} />
                  </div>
                )
              })}
            </motion.div>
          )}
          </AnimatePresence>
          <div className={styles.body} style={{ height: Math.max(order.length * h, order.length ? 0 : 120) }}>
            {loading ? Array.from({ length: 6 }, (_, i) => <div key={i} className={styles.skeleton} style={{ top: i * h, height: h }}><span /></div>) : body}
            {!loading && !order.length && (
              <p className={styles.empty} role="status">
                {rows.length ? 'No rows match these filters' : emptyMessage}
                {rows.length > 0 && <button type="button" className={styles.link} onClick={clearFilters}>Clear filters</button>}
              </p>
            )}
          </div>
          <div role="row" className={styles.totals} aria-rowindex={order.length + 2}>
            <div className={styles.hcell} data-gutter="" data-pinned="" style={{ width: GUTTER, left: 0 }} />
            {cols.map((c, ci) => {
              const t = totals[ci]
              const text = ci === 0 ? fmtRows(order.length) : null
              return (
                <div key={c.key} role="gridcell" aria-label={t ? `${c.label} ${t.kind} ${formatCell(Math.round(t.value * 100) / 100, c)}` : ci === 0 ? fmtRows(order.length) : undefined}
                  className={styles.hcell} data-pinned={ci < pinned || undefined} data-end={isNumeric(c.type) || undefined} data-total=""
                  style={{ width: widths[ci], left: ci < pinned ? lefts[ci] : undefined, flexGrow: ci === cols.length - 1 ? 1 : 0 }}>
                  <span className={styles.text}>{t ? <Roll value={t.value} format={(n) => formatCell(Math.round(n * 100) / 100, c)} /> : text}</span>
                </div>
              )
            })}
          </div>
        </div>
      </div>

      <div className={styles.foot}>
        <span className={styles.address} title="Selected cell">{address}</span>
        <span className={styles.stat}>Cells with data <b><Roll value={stats.count} format={(n) => String(Math.round(n))} /></b></span>
        {stats.nums > 1 && <span className={styles.stat}>Sum <b><Roll value={stats.sum} format={(n) => Math.round(n).toLocaleString('en-US')} /></b></span>}
        {stats.nums > 1 && <span className={styles.stat}>Mean <b><Roll value={stats.sum / stats.nums} format={(n) => Math.round(n).toLocaleString('en-US')} /></b></span>}
        <span className={styles.spacer} />
        <span className={styles.history}>
          <button type="button" className={styles.textBtn} disabled={!history.past.length} onClick={undo}><CornerUpLeft size={iconSize.sm} aria-hidden="true" />Undo</button>
          <button type="button" className={styles.textBtn} disabled={!history.future.length} onClick={redo}><CornerUpRight size={iconSize.sm} aria-hidden="true" />Redo</button>
        </span>
        <span className={styles.msgWrap}>
          <AnimatePresence mode="wait" initial={false}>
            {status
              ? <motion.span key={status} className={styles.message} {...swap}>{status}</motion.span>
              : null}
          </AnimatePresence>
        </span>
      </div>
      <span className={styles.sr} role="status" aria-live="polite">{status || `${order.length} rows`}</span>
      <span id={`${gid}-help`} className={styles.sr}>Press Enter to edit a cell. Alt with the arrow keys resizes a column.</span>
    </div>
  )
}
