'use client'
import * as Menu from '@radix-ui/react-dropdown-menu'
import { ArrowLeftRight, Briefcase, CalendarDays, Check, ChevronDown, ChevronRight, ChevronsDownUp, ChevronsUpDown, CircleDollarSign, Download, Globe, GripVertical, Hash, MapPin, Package, Percent, Store, Table2, Users } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { transitions } from '../../design-system/motion/presets'
import { iconSize, zIndex } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useTimeout } from '../../hooks/use-timers'
import {
  aggLabels, computePivot, defaultAgg, formatValue, moveChip, pivotFields, pivotOrders, starterLayout, toCsv,
  type Agg, type PivotChip, type PivotExclusions, type PivotField, type PivotLayout, type PivotRecord, type PivotWell,
} from './pivot-builder-data'
import { Button } from '../../components/actions/button/button'
import { EmptyState } from '../../components/feedback/empty-state/empty-state'
import { Skeleton } from '../../components/feedback/skeleton/skeleton'
import s from './pivot-builder.module.css'
import { BlockState, type BlockStatus } from '../dashboards/stat-row-state'

export type { Agg, PivotChip, PivotExclusions, PivotField, PivotLayout, PivotRecord, PivotWell } from './pivot-builder-data'

export type PivotBuilderProps = {
  /** Flat records to aggregate, one object per row keyed by field id. Defaults to 1,184 sample orders. */
  records?: PivotRecord[]
  /** Fields in the rail: dimensions and measures. */
  fields?: PivotField[]
  /** Lanes the pivot opens with. Pass empty lists to open on the empty state. */
  defaultLayout?: PivotLayout
  /** Values hidden by the filters lane, keyed by field id. */
  defaultExclusions?: PivotExclusions
  /** Heading of the block. */
  title?: string
  /** Line under the heading. Pass an empty string to hide it. */
  description?: string
  /** Name of the file Download CSV saves. */
  fileName?: string
  /** Called after every committed change to the lanes, an aggregation or the bar overlay. */
  onLayoutChange?: (layout: PivotLayout) => void
  /** Show a skeleton while records load. */
  loading?: boolean
  /** Class on the root element. */
  className?: string
  /** Which data state to show over the block's data. */
  status?: BlockStatus
  /** Called by the retry button of the failed state. */
  onRetry?: () => void
}

const icons: Record<string, ReactNode> = {
  region: <Globe size={iconSize.md} />, country: <MapPin size={iconSize.md} />, channel: <Store size={iconSize.md} />, product: <Package size={iconSize.md} />, segment: <Briefcase size={iconSize.md} />,
  quarter: <CalendarDays size={iconSize.md} />, revenue: <CircleDollarSign size={iconSize.md} />, seats: <Users size={iconSize.md} />, discount: <Percent size={iconSize.md} />, customers: <Users size={iconSize.md} />,
}
const laneNames: Record<PivotWell, string> = { filters: 'Filters', columns: 'Columns', rows: 'Rows', values: 'Values' }
const wellOrder: PivotWell[] = ['filters', 'columns', 'rows', 'values']

type Drag = { chip: PivotChip; kind: 'dimension' | 'measure'; from: PivotWell | null; over: { well: PivotWell; index: number } | null; outside: boolean }

/** Index of the dashed slot among the chips that are not being dragged. */
function hitTest(x: number, y: number, kind: Drag['kind'], dragId: string): Drag['over'] {
  const wellEl = document.elementsFromPoint(x, y).find((el): el is HTMLElement => el instanceof HTMLElement && !!el.dataset.well)
  if (!wellEl) return null
  const well = wellEl.dataset.well as PivotWell
  if ((well === 'values') !== (kind === 'measure')) return null
  const box = wellEl.getBoundingClientRect()
  const px = x - box.left, py = y - box.top
  const slot = wellEl.querySelector<HTMLElement>('[data-slot]')
  const chips = [...wellEl.querySelectorAll<HTMLElement>('[data-chip]')].filter((el) => el.dataset.chip !== dragId)
  let index = 0
  for (const el of chips) {
    // Offsets ignore transforms, and a chip behind the dashed slot is read as if the slot were not there.
    let left = el.offsetLeft
    if (slot && el.offsetTop === slot.offsetTop && el.offsetLeft > slot.offsetLeft) left -= slot.offsetWidth
    const top = el.offsetTop, bottom = top + el.offsetHeight
    if (bottom < py || (py >= top && left + el.offsetWidth / 2 < px)) index += 1
  }
  return { well, index }
}

