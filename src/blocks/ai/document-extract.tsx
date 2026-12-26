'use client'
import { AnimatePresence, motion } from 'motion/react'
import { AlertTriangle, Check, FileText, Maximize2, Pencil, ScanLine, Square, ZoomIn, ZoomOut } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { duration, easing } from '../../design-system/tokens/tokens'
import { transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useInterval } from '../../hooks/use-timers'
import { InlineCounter } from '../../components/kit/kit'
import { ModelMark } from './model-picker'
import s from './document-extract.module.css'

export type FieldType = 'string' | 'date' | 'money' | 'currency' | 'iban'
export interface ExtractField {
  key: string
  label: string
  type: FieldType
  group: number
}
export interface ExtractSchema {
  name: string
  title: string
  groups: string[]
  fields: ExtractField[]
  table: { key: string; label: string; group: number; columns: string[] }
}
export type ExtractOutput = Record<string, string | number | null | Array<Record<string, string | number | null>>>

export const invoiceSchema: ExtractSchema = {
  name: 'invoice',
  title: 'Invoice',
  groups: ['Invoice', 'Line items', 'Totals'],
  fields: [
    { key: 'vendor', label: 'Vendor', type: 'string', group: 0 },
    { key: 'invoiceNumber', label: 'Invoice no.', type: 'string', group: 0 },
    { key: 'issueDate', label: 'Issue date', type: 'date', group: 0 },
    { key: 'dueDate', label: 'Due date', type: 'date', group: 0 },
    { key: 'currency', label: 'Currency', type: 'currency', group: 2 },
    { key: 'subtotal', label: 'Subtotal', type: 'money', group: 2 },
    { key: 'tax', label: 'Sales tax', type: 'money', group: 2 },
    { key: 'total', label: 'Total', type: 'money', group: 2 },
    { key: 'amountDue', label: 'Amount due', type: 'money', group: 2 },
    { key: 'iban', label: 'IBAN', type: 'iban', group: 2 },
  ],
  table: { key: 'lineItems', label: 'Line items', group: 1, columns: ['Description', 'Qty', 'Unit price', 'Amount'] },
}

const typeLabel: Record<FieldType, string> = { string: 'Text', date: 'Date', money: 'Amount', currency: 'Code', iban: 'IBAN' }
const jsonType: Record<FieldType, string> = { string: 'string', date: 'string', money: 'number', currency: 'string', iban: 'string' }

/** The JSON Schema sent to the model as its structured output format. */
export function toJsonSchema(schema: ExtractSchema) {
  return {
    title: schema.title,
    type: 'object',
    properties: {
      ...Object.fromEntries(schema.fields.map((f) => [f.key, { type: jsonType[f.type], ...(f.type === 'date' ? { format: 'date' } : {}) }])),
      [schema.table.key]: { type: 'array', items: { type: 'object', properties: Object.fromEntries(schema.table.columns.map((c) => [c.toLowerCase().replace(/\s+/g, '_'), { type: 'string' }])) } },
    },
    required: schema.fields.map((f) => f.key),
  }
}

