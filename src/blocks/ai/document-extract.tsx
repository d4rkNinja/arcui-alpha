'use client'
import { AnimatePresence, motion } from 'motion/react'
import { AlertTriangle, Check, FileText, Pencil, ScanLine, Square } from 'lucide-react'
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { iconSize, duration, easing } from '../../design-system/tokens/tokens'
import { transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useInterval } from '../../hooks/use-timers'
import { AnimatedCounter } from '../../components/data-display/animated-counter/animated-counter'
import { Button } from '../../components/actions/button/button'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { ProviderMark } from './agent-approvals-marks'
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
  groups: ['Details', 'Line items', 'Totals'],
  fields: [
    { key: 'vendor', label: 'Vendor', type: 'string', group: 0 },
    { key: 'invoiceNumber', label: 'Invoice no.', type: 'string', group: 0 },
    { key: 'issuedOn', label: 'Issue date', type: 'date', group: 0 },
    { key: 'dueOn', label: 'Due date', type: 'date', group: 0 },
    { key: 'currency', label: 'Currency', type: 'currency', group: 2 },
    { key: 'subtotal', label: 'Subtotal', type: 'money', group: 2 },
    { key: 'tax', label: 'Tax', type: 'money', group: 2 },
    { key: 'total', label: 'Total due', type: 'money', group: 2 },
    { key: 'bankRef', label: 'Account', type: 'iban', group: 2 },
  ],
  table: { key: 'lines', label: 'Line items', group: 1, columns: ['Item', 'Qty', 'Price', 'Amount'] },
}

const jsonType: Record<FieldType, string> = { string: 'string', date: 'string', money: 'number', currency: 'string', iban: 'string' }

/** The JSON Schema sent to the engine as its structured output format. */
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
  /** What the run read, kept so an edit can be compared and undone. */
  read?: string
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
  { path: 'vendor', value: 'Fernwood Studio', source: 'vendor', confidence: 0.99 },
  { path: 'invoiceNumber', value: 'INV-2041', source: 'number', confidence: 0.99 },
  { path: 'issuedOn', value: 'March 3, 2026', source: 'issued', confidence: 0.98 },
  { path: 'dueOn', value: 'April 2, 2026', source: 'terms', confidence: 0.7, note: 'Counted 30 days from the issue date. The invoice prints no due date.' },
  { path: 'lines', row: ['Design sprint', '2', '4,800.00', '9,600.00'], source: 'lines', confidence: 0.97 },
  { path: 'lines', row: ['Prototype build', '1', '3,200.00', '3,200.00'], source: 'lines', confidence: 0.96 },
  { path: 'lines', row: ['Usability testing', '6', '250.00', '1,500.00'], source: 'lines', confidence: 0.94 },
  { path: 'currency', value: 'USD', source: 'totals', confidence: 0.99 },
  { path: 'subtotal', value: '14,300.00', source: 'totals', confidence: 0.99 },
  { path: 'tax', value: '1,144.00', source: 'totals', confidence: 0.92 },
  { path: 'total', value: '15,444.00', source: 'totals', confidence: 0.99 },
  { path: 'bankRef', value: 'GB29 NWBK 6016 1331 9268 19', source: 'bank', confidence: 0.61, note: 'The last two digits are smudged and may be misread.' },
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
    return { value: null, error: 'Write the date as March 3, 2026 or 2026-03-03.' }
  }
  if (type === 'money') {
    const n = Number(t.replace(/[$,\s]/g, ''))
    return Number.isFinite(n) ? { value: n } : { value: null, error: 'Type an amount such as 1,250.00.' }
  }
  if (type === 'iban') {
    const c = t.replace(/\s+/g, '').toUpperCase()
    return /^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(c) ? { value: c } : { value: null, error: 'An account number starts with two letters and two digits.' }
  }
  return { value: t }
}

const num = (t: string) => Number(t.replace(/[,$\s]/g, '')) || 0
const MODEL_NAME = 'Atlas Mini'
const TICK_MS = 340

type View = 'fields' | 'json' | 'schema'
const views: { value: View; label: string }[] = [{ value: 'fields', label: 'Fields' }, { value: 'json', label: 'JSON' }, { value: 'schema', label: 'Schema' }]