function Draggable({ id, disabled, className, onStart, onMove, onEnd, children }: { id: string; disabled?: boolean; className?: string; onStart: () => void; onMove: (x: number, y: number) => void; onEnd: (x: number, y: number) => void; children: ReactNode }) {
  const reduced = useReducedMotion()
  return (
    <motion.div
      data-chip={id}
      className={className}
      layout="position"
      // reuse-ok: drag-and-drop chip flying between wells, not a selection marker.
      layoutId={reduced ? undefined : id}
      transition={transitions.layout}
      drag={!disabled}
      dragSnapToOrigin
      dragMomentum={false}
      dragElastic={0}
      whileDrag={reduced ? undefined : { scale: 1.03, zIndex: Number(zIndex.raised) + 4 }}
      onDragStart={onStart}
      onDrag={(_, info) => onMove(info.point.x - window.scrollX, info.point.y - window.scrollY)}
      onDragEnd={(_, info) => onEnd(info.point.x - window.scrollX, info.point.y - window.scrollY)}
    >
      {children}
    </motion.div>
  )
}

/** A drag and drop pivot builder. Drag fields into Rows, Columns, Values and Filters, or use their menus. The table previews a drag or a highlighted menu choice before you commit, and exports to CSV. Sample data is generated locally. */
export function PivotBuilder({ status = 'ready', onRetry, records = pivotOrders, fields = pivotFields, defaultLayout = starterLayout, defaultExclusions = {}, title = 'Sales pivot', description = 'Sample orders, 2025', fileName = 'sales-pivot.csv', onLayoutChange, loading = false, className }: PivotBuilderProps) {
  const reduced = useReducedMotion()
  const titleId = useId()
  const [layout, setLayout] = useState<PivotLayout>(defaultLayout)
  const [exclusions, setExclusions] = useState<PivotExclusions>(defaultExclusions)
  const [collapsed, setCollapsed] = useState<string[]>([])
  const [drag, setDrag] = useState<Drag | null>(null)
  const [note, setNote] = useState('')
  const [swaps, setSwaps] = useState(0)
  const [menu, setMenuState] = useState<string | null>(null)
  /** A layout shown, but not committed, while a menu choice is highlighted. */
  const [peek, setPeek] = useState<PivotLayout | null>(null)
  const [exported, setExported] = useState(false)
  const setMenu = (id: string | null) => { setMenuState(id); setPeek(null) }
  const seq = useRef(0)
  const lastDrag = useRef(0)
  const later = useTimeout()
  const byId = useMemo(() => new Map(fields.map((f) => [f.id, f])), [fields])
  const dimensions = fields.filter((f) => f.kind === 'dimension')
  const measures = fields.filter((f) => f.kind === 'measure')

  const announce = (text: string) => setNote(text)
  const commit = (next: PivotLayout, text: string) => { setLayout(next); setPeek(null); onLayoutChange?.(next); announce(text) }
  const newChip = (field: PivotField, well: PivotWell): PivotChip => {
    seq.current += 1
    return { id: `${well[0]}-${field.id}-${seq.current}`, field: field.id, ...(field.kind === 'measure' ? { agg: defaultAgg(field), heat: false } : {}) }
  }
  const label = (id: string) => byId.get(id)?.label ?? id
  const place = (field: PivotField, well: PivotWell, index = layout[well].length) => commit(moveChip(layout, newChip(field, well), well, index), `${field.label} added to ${laneNames[well].toLowerCase()}`)
  const remove = (chip: PivotChip) => commit(moveChip(layout, chip, null, 0), `${label(chip.field)} removed`)
  const patch = (well: PivotWell, chip: PivotChip, change: Partial<PivotChip>, text: string) => commit({ ...layout, [well]: layout[well].map((c) => (c.id === chip.id ? { ...c, ...change } : c)) }, text)
  const shift = (well: PivotWell, chip: PivotChip, d: number) => {
    const i = layout[well].findIndex((c) => c.id === chip.id)
    const to = Math.max(0, Math.min(layout[well].length - 1, i + d))
    if (to !== i) commit(moveChip(layout, chip, well, to), `${label(chip.field)} moved ${d < 0 ? 'earlier' : 'later'} in ${laneNames[well].toLowerCase()}`)
  }
  const swap = () => { commit({ ...layout, rows: layout.columns, columns: layout.rows }, 'Rows and columns swapped'); setSwaps(swaps + 1) }
  const clear = () => { commit({ filters: [], columns: [], rows: [], values: [] }, 'Pivot cleared'); setExclusions({}) }

  // Drag handling: the table previews the drop, a dashed slot opens in the target lane.
  // The pointer comes up on the dragged chip before the drag ends, so clicks stay blocked from the first movement.
  const start = (chip: PivotChip, kind: Drag['kind'], from: PivotWell | null) => { lastDrag.current = Number.POSITIVE_INFINITY; setDrag({ chip, kind, from, over: null, outside: false }) }
  const move = (x: number, y: number) => setDrag((d) => {
    if (!d) return d
    const over = hitTest(x, y, d.kind, d.chip.id)
    if (over?.well === d.over?.well && over?.index === d.over?.index) return d
    return { ...d, over, outside: !over }
  })
  // Motion keeps the handlers it had when the gesture began, so the drop reads the chip it was given, not state.
  const end = (chip: PivotChip, kind: Drag['kind'], from: PivotWell | null, x: number, y: number) => {
    lastDrag.current = performance.now()
    setDrag(null)
    const over = hitTest(x, y, kind, chip.id)
    const name = label(chip.field)
    if (over) commit(moveChip(layout, from ? chip : newChip(byId.get(chip.field)!, over.well), over.well, over.index), `${name} moved to ${laneNames[over.well].toLowerCase()}`)
    else if (from) commit(moveChip(layout, chip, null, 0), `${name} removed`)
  }

  const preview = useMemo(() => {
    if (!drag) return peek ?? layout
    if (drag.over) return moveChip(layout, drag.chip, drag.over.well, drag.over.index)
    return drag.from ? moveChip(layout, drag.chip, null, 0) : layout
  }, [drag, layout, peek])

  const result = useMemo(() => computePivot(records, fields, preview, exclusions), [records, fields, preview, exclusions])
  const valueFields = preview.values.map((c) => ({ chip: c, field: byId.get(c.field) })).filter((v): v is { chip: PivotChip; field: PivotField } => !!v.field)
  const rowFields = preview.rows.map((c) => label(c.field))
  const groupKeys = result.rows.filter((r) => r.group).map((r) => r.key)
  const allCollapsed = groupKeys.length > 0 && groupKeys.every((k) => collapsed.includes(k))
  const visible = result.rows.filter((r) => !collapsed.some((k) => r.key.startsWith(`${k}/`)))
  const heatChip = valueFields.find((v) => v.chip.heat)
  const structure = `${preview.rows.map((c) => c.field)}|${preview.columns.map((c) => c.field)}|${preview.values.map((c) => c.id)}`
  const showTwoHeaderRows = valueFields.length > 1
  const empty = valueFields.length === 0

  const toggleGroup = (key: string) => { setCollapsed(collapsed.includes(key) ? collapsed.filter((k) => k !== key) : [...collapsed, key]); }

  const exportCsv = () => {
    const text = toCsv(result, preview, fields, rowFields.join(' / ') || 'Orders')
    try {
      const url = URL.createObjectURL(new Blob([text], { type: 'text/csv' }))
      const a = document.createElement('a')
      a.href = url
      a.download = fileName
      a.click()
      later(() => URL.revokeObjectURL(url), 1000)
    } catch { /* no download support: the announcement below still reports the export */ }
    announce(`Downloaded ${fileName}`)
    setExported(true)
    later(() => setExported(false), 1800)
  }

  const chipKeys = (well: PivotWell, chip: PivotChip) => (e: KeyboardEvent) => {
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); remove(chip) }
    else if (e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); shift(well, chip, e.key === 'ArrowLeft' ? -1 : 1) }
  }

  const chipText = (well: PivotWell, chip: PivotChip) => {
    const field = byId.get(chip.field)
    if (well === 'filters') {
      const hidden = (exclusions[chip.field] ?? []).length
      const total = field?.values?.length ?? new Set(records.map((r) => r[chip.field])).size
      return <>{label(chip.field)} <span className={s.chipMeta}>{hidden ? `${total - hidden} of ${total}` : 'All'}</span></>
    }
    if (well === 'values') return <>{label(chip.field)} <span className={s.chipMeta}>{aggLabels[chip.agg ?? 'sum'].replace('% of total', '% total')}</span>{chip.heat && <span className={s.heatDot} role="img" aria-label="Bars on" />}</>
    return label(chip.field)
  }

  const slotAt = (well: PivotWell) => {
    if (!drag?.over || drag.over.well !== well) return -1
    let seen = 0
    const list = layout[well]
    for (let i = 0; i < list.length; i++) {
      if (seen === drag.over.index) return i
      if (list[i].id !== drag.chip.id) seen += 1
    }
    return list.length
  }

  const chipMenu = (well: PivotWell, chip: PivotChip) => {
    const field = byId.get(chip.field)
    const i = layout[well].findIndex((c) => c.id === chip.id)
    return (
      <>
        {well === 'values' && field && (
          <>
            <Menu.Label className={s.menuLabel}>Aggregation</Menu.Label>
            <Menu.RadioGroup value={chip.agg ?? defaultAgg(field)} onValueChange={(v) => patch(well, chip, { agg: v as Agg }, `${field.label} now ${aggLabels[v as Agg].toLowerCase()}`)}>
              {(field.aggs ?? ['sum', 'average', 'count']).map((a) => (
                <Menu.RadioItem key={a} value={a} className={s.menuItem} onFocus={() => setPeek({ ...layout, values: layout.values.map((c) => (c.id === chip.id ? { ...c, agg: a } : c)) })}><Menu.ItemIndicator className={s.menuCheck}><Check size={iconSize.sm} /></Menu.ItemIndicator>{aggLabels[a]}</Menu.RadioItem>
              ))}
            </Menu.RadioGroup>
            <Menu.Separator className={s.menuRule} />
            <Menu.CheckboxItem className={s.menuItem} checked={!!chip.heat} onCheckedChange={(v) => patch(well, chip, { heat: v === true }, `Bars ${v ? 'on' : 'off'} for ${field.label}`)}><Menu.ItemIndicator className={s.menuCheck}><Check size={iconSize.sm} /></Menu.ItemIndicator>Share bars</Menu.CheckboxItem>
          </>
        )}
        {well === 'filters' && field && (
          <>
            <Menu.Label className={s.menuLabel}>Shown values</Menu.Label>
            {(field.values ?? [...new Set(records.map((r) => String(r[field.id])))]).map((v) => (
              <Menu.CheckboxItem key={v} className={s.menuItem} checked={!(exclusions[field.id] ?? []).includes(v)} onSelect={(e) => e.preventDefault()} onCheckedChange={(on) => { const cur = exclusions[field.id] ?? []; setExclusions({ ...exclusions, [field.id]: on ? cur.filter((x) => x !== v) : [...cur, v] }); announce(`${v} ${on ? 'shown' : 'hidden'}`) }}>
                <Menu.ItemIndicator className={s.menuCheck}><Check size={iconSize.sm} /></Menu.ItemIndicator>{v}
              </Menu.CheckboxItem>
            ))}
          </>
        )}
        {well !== 'values' && (['rows', 'columns', 'filters'] as PivotWell[]).filter((w) => w !== well).map((w) => (
          <Menu.Item key={w} className={s.menuItem} onFocus={() => setPeek(moveChip(layout, chip, w, layout[w].length))} onSelect={() => commit(moveChip(layout, chip, w, layout[w].length), `${label(chip.field)} moved to ${laneNames[w].toLowerCase()}`)}>Move to {laneNames[w].toLowerCase()}</Menu.Item>
        ))}
        {i > 0 && <Menu.Item className={s.menuItem} onSelect={() => shift(well, chip, -1)}>Move earlier</Menu.Item>}
        {i < layout[well].length - 1 && <Menu.Item className={s.menuItem} onSelect={() => shift(well, chip, 1)}>Move later</Menu.Item>}
        <Menu.Separator className={s.menuRule} />
        <Menu.Item className={s.menuItem} onFocus={() => setPeek(moveChip(layout, chip, null, 0))} onSelect={() => remove(chip)}>Remove</Menu.Item>
      </>
    )
  }

  const renderChip = (well: PivotWell, chip: PivotChip) => (
    <Draggable key={chip.id} id={chip.id} className={s.chip} onStart={() => start(chip, byId.get(chip.field)?.kind ?? 'dimension', well)} onMove={move} onEnd={(x, y) => end(chip, byId.get(chip.field)?.kind ?? 'dimension', well, x, y)}>
      <span className={s.grip} aria-hidden="true"><GripVertical size={iconSize.sm} /></span>
      <Menu.Root open={menu === chip.id} onOpenChange={(o) => setMenu(o ? chip.id : null)}>
        <Menu.Trigger asChild>
          <Button type="button" variant="ghost" size="xs" className={s.chipButton} onPointerDown={(e) => e.preventDefault()} onClick={() => { if (performance.now() - lastDrag.current > 150) setMenu(chip.id) }} onKeyDown={chipKeys(well, chip)}>
            <span className={s.chipText}>{chipText(well, chip)}</span>
            <span className={s.srOnly}> in {laneNames[well].toLowerCase()}. Press Enter for options, Delete to remove.</span>
            <ChevronDown size={iconSize.sm} aria-hidden="true" />
          </Button>
        </Menu.Trigger>
        <Menu.Portal><Menu.Content className={s.menu} data-house="" align="start" sideOffset={4}>{chipMenu(well, chip)}</Menu.Content></Menu.Portal>
      </Menu.Root>
    </Draggable>
  )

  const fieldChip = (field: PivotField) => {
    const placed = (['filters', 'columns', 'rows', 'values'] as PivotWell[]).filter((w) => layout[w].some((c) => c.field === field.id))
    const id = `field-${field.id}`
    const target: PivotWell[] = field.kind === 'dimension' ? ['rows', 'columns', 'filters'] : []
    const fieldDrag = (): PivotChip => ({ id, field: field.id, ...(field.kind === 'measure' ? { agg: defaultAgg(field), heat: false } : {}) })
    return (
      <Draggable key={field.id} id={id} className={s.field} onStart={() => start(fieldDrag(), field.kind, null)} onMove={move} onEnd={(x, y) => end(fieldDrag(), field.kind, null, x, y)}>
        <Menu.Root open={menu === id} onOpenChange={(o) => setMenu(o ? id : null)}>
          <Menu.Trigger asChild>
            {/* reuse-ok: draggable full-width field row, one hit area. */}
            <button type="button" className={s.fieldButton} data-placed={placed.length > 0 || undefined} aria-label={`${field.label}. Press Enter to add to the pivot.`} onPointerDown={(e) => e.preventDefault()} onClick={() => { if (performance.now() - lastDrag.current > 150) setMenu(id) }}>
              <span className={s.fieldIcon} aria-hidden="true">{icons[field.id] ?? <Hash size={iconSize.md} />}</span>
              {field.label}
            </button>
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Content className={s.menu} data-house="" align="start" sideOffset={4}>
              {field.kind === 'dimension' ? target.map((w) => {
                const here = layout[w].find((c) => c.field === field.id)
                return <Menu.Item key={w} className={s.menuItem} onFocus={() => setPeek(here ? moveChip(layout, here, null, 0) : moveChip(layout, { id: `peek-${field.id}`, field: field.id }, w, layout[w].length))} onSelect={() => (here ? remove(here) : place(field, w))}>{here ? `Remove from ${laneNames[w].toLowerCase()}` : `Add to ${laneNames[w].toLowerCase()}`}</Menu.Item>
              }) : (
                <>
                  <Menu.Label className={s.menuLabel}>Add to values</Menu.Label>
                  {(field.aggs ?? ['sum']).map((a) => (
                    <Menu.Item key={a} className={s.menuItem} onFocus={() => setPeek(moveChip(layout, { id: `peek-${field.id}`, field: field.id, agg: a, heat: layout.values.length === 0 }, 'values', layout.values.length))} onSelect={() => { seq.current += 1; commit(moveChip(layout, { id: `v-${field.id}-${seq.current}`, field: field.id, agg: a, heat: layout.values.length === 0 }, 'values', layout.values.length), `${field.label} ${aggLabels[a].toLowerCase()} added to values`) }}>{aggLabels[a]}</Menu.Item>
                  ))}
                </>
              )}
            </Menu.Content>
          </Menu.Portal>
        </Menu.Root>
      </Draggable>
    )
  }

  const lane = (well: PivotWell) => {
    const items = layout[well]
    const at = slotAt(well)
    const nodes: ReactNode[] = items.map((c) => renderChip(well, c))
    if (at >= 0) nodes.splice(at, 0, <motion.div key="slot" data-slot="" className={s.slot} layout={reduced ? false : 'position'} transition={transitions.layout} aria-hidden="true" />)
    return (
      <div className={s.well} data-well={well} data-over={drag?.over?.well === well || undefined} role="group" aria-label={laneNames[well]}>
        <span className={s.wellName}>{laneNames[well]}</span>
        <div className={s.chips}>{nodes}{items.length === 0 && at < 0 && <span className={s.hint}>Drop a field here</span>}</div>
      </div>
    )
  }

  const colSpan = Math.max(1, valueFields.length)
  const cellView = (v: number, mi: number, ratio?: number) => {
    const vf = valueFields[mi]
    if (Number.isNaN(v)) return <span className={s.none} role="img" aria-label="No data">·</span>
    const text = formatValue(v, vf.field, vf.chip.agg ?? defaultAgg(vf.field))
    return <span key={text} className={s.value} data-heat={ratio !== undefined || undefined} style={ratio !== undefined ? ({ '--heat': ratio } as CSSProperties) : undefined}><span className={s.valueText}>{text}</span></span>
  }
  const ratioOf = (v: number, mi: number) => {
    if (!valueFields[mi].chip.heat || Number.isNaN(v)) return undefined
    const { min, max } = result.ranges[mi]
    return max > min ? (v - min) / (max - min) : 0.5
  }

  return (
    <motion.section layout={reduced ? false : 'position'} transition={transitions.layout} className={`${s.root} ${className ?? ''}`} data-house="" aria-labelledby={titleId}>
      <header className={s.top}>
        <div className={s.titles}>
          <h2 id={titleId} className={s.title}>{title}</h2>
          {description && <p className={s.description}>{description}</p>}
        </div>
        <div className={s.actions}>
          <Button type="button" variant="ghost" size="sm" onClick={swap}>
            <motion.span className={s.swapIcon} animate={{ rotate: swaps * 180 }} transition={reduced ? transitions.instant : transitions.spring}><ArrowLeftRight size={iconSize.sm} aria-hidden="true" /></motion.span>Swap
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={clear}>Clear</Button>
          <Button type="button" size="sm" onClick={exportCsv} disabled={empty || loading || status !== 'ready' || records.length === 0} status={exported ? 'success' : 'idle'} successLabel="Exported"><Download size={iconSize.sm} aria-hidden="true" />Export CSV</Button>
        </div>
      </header>

      <BlockState status={loading ? 'loading' : status} onRetry={onRetry} blank={records.length === 0} subject="orders" emptyTitle="No orders to pivot" emptyDescription="Fields can be arranged once records arrive.">
      <div className={s.body}>
      <aside className={s.rail} aria-label="Field list">
        <div className={s.fieldGroup}><span className={s.groupName}>Fields</span><div className={s.fieldList}>{dimensions.map(fieldChip)}</div></div>
        <div className={s.fieldGroup}><span className={s.groupName}>Measures</span><div className={s.fieldList}>{measures.map(fieldChip)}</div></div>
      </aside>

      <div className={s.work}>
      <div className={s.wells}>{wellOrder.map((w) => <div key={w} className={s.wellCell} data-lane={w}>{lane(w)}</div>)}</div>

      <div className={s.card}>
        {loading ? (
          <div className={s.loading}><Skeleton lines={8} label="Loading records" /></div>
        ) : empty ? (
          <EmptyState
            icon={<Table2 size={iconSize.lg} aria-hidden="true" />}
            title="Add a value to see the table"
            description="Put a measure in Values, then a field in Rows or Columns."
            action={<Button type="button" variant="secondary" size="sm" onClick={() => { commit(starterLayout, 'Starting layout restored'); setExclusions({}) }}>Restore starting layout</Button>}
          />
        ) : (
          <motion.div key={structure} className={s.scroll} tabIndex={0} role="region" aria-label="Pivot table" initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={transitions.enter}>
            {/* reuse-ok: pivot with two header levels, collapsible groups and heat cells; no library table models columns this way. */}
            <table className={s.table}>
              <thead>
                <tr>
                  <th className={s.corner} rowSpan={showTwoHeaderRows ? 2 : 1} scope="col">
                    <span className={s.cornerInner}>
                      <Button type="button" variant="ghost" size="xs" iconOnly className={s.iconButton} disabled={groupKeys.length === 0} aria-label={allCollapsed ? 'Expand all groups' : 'Collapse all groups'} onClick={() => { setCollapsed(allCollapsed ? [] : groupKeys); announce(allCollapsed ? 'All groups expanded' : 'All groups collapsed') }}>
                        {allCollapsed ? <ChevronsUpDown size={iconSize.md} aria-hidden="true" /> : <ChevronsDownUp size={iconSize.md} aria-hidden="true" />}
                      </Button>
                      <span>{rowFields.join(' / ') || 'Orders'}</span>
                    </span>
                  </th>
                  {result.columns.map((c) => <th key={c.key} className={s.colHead} colSpan={colSpan} scope="colgroup">{c.label}</th>)}
                  <th className={`${s.colHead} ${s.totalHead}`} colSpan={colSpan} scope="colgroup">Total</th>
                </tr>
                {showTwoHeaderRows && (
                  <tr>
                    {[...result.columns.map((c) => c.key), 'total'].flatMap((k) => valueFields.map((v) => <th key={`${k}-${v.chip.id}`} className={`${k === 'total' ? s.totalHead : ''}`} scope="col">{v.field.label} <span className={s.subAgg}>{aggLabels[v.chip.agg ?? defaultAgg(v.field)]}</span></th>))}
                  </tr>
                )}
              </thead>
              <tbody>
                <AnimatePresence initial={false}>
                  {visible.map((row) => (
                    <motion.tr key={row.key} className={row.group ? s.groupRow : undefined} layout={reduced ? false : 'position'} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={reduced ? { opacity: 0 } : { opacity: 0 }} transition={transitions.enter}>
                      <th scope="row" className={s.rowHead} style={{ paddingInlineStart: `calc(var(--space-4) + ${row.depth} * var(--space-5))` }}>
                        {row.group ? (
                          // reuse-ok: chromeless in-cell group toggle that carries the row indent.
                          <button type="button" className={s.groupButton} aria-expanded={!collapsed.includes(row.key)} onClick={() => toggleGroup(row.key)}>
                            <motion.span className={s.chevron} animate={{ rotate: collapsed.includes(row.key) ? 0 : 90 }} transition={reduced ? transitions.instant : transitions.spring}><ChevronRight size={iconSize.sm} aria-hidden="true" /></motion.span>
                            {row.label}
                          </button>
                        ) : row.label}
                      </th>
                      {row.cells.flatMap((cell, ci) => cell.map((v, mi) => <td key={`${result.columns[ci]?.key}-${mi}`} className={s.cell}>{cellView(v, mi, row.group ? undefined : ratioOf(v, mi))}</td>))}
                      {row.total.map((v, mi) => <td key={`t-${mi}`} className={`${s.cell} ${s.totalCell}`}>{cellView(v, mi)}</td>)}
                    </motion.tr>
                  ))}
                </AnimatePresence>
                <tr className={s.grandRow}>
                  <th scope="row" className={s.rowHead}>Grand total</th>
                  {result.grand.cells.flatMap((cell, ci) => cell.map((v, mi) => <td key={`${result.columns[ci]?.key}-${mi}`} className={s.cell}>{cellView(v, mi)}</td>))}
                  {result.grand.total.map((v, mi) => <td key={`g-${mi}`} className={`${s.cell} ${s.totalCell}`}>{cellView(v, mi)}</td>)}
                </tr>
              </tbody>
            </table>
          </motion.div>
        )}
        {!loading && (
          <div className={s.footer}>
            <span>{result.count.toLocaleString('en-US')} orders</span>
            {heatChip && (
              <span className={s.key}>
                {heatChip.field.label}<span>Low</span>
                <span className={s.swatches} aria-hidden="true">{[0, 0.25, 0.5, 0.75, 1].map((r) => <i key={r} style={{ '--heat': r } as CSSProperties} />)}</span>
                <span>High</span>
              </span>
            )}
          </div>
        )}
      </div>
      </div>
      </div>
      </BlockState>
      <p className={s.srOnly} role="status" aria-live="polite">{note}</p>
    </motion.section>
  )
}

/** Kept for compatibility with earlier callers: a two dimension sum or count over six fixed facts (region, channel, quarter, seats). */
const facts = [['Americas', 'Sales', 'Q1', 40], ['Americas', 'Partner', 'Q1', 22], ['Europe', 'Sales', 'Q1', 31], ['Europe', 'Partner', 'Q2', 45], ['Americas', 'Sales', 'Q2', 52], ['Europe', 'Sales', 'Q2', 28]] as const
export function pivot(rows: number, cols: number, agg: 'sum' | 'count') {
  const rk = [...new Set(facts.map((f) => String(f[rows])))], ck = [...new Set(facts.map((f) => String(f[cols])))]
  const cell = (r: string, c: string) => facts.filter((f) => f[rows] === r && f[cols] === c).reduce((a, f) => a + (agg === 'sum' ? f[3] : 1), 0)
  return { rk, ck, values: rk.map((r) => ck.map((c) => cell(r, c))) }
}