interface Value {
  text: string
  source?: string
  confidence: number
  note?: string
  status: 'read' | 'checked' | 'edited' | 'accepted'
}
interface Row {
  cells: string[]
  confidence: number
}
interface ScriptEvent {
  path: string
  value?: string
  row?: string[]
  source: string
  confidence: number
  note?: string
}
const script: ScriptEvent[] = [
  { path: 'vendor', value: 'Larkspur Studio LLC', source: 'vendor', confidence: 0.99 },
  { path: 'invoiceNumber', value: 'INV-2026-0418', source: 'number', confidence: 0.99 },
  { path: 'issueDate', value: 'October 14, 2026', source: 'issue', confidence: 0.98 },
  { path: 'dueDate', value: 'November 13, 2026', source: 'terms', confidence: 0.72, note: 'Worked out from the Net 30 payment terms, not printed on the page.' },
  { path: 'lineItems', row: ['Brand identity system', '1', '4,200.00', '4,200.00'], source: 'items', confidence: 0.97 },
  { path: 'lineItems', row: ['Website design, 6 pages', '1', '3,600.00', '3,600.00'], source: 'items', confidence: 0.96 },
  { path: 'lineItems', row: ['Illustration set', '4', '350.00', '1,400.00'], source: 'items', confidence: 0.95 },
  { path: 'currency', value: 'USD', source: 'totals', confidence: 0.99 },
  { path: 'subtotal', value: '9,200.00', source: 'totals', confidence: 0.99 },
  { path: 'tax', value: '816.50', source: 'totals', confidence: 0.93 },
  { path: 'total', value: '10,016.50', source: 'totals', confidence: 0.99 },
  { path: 'amountDue', value: '10,016.50', source: 'totals', confidence: 0.98 },
  { path: 'iban', value: 'CH56 0483 5012 3456 7800 9', source: 'iban', confidence: 0.64, note: 'The last digits are small and may be misread.' },
]

const months = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']
/** Parses a display value into its typed form, or null (with a message) when it does not fit. */
export function parseValue(type: FieldType, text: string): { value: string | number | null; error?: string } {
  const t = text.trim()
  if (!t) return { value: null }
  if (type === 'date') {
    if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return { value: t }
    const m = /^([A-Za-z]+)\s+(\d{1,2}),\s*(\d{4})$/.exec(t)
    const mi = m ? months.indexOf(m[1].toLowerCase()) : -1
    if (m && mi >= 0) return { value: `${m[3]}-${String(mi + 1).padStart(2, '0')}-${m[2].padStart(2, '0')}` }
    return { value: null, error: 'Use a date like October 14, 2026 or 2026-10-14.' }
  }
  if (type === 'money') {
    const n = Number(t.replace(/[$,\s]/g, ''))
    return Number.isFinite(n) ? { value: n } : { value: null, error: 'Enter a number such as 1,400.00.' }
  }
  if (type === 'iban') {
    const c = t.replace(/\s+/g, '').toUpperCase()
    return /^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(c) ? { value: c } : { value: null, error: 'An IBAN starts with two letters and two digits.' }
  }
  return { value: t }
}

const num = (t: string) => Number(t.replace(/[,$\s]/g, '')) || 0
const MODEL = { name: 'Claude Haiku 5.5', inputPrice: 0.1, outputPrice: 0.5 }

/** Cross fades a status label. */
function Swap({ id, children }: { id: string; children: ReactNode }) {
  const reduce = useReducedMotion()
  return (
    <AnimatePresence mode="popLayout" initial={false}>
      <motion.span key={id} className={s.swap} initial={reduce ? false : { opacity: 0, y: 2 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: reduce ? 0 : duration.instant, ease: easing.exit } }} transition={reduce ? { duration: duration.instant * 0 } : { duration: duration.fast, ease: easing.enter }}>
        {children}
      </motion.span>
    </AnimatePresence>
  )
}

export interface DocumentExtractProps {
  /** The fields to fill. */
  schema?: ExtractSchema
  /** Values with a confidence below this are flagged for a check. */
  reviewThreshold?: number
  /** Called by Accept all with the typed data. */
  onAccept?: (data: ExtractOutput) => void
  /** Class on the root element. */
  className?: string
}

