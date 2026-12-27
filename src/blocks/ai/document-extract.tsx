'use client'
import { AnimatePresence, motion } from 'motion/react'
import { AlertTriangle, ArrowRight, Check, Crosshair, FileText, Maximize2, Pencil, ScanLine, Square, ZoomIn, ZoomOut } from 'lucide-react'
import { useCallback, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { iconSize, duration, easing } from '../../design-system/tokens/tokens'
import { transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useInterval } from '../../hooks/use-timers'
import { InlineCounter } from '../../components/kit/kit'
import { ModelMark } from './model-picker'
import { crestPaths } from './document-extract-art'
import { Button } from '../../components/actions/button/button'
import { ElasticIndicator } from '../../design-system/motion/indicator'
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
  name: 'fruit-intake-slip',
  title: 'Fruit intake slip',
  groups: ['Arrival', 'Fruit lots', 'Payout'],
  fields: [
    { key: 'grower', label: 'Orchard', type: 'string', group: 0 },
    { key: 'slipNumber', label: 'Slip no.', type: 'string', group: 0 },
    { key: 'deliveredOn', label: 'Arrived on', type: 'date', group: 0 },
    { key: 'payBy', label: 'Pay run date', type: 'date', group: 0 },
    { key: 'currency', label: 'Currency', type: 'currency', group: 2 },
    { key: 'gross', label: 'Fruit value', type: 'money', group: 2 },
    { key: 'haulage', label: 'Haulage deducted', type: 'money', group: 2 },
    { key: 'netPayable', label: 'To be paid', type: 'money', group: 2 },
    { key: 'bankRef', label: 'Payee account', type: 'iban', group: 2 },
  ],
  table: { key: 'loads', label: 'Fruit lots', group: 1, columns: ['Lot', 'Crates', 'Rate', 'Amount'] },
}

const outName = { json: 'Typed data', schema: 'Schema' } as const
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
  { path: 'grower', value: 'Quillon Fold Orchard', source: 'grower', confidence: 0.99 },
  { path: 'slipNumber', value: 'BH-4072', source: 'slip', confidence: 0.99 },
  { path: 'deliveredOn', value: 'November 3, 2027', source: 'delivered', confidence: 0.98 },
  { path: 'payBy', value: 'November 24, 2027', source: 'terms', confidence: 0.7, note: 'Counted forward from the 21 day terms. The slip prints no pay run date.' },
  { path: 'loads', row: ['Dabinett, crate', '32', '16.20', '518.40'], source: 'lines', confidence: 0.97 },
  { path: 'loads', row: ['Kingston Black, crate', '12', '24.50', '294.00'], source: 'lines', confidence: 0.96 },
  { path: 'loads', row: ['Cull fruit, bulk bin', '2', '48.00', '96.00'], source: 'lines', confidence: 0.94 },
  { path: 'currency', value: 'HLM', source: 'totals', confidence: 0.99 },
  { path: 'gross', value: '908.40', source: 'totals', confidence: 0.99 },
  { path: 'haulage', value: '54.50', source: 'totals', confidence: 0.92 },
  { path: 'netPayable', value: '853.90', source: 'totals', confidence: 0.99 },
  { path: 'bankRef', value: 'GB29 BHCO 3920 4418 7260 51', source: 'bank', confidence: 0.61, note: 'The last two digits are smudged and may be misread.' },
]

/** Where each source sits on the slip, in words. */
const sourceName: Record<string, string> = { grower: 'Orchard line', slip: 'Slip number', delivered: 'Arrival line', terms: 'Payout terms', lines: 'Lot table', totals: 'Settlement box', bank: 'Payment line' }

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
    return { value: null, error: 'Write the date as November 3, 2027 or 2027-11-03.' }
  }
  if (type === 'money') {
    const n = Number(t.replace(/[$,\s]/g, ''))
    return Number.isFinite(n) ? { value: n } : { value: null, error: 'Type an amount such as 853.90.' }
  }
  if (type === 'iban') {
    const c = t.replace(/\s+/g, '').toUpperCase()
    return /^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(c) ? { value: c } : { value: null, error: 'An account number starts with two letters and two digits.' }
  }
  return { value: t }
}