export interface DocumentExtractProps {
  /** The fields to fill. */
  schema?: ExtractSchema
  /** Values with a confidence below this are flagged for a check. */
  reviewThreshold?: number
  /** Called by the accept step with the typed data. */
  onAccept?: (data: ExtractOutput) => void
  /** Class on the root element. */
  className?: string
}

/** A document beside the typed fields it fills. Values appear as the page is read, hovering or focusing one lights its source, and doubtful ones ask for a check before you accept. Simulated extraction. */
export function DocumentExtract({ schema = invoiceSchema, reviewThreshold = 0.8, onAccept, className }: DocumentExtractProps) {
  const reduce = useReducedMotion()
  const uid = useId()
  const root = useRef<HTMLDivElement>(null)
  const page = useRef<HTMLDivElement>(null)
  const [phase, setPhase] = useState<'idle' | 'running' | 'done' | 'stopped'>('idle')
  const [step, setStep] = useState(0)
  const [ticks, setTicks] = useState(0)
  const [values, setValues] = useState<Record<string, Value>>({})
  const [rows, setRows] = useState<Row[]>([])
  const [view, setView] = useState<View>('fields')
  const [focused, setFocused] = useState<string | null>(null)
  const [hovered, setHovered] = useState<string | null>(null)
  const [accepted, setAccepted] = useState(false)
  const [live, setLive] = useState('')

  const total = schema.fields.length + 1
  const filled = Object.keys(values).length + (rows.length ? 1 : 0)
  const needs = schema.fields.filter((f) => {
    const v = values[f.key]
    return !!v && v.confidence < reviewThreshold && v.status === 'read'
  })
  const flagged = needs.length
  const running = phase === 'running'
  const lit = hovered ?? focused

  const sourceOf = useCallback((key: string) => (key === schema.table.key ? 'lines' : script.find((e) => e.path === key)?.source), [schema.table.key])
  const litSource = running ? script[Math.max(0, step - 1)]?.source : lit ? sourceOf(lit) : undefined

  useInterval(() => {
    setTicks((t) => t + 1)
    const ev = script[step]
    if (!ev) { setPhase('done'); setLive(`Finished. ${flagged} values need a check.`); return }
    if (ev.row) setRows((r) => [...r, { cells: ev.row ?? [], confidence: ev.confidence }])
    else setValues((v) => ({ ...v, [ev.path]: { text: ev.value ?? '', read: ev.value ?? '', source: ev.source, confidence: ev.confidence, note: ev.note, status: 'read' } }))
    setStep(step + 1)
  }, running ? TICK_MS : null)

  // Keep the lit source in view inside the document, without moving the page around it.
  useEffect(() => {
    const el = page.current
    const target = el && litSource ? el.querySelector<HTMLElement>(`[data-span="${litSource}"]`) : null
    if (!el || !target) return
    const box = el.getBoundingClientRect()
    const at = target.getBoundingClientRect()
    if (at.top >= box.top && at.bottom <= box.bottom) return
    el.scrollTo({ top: el.scrollTop + at.top - box.top - box.height / 3, behavior: reduce ? 'auto' : 'smooth' })
  }, [litSource, reduce])

  const start = () => {
    setValues({})
    setRows([])
    setStep(0)
    setTicks(0)
    setAccepted(false)
    setFocused(null)
    setView('fields')
    setPhase('running')
    setLive('Reading the document. This run is simulated.')
  }
  const stop = () => { setPhase('stopped'); setLive('Reading stopped. Resume keeps the values already read.') }
  const resume = () => { setView('fields'); setPhase('running'); setLive('Reading resumed') }
  const edit = (key: string, text: string) => setValues((v) => ({ ...v, [key]: { ...(v[key] ?? { confidence: 1 }), text, status: text === v[key]?.read ? 'read' : 'edited' } as Value }))
  const revert = (key: string) => {
    setValues((v) => ({ ...v, [key]: { ...v[key], text: v[key].read ?? '', status: 'read' } }))
    setLive('Restored the value that was read')
    requestAnimationFrame(() => root.current?.querySelector<HTMLElement>(`[id="${uid}-${key}"]`)?.focus({ preventScroll: true }))
  }
  const check = (key: string) => {
    setValues((v) => ({ ...v, [key]: { ...v[key], status: 'checked' } }))
    setLive('Marked as checked')
    requestAnimationFrame(() => root.current?.querySelector<HTMLElement>(`[id="${uid}-${key}"]`)?.focus({ preventScroll: true }))
  }
  const errors = schema.fields.filter((f) => values[f.key] && parseValue(f.type, values[f.key].text).error)
  const output = useMemo<ExtractOutput>(() => {
    const out: ExtractOutput = {}
    schema.fields.forEach((f) => { out[f.key] = values[f.key] ? parseValue(f.type, values[f.key].text).value : null })
    out[schema.table.key] = rows.map((r) => Object.fromEntries(schema.table.columns.map((c, i) => [c.toLowerCase().replace(/\s+/g, '_'), i === 0 ? r.cells[i] : num(r.cells[i])])))
    return out
  }, [values, rows, schema])
  const accept = () => {
    if (errors.length) { setView('fields'); setLive(`Fix ${errors[0].label} first: ${parseValue(errors[0].type, values[errors[0].key].text).error}`); return }
    setValues((v) => Object.fromEntries(Object.entries(v).map(([k, x]) => [k, { ...x, status: 'accepted' as const }])))
    setAccepted(true)
    onAccept?.(output)
    setLive('Data accepted. Saving is simulated.')
  }
  const goNext = () => {
    const f = needs[0]
    if (!f) return
    setView('fields')
    requestAnimationFrame(() => requestAnimationFrame(() => root.current?.querySelector<HTMLInputElement>(`[id="${uid}-${f.key}"]`)?.focus()))
  }

  const lightOn = (key: string) => ({ onPointerEnter: () => setHovered(key), onPointerLeave: () => setHovered(null), onFocus: () => setFocused(key), onBlur: () => setFocused(null) })
  const expand = { initial: { height: 0, opacity: 0 }, animate: { height: 'auto', opacity: 1 }, exit: { height: 0, opacity: 0 }, transition: reduce ? transitions.instant : transitions.collapse }

  const fieldRow = (f: ExtractField) => {
    const v = values[f.key]
    const parsed = v ? parseValue(f.type, v.text) : null
    const low = !!v && v.confidence < reviewThreshold && v.status === 'read'
    const reading = running && script[step]?.path === f.key
    return (
      <div key={f.key} className={s.field} data-field={f.key} data-lit={lit === f.key || undefined} {...lightOn(f.key)}>
        <label className={s.label} htmlFor={`${uid}-${f.key}`}>{f.label}</label>
        {v ? (
          // reuse-ok: the label sits in its own column beside the field; Input draws a label above it
          <motion.input
            id={`${uid}-${f.key}`}
            className={s.input}
            data-low={low || undefined}
            value={v.text}
            initial={reduce ? false : { opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={reduce ? transitions.instant : { duration: duration.standard, ease: easing.enter }}
            onChange={(e) => edit(f.key, e.target.value)}
            aria-invalid={!!parsed?.error || undefined}
            aria-describedby={parsed?.error ? `${uid}-${f.key}-err` : low ? `${uid}-${f.key}-note` : undefined}
          />
        ) : (
          // The empty slot has the shape of the field that replaces it, so nothing moves when the value lands.
          <span className={s.placeholder} aria-hidden data-busy={reading || undefined}><i />{f.type === 'money' ? 'Amount' : f.type === 'date' ? 'Date' : f.type === 'iban' ? 'IBAN' : f.type === 'currency' ? 'Code' : 'Text'}</span>
        )}
        <span className={s.mark}>
          {!v ? null
            : v.status === 'edited' ? <Pencil size={iconSize.sm} role="img" aria-label="Edited" />
            : v.status === 'checked' || v.status === 'accepted' ? <Check size={iconSize.sm} className={s.ok} role="img" aria-label="Checked" />
            : <span data-low={low || undefined}><span className={s.srOnly}>Confidence </span>{Math.round(v.confidence * 100)}%</span>}
        </span>
        <AnimatePresence initial={false}>
          {parsed?.error ? (
            <motion.p key="err" id={`${uid}-${f.key}-err`} className={s.note} data-tone="danger" {...expand}>
              <span className={s.noteBody}><AlertTriangle size={iconSize.sm} aria-hidden />{parsed.error}</span>
            </motion.p>
          ) : low ? (
            <motion.div key="low" className={s.note} {...expand}>
              <div className={s.noteBody}>
                <AlertTriangle size={iconSize.sm} aria-hidden />
                <span id={`${uid}-${f.key}-note`}>{v.note}</span>
                <Button type="button" variant="soft" size="sm" className={s.looks} aria-label={`${f.label} looks right`} onClick={() => check(f.key)}>Looks right</Button>
              </div>
            </motion.div>
          ) : v?.status === 'edited' && v.read !== undefined ? (
            <motion.div key="edited" className={s.note} data-tone="edited" {...expand}>
              <div className={s.noteBody}>
                <span>Read as {v.read || 'empty'}</span>
                <Button type="button" variant="ghost" size="sm" aria-label={`Restore ${f.label} to what was read`} onClick={() => revert(f.key)}>Restore</Button>
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    )
  }

  const jsonText = JSON.stringify(output, null, 2)
  const schemaText = JSON.stringify(toJsonSchema(schema), null, 2)
  const statusText = accepted ? 'Accepted' : running ? `Reading ${filled} of ${total}` : !filled ? 'No values yet' : flagged ? `${flagged} to check` : 'Ready to accept'
  const span = (src: string) => ({
    'data-span': src,
    'data-lit': litSource === src || undefined,
    'data-read': script.some((e) => e.source === src && (e.row ? rows.length > 0 : !!values[e.path])) || undefined,
  })

  return (
    <div ref={root} className={`${s.root} ${className ?? ''}`} data-house onKeyDown={(e) => { if (e.key === 'Escape' && running) stop() }}>
      <header className={s.head}>
        <div className={s.titles}>
          <h3 className={s.title}>{schema.title} extraction</h3>
          <p className={s.file}><FileText size={iconSize.sm} aria-hidden />fernwood-inv-2041.pdf, simulated reading</p>
        </div>
        <span className={s.run}>
          {phase === 'stopped' && <Button type="button" variant="ghost" onClick={start}>Start over</Button>}
          <Button type="button" variant={phase === 'done' ? 'secondary' : 'primary'} onClick={running ? stop : phase === 'stopped' ? resume : start}>
            {running ? <><Square size={iconSize.sm} fill="currentColor" aria-hidden />Stop</> : <><ScanLine size={iconSize.md} aria-hidden />{phase === 'idle' ? 'Extract' : phase === 'stopped' ? 'Resume' : 'Extract again'}</>}
          </Button>
        </span>
      </header>

      <div className={s.body}>
        <div ref={page} className={s.page} tabIndex={0} role="region" aria-label="Source document">
          <div className={s.paper}>
            <div className={s.masthead}>
              <span className={s.vendor} {...span('vendor')}>Fernwood Studio</span>
              <span className={s.docTitle}>Invoice</span>
            </div>
            <dl className={s.meta}>
              <div><dt>Invoice no.</dt><dd {...span('number')}>INV-2041</dd></div>
              <div><dt>Issued</dt><dd {...span('issued')}>March 3, 2026</dd></div>
              <div><dt>Terms</dt><dd {...span('terms')}>Net 30</dd></div>
              <div><dt>Bill to</dt><dd>Northwind Labs</dd></div>
            </dl>
            {/* reuse-ok: a static table drawn as part of the scanned page */}
            <table className={s.sheetTable} {...span('lines')}>
              <thead><tr><th>Item</th><th>Qty</th><th>Price</th><th>Amount</th></tr></thead>
              <tbody>
                {script.filter((e) => e.row).map((e) => <tr key={e.row?.[0]}>{e.row?.map((c, i) => <td key={i}>{c}</td>)}</tr>)}
              </tbody>
            </table>
            <dl className={s.totals} {...span('totals')}>
              <dt>Subtotal</dt><dd>14,300.00</dd>
              <dt>Tax, 8%</dt><dd>1,144.00</dd>
              <dt className={s.strong}>Total due, USD</dt><dd className={s.strong}>15,444.00</dd>
            </dl>
            <p className={s.pay}>Pay by bank transfer to <span {...span('bank')}>GB29 NWBK 6016 1331 9268 19</span></p>
            <AnimatePresence>
              {running && !reduce && <motion.span key="scan" className={s.scan} aria-hidden initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} exit={{ opacity: 0 }} transition={{ duration: (script.length * TICK_MS) / 1000, ease: 'linear' }} />}
            </AnimatePresence>
          </div>
        </div>

        <div className={s.panel}>
          <div className={s.panelHead}>
            <SegmentedControl label="View" value={view} onValueChange={(v) => setView(v as View)} options={views} />
          </div>
          {view === 'fields' ? (
            <div className={s.values} tabIndex={0} role="group" aria-label="Extracted values">
              {schema.groups.map((g, gi) => (
                <section key={g} className={s.group} aria-label={g}>
                  <h4 className={s.groupTitle}>{g}</h4>
                  {gi === schema.table.group ? (
                    <div className={s.tableWrap} data-lit={lit === schema.table.key || undefined} {...lightOn(schema.table.key)}>
                      {/* reuse-ok: a grid of chromeless in-cell editors; the library tables do not edit cells in place */}
                      <table className={s.table} aria-label={schema.table.label}>
                        <thead><tr>{schema.table.columns.map((c) => <th key={c} scope="col">{c}</th>)}</tr></thead>
                        <tbody>
                          {rows.length === 0 ? (
                            <tr><td colSpan={schema.table.columns.length} className={s.empty}>No rows yet</td></tr>
                          ) : (
                            rows.map((r, ri) => (
                              <motion.tr key={ri} initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={reduce ? transitions.instant : { duration: duration.standard, ease: easing.enter }}>
                                {r.cells.map((c, ci) => (
                                  <td key={ci}>
                                    {/* reuse-ok: a chromeless in-cell editor named by its column and row */}
                                    <input className={s.cell} aria-label={`${schema.table.columns[ci]}, row ${ri + 1}`} value={c} onChange={(e) => setRows((all) => all.map((x, k) => (k === ri ? { ...x, cells: x.cells.map((y, m) => (m === ci ? e.target.value : y)) } : x)))} />
                                  </td>
                                ))}
                              </motion.tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    schema.fields.filter((f) => f.group === gi).map(fieldRow)
                  )}
                </section>
              ))}
            </div>
          ) : (
            <pre className={s.json} tabIndex={0} aria-label={view === 'json' ? 'Typed JSON output' : 'JSON schema'}><code>{view === 'json' ? jsonText : schemaText}</code></pre>
          )}
        </div>
      </div>

      <footer className={s.foot}>
        <span className={s.progress} aria-hidden>
          <motion.i data-done={(accepted || (phase === 'done' && !flagged)) || undefined} initial={false} animate={{ scaleX: filled / total }} transition={reduce ? transitions.instant : transitions.spring} />
        </span>
        <span className={s.status}>{statusText}</span>
        <span className={s.model}><ProviderMark provider="anthropic" size="sm" />{MODEL_NAME}<span className={s.clock}><AnimatedCounter value={Number((ticks * TICK_MS / 1000).toFixed(1))} decimals={1} suffix=" s" /></span></span>
        <span className={s.actions}>
          {flagged > 0 && <Button type="button" variant="secondary" onClick={goNext}>Next to check</Button>}
          <Button type="button" variant={phase === 'done' && !flagged ? 'primary' : 'secondary'} disabled={!filled || running} aria-disabled={accepted || undefined} onClick={() => { if (!accepted) accept() }}>
            {accepted ? <><Check size={iconSize.md} aria-hidden />Accepted</> : 'Accept all'}
          </Button>
        </span>
      </footer>
      <p className={s.srOnly} role="status" aria-live="polite">{live}</p>
    </div>
  )
}