/** Typed fields fill as an invoice is read. Hover or focus a value to light its source on the page. Simulated extraction. */
export function DocumentExtract({ schema = invoiceSchema, reviewThreshold = 0.8, onAccept, className }: DocumentExtractProps) {
  const reduce = useReducedMotion()
  const root = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLDivElement>(null)
  const [phase, setPhase] = useState<'idle' | 'running' | 'done' | 'stopped'>('idle')
  const [step, setStep] = useState(0)
  const [ticks, setTicks] = useState(0)
  const [values, setValues] = useState<Record<string, Value>>({})
  const [rows, setRows] = useState<Row[]>([])
  const [tab, setTab] = useState<'fields' | 'json' | 'schema'>('fields')
  const [active, setActive] = useState<string | null>(null)
  const [zoom, setZoom] = useState(1)
  const [fit, setFit] = useState(0.5)
  const [wide, setWide] = useState(false)
  const [accepted, setAccepted] = useState(false)
  const [live, setLive] = useState('')
  const [link, setLink] = useState<{ d: string; tone: string; x1: number; y1: number; x2: number; y2: number } | null>(null)

  const total = schema.fields.length + 1
  const filled = Object.keys(values).length + (rows.length ? 1 : 0)
  const flagged = Object.entries(values).filter(([, v]) => v.confidence < reviewThreshold && v.status === 'read').length
  const tokensOut = filled * 24
  const cost = ((phase === 'idle' ? 0 : 1240) * MODEL.inputPrice + tokensOut * MODEL.outputPrice) / 1e6
  const running = phase === 'running'

  const sourceOf = useCallback((key: string) => (key === schema.table.key ? 'items' : script.find((e) => e.path === key)?.source), [schema.table.key])
  const keyOfSource = (src: string) => (src === 'items' ? schema.table.key : script.find((e) => e.source === src)?.path ?? null)

  useInterval(() => {
    setTicks((t) => t + 1)
    const ev = script[step]
    if (!ev) { setPhase('done'); setLive(`Done. ${flagged} fields need a check.`); return }
    if (ev.row) setRows((r) => [...r, { cells: ev.row ?? [], confidence: ev.confidence }])
    else setValues((v) => ({ ...v, [ev.path]: { text: ev.value ?? '', source: ev.source, confidence: ev.confidence, note: ev.note, status: 'read' } }))
    setStep(step + 1)
  }, running ? 420 : null)

  const start = () => {
    setValues({})
    setRows([])
    setStep(0)
    setTicks(0)
    setAccepted(false)
    setPhase('running')
    setLive('Extracting. This run is simulated.')
  }
  const stop = () => { setPhase('stopped'); setLive('Stopped') }

  // Scale: fit the A4 sheet to the canvas width, then apply the zoom.
  useLayoutEffect(() => {
    const el = canvas.current
    const box = root.current
    if (!el || !box) return
    const measure = () => {
      setFit(Math.max(0.3, (el.clientWidth - 32) / 595))
      setWide(box.clientWidth >= 760)
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    ro.observe(box)
    return () => ro.disconnect()
  }, [])
  const scale = fit * zoom

  const scrollToSource = (src?: string) => {
    const el = canvas.current
    const target = src ? el?.querySelector<HTMLElement>(`[data-span="${src}"]`) : null
    if (!el || !target) return
    const top = target.getBoundingClientRect().top - el.getBoundingClientRect().top + el.scrollTop - 48
    el.scrollTo({ top: Math.max(0, top), behavior: reduce ? 'auto' : 'smooth' })
  }
  const select = (key: string | null) => {
    setActive(key)
    if (key) scrollToSource(sourceOf(key))
  }

  // One curved connector between the field and its source, measured while it shows.
  useEffect(() => {
    if (!active || !wide) { setLink(null); return }
    let raf = 0
    const group = active === schema.table.key ? schema.table.group : schema.fields.find((f) => f.key === active)?.group ?? 0
    const draw = () => {
      const box = root.current
      const spanEl = canvas.current?.querySelector<HTMLElement>(`[data-span="${sourceOf(active)}"]`)
      const fieldEl = box?.querySelector<HTMLElement>(`[data-field="${active}"]`)
      if (box && spanEl && fieldEl) {
        const b = box.getBoundingClientRect()
        const a = spanEl.getBoundingClientRect()
        const f = fieldEl.getBoundingClientRect()
        const x1 = a.right - b.left
        const y1 = a.top + a.height / 2 - b.top
        const x2 = f.left - b.left
        const y2 = f.top + f.height / 2 - b.top
        const mid = (x1 + x2) / 2
        const d = `M${x1.toFixed(1)} ${y1.toFixed(1)} C${mid.toFixed(1)} ${y1.toFixed(1)} ${mid.toFixed(1)} ${y2.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`
        setLink((cur) => (cur?.d === d ? cur : { d, tone: `var(--series-${group + 1})`, x1, y1, x2, y2 }))
      }
      raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [active, wide, schema, sourceOf])

  const edit = (key: string, text: string) => setValues((v) => ({ ...v, [key]: { ...(v[key] ?? { confidence: 1 }), text, status: 'edited' } as Value }))
  const check = (key: string) => setValues((v) => ({ ...v, [key]: { ...v[key], status: 'checked' } }))
  const errors = schema.fields.filter((f) => values[f.key] && parseValue(f.type, values[f.key].text).error)
  const output = useMemo<ExtractOutput>(() => {
    const out: ExtractOutput = {}
    schema.fields.forEach((f) => { out[f.key] = values[f.key] ? parseValue(f.type, values[f.key].text).value : null })
    out[schema.table.key] = rows.map((r) => Object.fromEntries(schema.table.columns.map((c, i) => [c.toLowerCase().replace(/\s+/g, '_'), i === 0 ? r.cells[i] : num(r.cells[i])])))
    return out
  }, [values, rows, schema])
  const accept = () => {
    if (errors.length) { setLive(`Fix ${errors[0].label} first: ${parseValue(errors[0].type, values[errors[0].key].text).error}`); return }
    setValues((v) => Object.fromEntries(Object.entries(v).map(([k, x]) => [k, { ...x, status: 'accepted' as const }])))
    setAccepted(true)
    onAccept?.(output)
    setLive('All values accepted. The hand-off is simulated.')
  }
  const confidenceAvg = filled ? Math.round((([...Object.values(values).map((v) => v.confidence), ...rows.map((r) => r.confidence)].reduce((a, b) => a + b, 0)) / (Object.keys(values).length + rows.length)) * 100) : 0

  const fieldRow = (f: ExtractField, i: number) => {
    const v = values[f.key]
    const parsed = v ? parseValue(f.type, v.text) : null
    const low = !!v && v.confidence < reviewThreshold && v.status === 'read'
    return (
      <div key={f.key} className={s.row} data-field={f.key} data-active={active === f.key || undefined} data-tone={f.group + 1} style={{ ['--tone' as string]: `var(--series-${f.group + 1})` }} onPointerEnter={() => select(f.key)} onPointerLeave={() => setActive(null)}>
        <label className={s.label} htmlFor={`de-${f.key}`}>{f.label}</label>
        <div className={s.valueCell}>
          {v ? (
            <motion.input
              id={`de-${f.key}`}
              className={s.input}
              value={v.text}
              initial={reduce ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: reduce ? 0 : duration.fast, ease: easing.enter }}
              onFocus={() => select(f.key)}
              onBlur={() => setActive(null)}
              onChange={(e) => edit(f.key, e.target.value)}
              aria-invalid={!!parsed?.error || undefined}
              aria-describedby={low || parsed?.error ? `de-${f.key}-note` : undefined}
            />
          ) : (
            <span className={s.placeholder} aria-hidden data-busy={(running && step === i) || undefined} />
          )}
          <AnimatePresence initial={false}>
            {(low && v?.note) || parsed?.error ? (
              <motion.p id={`de-${f.key}-note`} className={s.note} data-error={!!parsed?.error || undefined} initial={reduce ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={transitions.collapse}>
                <AlertTriangle size={13} aria-hidden />
                <span>{parsed?.error ?? v?.note}</span>
                {low && !parsed?.error && <button type="button" className={s.looks} onClick={() => check(f.key)}>Looks right</button>}
              </motion.p>
            ) : null}
          </AnimatePresence>
        </div>
        <span className={s.type}>
          {v?.status === 'accepted' || v?.status === 'checked' ? <Check size={14} aria-label="Checked" /> : v?.status === 'edited' ? <Pencil size={13} aria-label="Edited" /> : low ? <AlertTriangle size={14} aria-label="Low confidence" className={s.warn} /> : typeLabel[f.type]}
        </span>
      </div>
    )
  }

  const jsonText = JSON.stringify(output, null, 2)
  const schemaText = JSON.stringify(toJsonSchema(schema), null, 2)
  const spanClass = (src: string) => script.filter((e) => e.source === src).some((e) => (e.row ? rows.length > 0 : !!values[e.path])) || undefined
  const groupOfSrc = (src: string) => (src === 'items' ? schema.table.group : ['vendor', 'number', 'issue', 'terms'].includes(src) ? 0 : 2)

  const spanProps = (src: string) => ({
    'data-span': src,
    'data-read': spanClass(src),
    'data-lit': (active && sourceOf(active) === src) || undefined,
    style: { ['--tone' as string]: `var(--series-${groupOfSrc(src) + 1})` },
  })

  return (
    <div ref={root} className={`${s.root} ${className ?? ''}`} data-wide={wide || undefined} onKeyDown={(e) => { if (e.key === 'Escape') { if (running) stop(); else setActive(null) } }}>
      <section className={s.viewer} aria-label="Document viewer">
        <div className={s.toolbar}>
          <span className={s.file}><FileText size={14} aria-hidden />larkspur-invoice-0418.pdf</span>
          <span className={s.pages}>1 page</span>
          <span className={s.spacer} />
          <button type="button" className={s.tool} aria-label="Zoom out" onClick={() => setZoom((z) => Math.max(0.5, +(z - 0.25).toFixed(2)))}><ZoomOut size={16} aria-hidden /></button>
          <span className={s.zoom} role="status">{Math.round(zoom * 100)}%</span>
          <button type="button" className={s.tool} aria-label="Zoom in" onClick={() => setZoom((z) => Math.min(3, +(z + 0.25).toFixed(2)))}><ZoomIn size={16} aria-hidden /></button>
          <button type="button" className={s.tool} aria-label="Fit page to width" aria-pressed={zoom === 1} onClick={() => setZoom(1)}><Maximize2 size={15} aria-hidden /></button>
        </div>
        <div
          ref={canvas}
          className={s.canvas}
          tabIndex={0}
          role="region"
          aria-label={`Page 1, zoom ${Math.round(zoom * 100)} percent`}
          onKeyDown={(e) => {
            if ((e.ctrlKey || e.metaKey) && (e.key === '=' || e.key === '+')) { e.preventDefault(); setZoom((z) => Math.min(3, z + 0.25)) }
            else if ((e.ctrlKey || e.metaKey) && e.key === '-') { e.preventDefault(); setZoom((z) => Math.max(0.5, z - 0.25)) }
            else if ((e.ctrlKey || e.metaKey) && e.key === '0') { e.preventDefault(); setZoom(1) }
          }}
          onPointerOver={(e) => {
            const src = (e.target as HTMLElement).closest<HTMLElement>('[data-span]')?.dataset.span
            if (src) setActive(keyOfSource(src))
          }}
          onPointerLeave={() => setActive(null)}
        >
          <div className={s.sizer} style={{ width: 595 * scale, height: 770 * scale }}>
            <motion.div className={s.sheet} style={{ transformOrigin: '0 0' }} animate={{ scale }} transition={reduce ? { duration: duration.instant * 0 } : transitions.spring} initial={false}>
              <div className={s.masthead}>
                <span className={s.logo}>
                  <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden><g fill="currentColor"><circle cx="12" cy="7" r="4.2" /><circle cx="7" cy="15.5" r="4.2" /><circle cx="17" cy="15.5" r="4.2" /></g></svg>
                  <span className={s.logoName}>larkspur</span><span className={s.logoSub}>studio</span>
                </span>
                <span className={s.docTitle}>Invoice</span>
              </div>
              <div className={s.parties}>
                <div><span className={s.small}>From</span><span {...spanProps('vendor')} className={s.span}>Larkspur Studio LLC</span><br />148 Lafayette Street, 4th Floor<br />New York, NY 10013<br />EIN 84-2917365</div>
                <div><span className={s.small}>Bill to</span>Fjord Analytics Inc.<br />Attn. Megan Brooks<br />425 Park Avenue South<br />New York, NY 10016</div>
              </div>
              <div className={s.meta}>
                <div><span className={s.small}>Invoice no.</span><span {...spanProps('number')} className={s.span}>INV-2026-0418</span></div>
                <div><span className={s.small}>Issue date</span><span {...spanProps('issue')} className={s.span}>October 14, 2026</span></div>
                <div><span className={s.small}>Payment terms</span><span {...spanProps('terms')} className={s.span}>Net 30</span></div>
                <div><span className={s.small}>Customer no.</span>FJ-20931</div>
              </div>
              <table className={s.sheetTable} {...spanProps('items')}>
                <thead><tr><th>Description</th><th>Qty</th><th>Unit price</th><th>Amount</th></tr></thead>
                <tbody>
                  {script.filter((e) => e.row).map((e) => <tr key={e.row?.[0]}>{e.row?.map((c, i) => <td key={i}>{i > 1 ? `$${c}` : c}</td>)}</tr>)}
                </tbody>
              </table>
              <div className={s.totals} {...spanProps('totals')}>
                <span>Subtotal</span><span>$9,200.00</span>
                <span>Sales tax 8.875%</span><span>$816.50</span>
                <b>Total USD</b><b>$10,016.50</b>
              </div>
              <p className={s.pay}>Pay by bank transfer to <span {...spanProps('iban')} className={s.span}>CH56 0483 5012 3456 7800 9</span>. Thank you for your business.</p>
              <AnimatePresence>
                {running && !reduce && <motion.span key="scan" className={s.scan} aria-hidden initial={{ y: 0, opacity: 0 }} animate={{ y: 760, opacity: [0, 1, 1, 0] }} transition={{ duration: duration.considered * 12, ease: easing.standard }} />}
              </AnimatePresence>
            </motion.div>
          </div>
        </div>
      </section>

      <section className={s.form} aria-label="Extracted data">
        <div className={s.formHead}>
          <div role="tablist" aria-label="Output" className={s.tabs}>
            {(['fields', 'json', 'schema'] as const).map((k) => (
              <button key={k} type="button" role="tab" aria-selected={tab === k} className={s.tab} onClick={() => setTab(k)}>
                {tab === k && <motion.span layoutId="de-tab" className={s.tabBg} transition={reduce ? { duration: duration.instant * 0 } : transitions.spring} />}
                <span className={s.tabText}>{k === 'json' ? 'JSON' : k[0].toUpperCase() + k.slice(1)}</span>
              </button>
            ))}
          </div>
          <button type="button" className={s.extract} onClick={running ? stop : start}>
            <Swap id={running ? 'stop' : phase === 'idle' ? 'go' : 'again'}>
              {running ? <><Square size={13} fill="currentColor" aria-hidden />Stop</> : <><ScanLine size={16} aria-hidden />{phase === 'idle' ? 'Extract' : 'Extract again'}</>}
            </Swap>
          </button>
        </div>

        <div className={s.body} tabIndex={0} role="region" aria-label={`Extracted ${tab === 'fields' ? 'fields' : tab === 'json' ? 'JSON' : 'schema'}`}>
          {tab === 'fields' && (
            <>
              <p className={s.count}><Swap id={filled ? 'n' : '0'}>{filled ? `${filled} of ${total} fields filled${flagged ? `, ${flagged} to check` : ''}` : `${total} fields to fill from this document`}</Swap></p>
              {schema.groups.map((g, gi) => (
                <div key={g} className={s.group} style={{ ['--tone' as string]: `var(--series-${gi + 1})` }}>
                  <h3 className={s.groupTitle}><FileText size={14} aria-hidden />{g}{gi === schema.table.group && <span className={s.tableTag}>Table</span>}</h3>
                  {gi === schema.table.group ? (
                    <div className={s.tableWrap} data-field={schema.table.key} data-active={active === schema.table.key || undefined} onPointerEnter={() => select(schema.table.key)} onPointerLeave={() => setActive(null)}>
                      <table className={s.table} aria-label={schema.table.label}>
                        <thead><tr>{schema.table.columns.map((c, i) => <th key={c} scope="col" data-end={i > 0 || undefined}>{c}</th>)}</tr></thead>
                        <tbody>
                          <AnimatePresence initial={false}>
                            {rows.length === 0 ? (
                              <tr key="none"><td colSpan={schema.table.columns.length} className={s.empty}>No rows yet</td></tr>
                            ) : (
                              rows.map((r, ri) => (
                                <motion.tr key={ri} initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: reduce ? 0 : duration.fast, ease: easing.enter }}>
                                  {r.cells.map((c, ci) => (
                                    <td key={ci} data-end={ci > 0 || undefined}>
                                      <input className={s.cell} aria-label={`${schema.table.columns[ci]}, row ${ri + 1}`} value={c} onFocus={() => select(schema.table.key)} onChange={(e) => setRows((all) => all.map((x, k) => (k === ri ? { ...x, cells: x.cells.map((y, m) => (m === ci ? e.target.value : y)) } : x)))} />
                                    </td>
                                  ))}
                                </motion.tr>
                              ))
                            )}
                          </AnimatePresence>
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    schema.fields.map((f, i) => (f.group === gi ? fieldRow(f, i) : null))
                  )}
                </div>
              ))}
            </>
          )}
          {tab === 'json' && <pre className={s.json} tabIndex={0} aria-label="Typed JSON output"><code>{jsonText}</code></pre>}
          {tab === 'schema' && <pre className={s.json} tabIndex={0} aria-label="JSON schema"><code>{schemaText}</code></pre>}
        </div>

        <footer className={s.foot}>
          <div className={s.dots} aria-hidden>
            {Array.from({ length: total }, (_, i) => (
              <span key={i} className={s.dot} data-on={i < filled || undefined} data-done={accepted || undefined} style={{ transitionDelay: accepted && !reduce ? `${i * 40}ms` : undefined }} />
            ))}
          </div>
          <span className={s.summary}>
            <Swap id={filled ? (accepted ? 'a' : flagged ? 'f' : 'n') : 'none'}>{!filled ? 'No values yet' : accepted ? 'Accepted' : flagged ? `${flagged} to check` : `${confidenceAvg}% confidence`}</Swap>
          </span>
          <span className={s.modelLine}>
            <ModelMark mark="burst" size={14} />
            <span className={s.modelName}>{MODEL.name}</span>
            <span aria-hidden>•</span>
            <span>$<InlineCounter value={cost} decimals={cost === 0 ? 2 : 4} /></span>
            <span aria-hidden>•</span>
            <span>{(ticks * 0.42).toFixed(1)} s</span>
          </span>
          <button type="button" className={s.accept} disabled={!filled || running || accepted} onClick={accept}>
            <Swap id={accepted ? 'ok' : 'all'}>{accepted ? <><Check size={15} aria-hidden />Accepted</> : 'Accept all'}</Swap>
          </button>
        </footer>
      </section>

      {link && wide && (
        <svg className={s.link} aria-hidden>
          <motion.path key={active} d={link.d} fill="none" stroke={link.tone} strokeWidth="2" strokeLinecap="round" initial={reduce ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} exit={{ opacity: 0 }} transition={{ duration: reduce ? 0 : duration.standard, ease: easing.enter }} />
          {!reduce && <path key={`sheen-${active}`} className={s.sheen} d={link.d} fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" pathLength={400} />}
          <circle cx={link.x1} cy={link.y1} r="3.5" fill={link.tone} />
          <motion.circle key={`end-${active}`} cx={link.x2} cy={link.y2} r="3.5" fill={link.tone} initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: reduce ? 0 : duration.fast, delay: reduce ? 0 : duration.standard * 0.8, ease: easing.enter }} />
        </svg>
      )}
      <p className={s.sr} role="status" aria-live="polite">{live}</p>
    </div>
  )
}