const num = (t: string) => Number(t.replace(/[,$\s]/g, '')) || 0
const MODEL_NAME = 'Crate Reader 3'
const TOKENS_IN = 1660
const TICK_MS = 420

/** Cross fades a status label. Instant when motion is reduced. */
function Swap({ id, children }: { id: string; children: ReactNode }) {
  const reduce = useReducedMotion()
  return (
    <AnimatePresence mode="popLayout" initial={false}>
      <motion.span
        key={id}
        className={s.swap}
        initial={reduce ? false : { opacity: 0, y: 2 }}
        animate={{ opacity: 1, y: 0 }}
        exit={reduce ? { opacity: 0, transition: transitions.instant } : { opacity: 0, transition: { duration: duration.instant, ease: easing.exit } }}
        transition={reduce ? transitions.instant : { duration: duration.fast, ease: easing.enter }}
      >
        {children}
      </motion.span>
    </AnimatePresence>
  )
}

type Tab = 'values' | 'slip' | 'output'
const tabs: { id: Tab; label: string }[] = [{ id: 'values', label: 'Values' }, { id: 'slip', label: 'Source slip' }, { id: 'output', label: 'Output' }]

export interface DocumentExtractProps {
  /** The fields to fill. */
  schema?: ExtractSchema
  /** Values with a confidence below this are flagged for a check. */
  reviewThreshold?: number
  /** Called by the hand over step with the typed data. */
  onAccept?: (data: ExtractOutput) => void
  /** Class on the root element. */
  className?: string
}

/** A co-op intake desk run as three steps: read the delivery slip, check the doubtful values, hand over typed data. Values, the source slip and the output sit on their own tabs, and any value can be found on the slip. Simulated extraction. */
export function DocumentExtract({ schema = invoiceSchema, reviewThreshold = 0.8, onAccept, className }: DocumentExtractProps) {
  const reduce = useReducedMotion()
  const uid = useId()
  const root = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLDivElement>(null)
  const [phase, setPhase] = useState<'idle' | 'running' | 'done' | 'stopped'>('idle')
  const [step, setStep] = useState(0)
  const [ticks, setTicks] = useState(0)
  const [values, setValues] = useState<Record<string, Value>>({})
  const [rows, setRows] = useState<Row[]>([])
  const [tab, setTab] = useState<Tab>('values')
  const [outTab, setOutTab] = useState<'json' | 'schema'>('json')
  const [active, setActive] = useState<string | null>(null)
  const [lit, setLit] = useState<string | null>(null)
  const [zoom, setZoom] = useState(1)
  const [fit, setFit] = useState(0.5)
  const [accepted, setAccepted] = useState(false)
  const [live, setLive] = useState('')

  const total = schema.fields.length + 1
  const filled = Object.keys(values).length + (rows.length ? 1 : 0)
  const needs = schema.fields.filter((f) => {
    const v = values[f.key]
    return !!v && v.confidence < reviewThreshold && v.status === 'read'
  })
  const flagged = needs.length
  const tokensOut = filled * 24
  const running = phase === 'running'

  const sourceOf = useCallback((key: string) => (key === schema.table.key ? 'lines' : script.find((e) => e.path === key)?.source), [schema.table.key])

  useInterval(() => {
    setTicks((t) => t + 1)
    const ev = script[step]
    if (!ev) { setPhase('done'); setLive(`Finished. ${flagged} values need a look.`); return }
    if (ev.row) setRows((r) => [...r, { cells: ev.row ?? [], confidence: ev.confidence }])
    else setValues((v) => ({ ...v, [ev.path]: { text: ev.value ?? '', source: ev.source, confidence: ev.confidence, note: ev.note, status: 'read' } }))
    setStep(step + 1)
  }, running ? TICK_MS : null)

  const start = () => {
    setValues({})
    setRows([])
    setStep(0)
    setTicks(0)
    setAccepted(false)
    setLit(null)
    setPhase('running')
    setLive('Reading the slip. This run is simulated.')
  }
  const stop = () => { setPhase('stopped'); setLive('Reading stopped') }

  // Scale: fit the A4 sheet to the canvas width, then apply the zoom. The canvas exists only on the slip tab.
  useLayoutEffect(() => {
    const el = canvas.current
    if (tab !== 'slip' || !el) return
    const measure = () => setFit(Math.max(0.3, (el.clientWidth - 32) / 595))
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [tab])
  const scale = fit * zoom

  // Scroll the lit part of the slip into view once the slip tab is showing.
  useLayoutEffect(() => {
    const el = canvas.current
    if (tab !== 'slip' || !el || !lit) return
    const src = sourceOf(lit)
    const target = src ? el.querySelector<HTMLElement>(`[data-span="${src}"]`) : null
    if (!target) return
    const top = target.getBoundingClientRect().top - el.getBoundingClientRect().top + el.scrollTop - 48
    el.scrollTo({ top: Math.max(0, top), behavior: reduce ? 'auto' : 'smooth' })
  }, [tab, lit, sourceOf, reduce, scale])

  const find = (key: string) => {
    setLit(key)
    setTab('slip')
    setLive(`Showing ${sourceName[sourceOf(key) ?? ''] ?? 'the source'} on the slip`)
  }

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
    if (errors.length) { setTab('values'); setLive(`Fix ${errors[0].label} first: ${parseValue(errors[0].type, values[errors[0].key].text).error}`); return }
    setValues((v) => Object.fromEntries(Object.entries(v).map(([k, x]) => [k, { ...x, status: 'accepted' as const }])))
    setAccepted(true)
    onAccept?.(output)
    setLive('Typed data handed over. The hand over is simulated.')
  }
  const confidenceAvg = filled ? Math.round((([...Object.values(values).map((v) => v.confidence), ...rows.map((r) => r.confidence)].reduce((a, b) => a + b, 0)) / (Object.keys(values).length + rows.length)) * 100) : 0

  const goNext = () => {
    const f = needs[0]
    if (!f) return
    setTab('values')
    setActive(f.key)
    requestAnimationFrame(() => root.current?.querySelector<HTMLInputElement>(`[id="${uid}-${f.key}"]`)?.focus())
  }

  const moveTab = (e: KeyboardEvent<HTMLButtonElement>) => {
    const at = tabs.findIndex((t) => t.id === tab)
    const to = e.key === 'ArrowRight' ? (at + 1) % tabs.length : e.key === 'ArrowLeft' ? (at + tabs.length - 1) % tabs.length : e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : -1
    if (to < 0) return
    e.preventDefault()
    setTab(tabs[to].id)
    e.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[to]?.focus()
  }

  const fieldRow = (f: ExtractField, i: number) => {
    const v = values[f.key]
    const parsed = v ? parseValue(f.type, v.text) : null
    const low = !!v && v.confidence < reviewThreshold && v.status === 'read'
    const pct = v ? Math.round(v.confidence * 100) : 0
    const src = sourceOf(f.key)
    return (
      <div key={f.key} className={s.row} data-field={f.key} data-active={active === f.key || undefined} data-low={low || undefined}>
        <div className={s.labelCell}>
          <label className={s.label} htmlFor={`${uid}-${f.key}`}>{f.label}</label>
          {v && src ? <span className={s.where}>{sourceName[src]}</span> : null}
        </div>
        <div className={s.valueCell}>
          {v ? (
            <motion.input
              id={`${uid}-${f.key}`}
              className={s.input}
              value={v.text}
              initial={reduce ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={reduce ? transitions.instant : { duration: duration.fast, ease: easing.enter }}
              onFocus={() => setActive(f.key)}
              onBlur={() => setActive(null)}
              onChange={(e) => edit(f.key, e.target.value)}
              aria-invalid={!!parsed?.error || undefined}
              aria-describedby={parsed?.error ? `${uid}-${f.key}-err` : low ? `${uid}-${f.key}-note` : undefined}
            />
          ) : (
            <span className={s.placeholder} aria-hidden data-busy={(running && step === i) || undefined} />
          )}
          <AnimatePresence initial={false}>
            {parsed?.error ? (
              <motion.p id={`${uid}-${f.key}-err`} className={s.error} initial={reduce ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={reduce ? transitions.instant : transitions.collapse}>
                <AlertTriangle size={iconSize.sm} aria-hidden />
                <span>{parsed.error}</span>
              </motion.p>
            ) : null}
          </AnimatePresence>
        </div>
        <span className={s.mark}>
          {v?.status === 'accepted' || v?.status === 'checked' ? <span className={s.markDone}><Check size={iconSize.sm} aria-hidden />Checked</span> : v?.status === 'edited' ? <span className={s.markDone}><Pencil size={iconSize.sm} aria-hidden />Edited</span> : v ? (
            <span className={s.confWrap}>
              <span className={s.conf} role="img" aria-label={`Confidence ${pct} percent`} data-low={low || undefined}><span className={s.confFill} style={{ width: `${pct}%` }} /></span>
              <span className={s.pct} aria-hidden>{pct}%</span>
            </span>
          ) : null}
        </span>
        {v ? <Button type="button" variant="ghost" size="xs" iconOnly className={s.find} aria-label={`Find ${f.label} on the slip`} title="Find on the slip" onClick={() => find(f.key)}><Crosshair size={iconSize.md} aria-hidden /></Button> : <span className={s.findSpace} aria-hidden />}
      </div>
    )
  }

  const jsonText = JSON.stringify(output, null, 2)
  const schemaText = JSON.stringify(toJsonSchema(schema), null, 2)
  const isRead = (src: string) => script.filter((e) => e.source === src).some((e) => (e.row ? rows.length > 0 : !!values[e.path])) || undefined
  const litSource = lit ? sourceOf(lit) : undefined
  const groupOfSrc = (src: string) => (src === 'lines' ? schema.table.group : ['grower', 'slip', 'delivered', 'terms'].includes(src) ? 0 : 2)
  const spanProps = (src: string) => ({
    'data-span': src,
    'data-read': isRead(src),
    'data-lit': litSource === src || undefined,
    style: { ['--tone' as string]: `var(--series-${groupOfSrc(src) + 1})` },
  })

  const statusText = !filled ? 'Waiting for the first read' : accepted ? 'Handed over' : flagged ? `${flagged} to check` : `${confidenceAvg}% average confidence`
  const readState: 'todo' | 'now' | 'done' = running ? 'now' : phase === 'done' || phase === 'stopped' ? 'done' : 'todo'
  const checkState: 'todo' | 'now' | 'done' = accepted ? 'done' : phase === 'done' ? (flagged ? 'now' : 'done') : 'todo'
  const handState: 'todo' | 'now' | 'done' = accepted ? 'done' : phase === 'done' && !flagged ? 'now' : 'todo'

  return (
    <div ref={root} className={`${s.root} ${className ?? ''}`} data-house onKeyDown={(e) => { if (e.key === 'Escape') { if (running) stop(); else { setActive(null); setLit(null) } } }}>
      <header className={s.head}>
        <h3 className={s.title}>{schema.title} desk</h3>
        <span className={s.file}><FileText size={iconSize.sm} aria-hidden />bh-slip-4072.pdf</span>
      </header>

      <div className={s.body}>
        <ol className={s.steps} aria-label="Intake steps">
          <li className={s.stepItem} data-state={readState}>
            <span className={s.stepMark} aria-hidden>{readState === 'done' ? <Check size={iconSize.sm} /> : 1}</span>
            <div className={s.stepBody}>
              <p className={s.stepTitle}>Read the slip</p>
              <p className={s.stepNote}><Swap id={filled ? 'n' : '0'}>{filled ? `${filled} of ${total} values read` : 'Nothing read yet'}</Swap></p>
              <Button type="button" variant="primary" size="sm" className={s.extract} onClick={running ? stop : start}>
                <Swap id={running ? 'stop' : phase === 'idle' ? 'go' : 'again'}>
                  {running ? <><Square size={iconSize.sm} fill="currentColor" aria-hidden />Stop</> : <><ScanLine size={iconSize.md} aria-hidden />{phase === 'idle' ? 'Read slip' : 'Read again'}</>}
                </Swap>
              </Button>
              <div className={s.track} aria-hidden>
                <motion.span className={s.trackFill} data-done={accepted || undefined} initial={false} animate={{ scaleX: filled / total }} transition={reduce ? transitions.instant : transitions.spring} />
              </div>
            </div>
          </li>
          <li className={s.stepItem} data-state={checkState}>
            <span className={s.stepMark} aria-hidden>{checkState === 'done' ? <Check size={iconSize.sm} /> : 2}</span>
            <div className={s.stepBody}>
              <p className={s.stepTitle}>Check doubtful values</p>
              <p className={s.stepNote}><Swap id={statusText}>{statusText}</Swap></p>
              <Button type="button" variant="secondary" size="sm" className={s.next} disabled={!flagged} onClick={goNext}>Next to check<ArrowRight size={iconSize.sm} aria-hidden /></Button>
            </div>
          </li>
          <li className={s.stepItem} data-state={handState}>
            <span className={s.stepMark} aria-hidden>{handState === 'done' ? <Check size={iconSize.sm} /> : 3}</span>
            <div className={s.stepBody}>
              <p className={s.stepTitle}>Hand over</p>
              <Button type="button" variant="secondary" size="sm" className={s.accept} disabled={!filled || running || accepted} onClick={accept}>
                <Swap id={accepted ? 'ok' : 'all'}>{accepted ? <><Check size={iconSize.md} aria-hidden />Handed over</> : 'Hand over data'}</Swap>
              </Button>
            </div>
          </li>
          <li className={s.readout}>
            <ModelMark mark="bolt" size={14} />
            <span className={s.modelName}>{MODEL_NAME}</span>
            <span><InlineCounter value={phase === 'idle' ? 0 : TOKENS_IN + tokensOut} decimals={0} /> tokens used</span>
            <span>{(ticks * 0.42).toFixed(1)} s on the clock</span>
          </li>
        </ol>

        <div className={s.main}>
          <div className={s.tabs} role="tablist" aria-label="Desk views">
            <ElasticIndicator selector='[aria-selected="true"]' className={s.tabBg} />
            {tabs.map((t) => (
              <button key={t.id} type="button" role="tab" id={`${uid}-tab-${t.id}`} aria-selected={tab === t.id} aria-controls={`${uid}-panel`} tabIndex={tab === t.id ? 0 : -1} className={s.tab} onClick={() => setTab(t.id)} onKeyDown={moveTab}>
                <span className={s.tabText}>{t.label}</span>
              </button>
            ))}
          </div>

          <div id={`${uid}-panel`} role="tabpanel" aria-labelledby={`${uid}-tab-${tab}`} className={s.panel}>
            <AnimatePresence mode="wait" initial={false}>
              {tab === 'values' && (
                <motion.div key="values" className={s.values} tabIndex={0} role="group" aria-label="Extracted values" initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={reduce ? transitions.instant : { duration: duration.fast, ease: easing.enter }}>
                  <AnimatePresence initial={false}>
                    {needs.length > 0 && (
                      <motion.section key="review" className={s.review} aria-label="Check first" initial={reduce ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={reduce ? transitions.instant : transitions.collapse}>
                        <h4 className={s.reviewTitle}>Check first</h4>
                        <ul className={s.reviewList}>
                          {needs.map((f) => (
                            <li key={f.key} className={s.reviewItem}>
                              <p className={s.reviewHead}><span className={s.reviewLabel}>{f.label}</span><span className={s.reviewValue}>{values[f.key].text}</span></p>
                              <p id={`${uid}-${f.key}-note`} className={s.reviewNote}><AlertTriangle size={iconSize.sm} aria-hidden /><span>{values[f.key].note}</span></p>
                              <Button type="button" variant="soft" size="xs" className={s.looks} onClick={() => check(f.key)}>Looks right</Button>
                            </li>
                          ))}
                        </ul>
                      </motion.section>
                    )}
                  </AnimatePresence>
                  {schema.groups.map((g, gi) => (
                    <section key={g} className={s.group} aria-label={g} style={{ ['--tone' as string]: `var(--series-${gi + 1})` }}>
                      <h4 className={s.groupTitle}>{g}</h4>
                      {gi === schema.table.group ? (
                        <div className={s.tableWrap}>
                          <table className={s.table} aria-label={schema.table.label}>
                            <thead><tr>{schema.table.columns.map((c, i) => <th key={c} scope="col" data-end={i > 0 || undefined}>{c}</th>)}<th scope="col"><span className={s.srOnly}>Find on the slip</span></th></tr></thead>
                            <tbody>
                              <AnimatePresence initial={false}>
                                {rows.length === 0 ? (
                                  <tr key="none"><td colSpan={schema.table.columns.length + 1} className={s.empty}>Lots show here as they are read</td></tr>
                                ) : (
                                  rows.map((r, ri) => (
                                    <motion.tr key={ri} initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={reduce ? transitions.instant : { duration: duration.fast, ease: easing.enter }}>
                                      {r.cells.map((c, ci) => (
                                        <td key={ci} data-end={ci > 0 || undefined}>
                                          <input className={s.cell} aria-label={`${schema.table.columns[ci]}, lot ${ri + 1}`} value={c} onChange={(e) => setRows((all) => all.map((x, k) => (k === ri ? { ...x, cells: x.cells.map((y, m) => (m === ci ? e.target.value : y)) } : x)))} />
                                        </td>
                                      ))}
                                      <td className={s.findCell}>{ri === 0 ? <Button type="button" variant="ghost" size="xs" iconOnly className={s.find} aria-label={`Find ${schema.table.label} on the slip`} title="Find on the slip" onClick={() => find(schema.table.key)}><Crosshair size={iconSize.md} aria-hidden /></Button> : null}</td>
                                    </motion.tr>
                                  ))
                                )}
                              </AnimatePresence>
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        <div className={s.rowList}>{schema.fields.map((f, i) => (f.group === gi ? fieldRow(f, i) : null))}</div>
                      )}
                    </section>
                  ))}
                </motion.div>
              )}

              {tab === 'slip' && (
                <motion.div key="slip" className={s.viewer} initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={reduce ? transitions.instant : { duration: duration.fast, ease: easing.enter }}>
                  <div className={s.toolbar}>
                    <span className={s.hintLine}>{lit ? `Showing: ${sourceName[litSource ?? ''] ?? 'the source'}` : 'Use Find on a value to light its source here.'}</span>
                    <div className={s.zoomTools} role="group" aria-label="Page zoom">
                      <Button type="button" variant="ghost" size="sm" iconOnly className={s.tool} aria-label="Shrink page" onClick={() => setZoom((z) => Math.max(0.5, +(z - 0.25).toFixed(2)))}><ZoomOut size={iconSize.md} aria-hidden /></Button>
                      <span className={s.zoom} role="status">{Math.round(zoom * 100)}%</span>
                      <Button type="button" variant="ghost" size="sm" iconOnly className={s.tool} aria-label="Enlarge page" onClick={() => setZoom((z) => Math.min(3, +(z + 0.25).toFixed(2)))}><ZoomIn size={iconSize.md} aria-hidden /></Button>
                      <Button type="button" variant="ghost" size="sm" iconOnly className={s.tool} aria-label="Fit page to width" aria-pressed={zoom === 1} onClick={() => setZoom(1)}><Maximize2 size={iconSize.md} aria-hidden /></Button>
                    </div>
                  </div>
                  <div
                    ref={canvas}
                    className={s.canvas}
                    tabIndex={0}
                    role="region"
                    aria-label={`Slip page, zoom ${Math.round(zoom * 100)} percent`}
                    onKeyDown={(e) => {
                      if ((e.ctrlKey || e.metaKey) && (e.key === '=' || e.key === '+')) { e.preventDefault(); setZoom((z) => Math.min(3, z + 0.25)) }
                      else if ((e.ctrlKey || e.metaKey) && e.key === '-') { e.preventDefault(); setZoom((z) => Math.max(0.5, z - 0.25)) }
                      else if ((e.ctrlKey || e.metaKey) && e.key === '0') { e.preventDefault(); setZoom(1) }
                    }}
                  >
                    <div className={s.sizer} style={{ width: 595 * scale, height: 770 * scale }}>
                      <motion.div className={s.sheet} style={{ transformOrigin: '0 0' }} animate={{ scale }} transition={reduce ? transitions.instant : transitions.spring} initial={false}>
                        <div className={s.masthead}>
                          <span className={s.logo}>
                            <svg width="26" height="26" viewBox="0 0 24 24" aria-hidden focusable={false}>
                              {crestPaths.map((d) => <path key={d} d={d} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />)}
                            </svg>
                            <span className={s.logoName}>Brindle Hollow Cider Co-op</span>
                          </span>
                          <span className={s.stamp}><span className={s.stampLabel}>Slip</span><span {...spanProps('slip')} className={s.span}>BH-4072</span></span>
                        </div>
                        <dl className={s.leaders}>
                          <div className={s.leader}><dt>Received from</dt><span className={s.fill} aria-hidden /><dd {...spanProps('grower')} className={s.span}>Quillon Fold Orchard</dd></div>
                          <div className={s.leader}><dt>Arrived</dt><span className={s.fill} aria-hidden /><dd {...spanProps('delivered')} className={s.span}>November 3, 2027</dd></div>
                          <div className={s.leader}><dt>Payout terms</dt><span className={s.fill} aria-hidden /><dd {...spanProps('terms')} className={s.span}>21 days</dd></div>
                          <div className={s.leader}><dt>Weighbridge</dt><span className={s.fill} aria-hidden /><dd>Bay 1, tare 3,980 kg</dd></div>
                        </dl>
                        <table className={s.sheetTable} {...spanProps('lines')}>
                          <thead><tr><th>Lot</th><th>Crates</th><th>Rate</th><th>Amount</th></tr></thead>
                          <tbody>
                            {script.filter((e) => e.row).map((e) => <tr key={e.row?.[0]}>{e.row?.map((c, i) => <td key={i}>{c}</td>)}</tr>)}
                          </tbody>
                        </table>
                        <div className={s.lower}>
                          <p className={s.pay}>Thank you for the fruit. Payment goes to account <span {...spanProps('bank')} className={s.span}>GB29 BHCO 3920 4418 7260 51</span>.</p>
                          <dl className={s.totals} {...spanProps('totals')}>
                            <dt>Fruit value</dt><dd>908.40</dd>
                            <dt>Haulage, 6%</dt><dd>54.50</dd>
                            <dt className={s.strong}>To be paid, HLM</dt><dd className={s.strong}>853.90</dd>
                          </dl>
                        </div>
                        <AnimatePresence>
                          {running && !reduce && <motion.span key="scan" className={s.scan} aria-hidden initial={{ y: 0, opacity: 0 }} animate={{ y: 760, opacity: [0, 1, 1, 0] }} transition={{ duration: duration.considered * 12, ease: easing.standard }} />}
                        </AnimatePresence>
                      </motion.div>
                    </div>
                  </div>
                </motion.div>
              )}

              {tab === 'output' && (
                <motion.div key="output" className={s.out} initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={reduce ? transitions.instant : { duration: duration.fast, ease: easing.enter }}>
                  <div role="group" aria-label="Output views" className={s.segments}>
                    {(['json', 'schema'] as const).map((k) => (
                      <button key={k} type="button" className={s.segment} aria-pressed={outTab === k} onClick={() => setOutTab(k)}>{outName[k]}</button>
                    ))}
                  </div>
                  <pre className={s.json} tabIndex={0} aria-label={outTab === 'json' ? 'Typed JSON output' : 'JSON schema'}><code>{outTab === 'json' ? jsonText : schemaText}</code></pre>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
      <p className={s.sr} role="status" aria-live="polite">{live}</p>
    </div>
  )
}
