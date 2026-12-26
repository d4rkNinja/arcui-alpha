'use client'
import { useEffect, useId, useMemo, useRef, useState, type DragEvent, type KeyboardEvent, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowLeft, ArrowRight, Check, Download, Search, Table, Upload, X } from 'lucide-react'
import { Button } from '../../components/actions/button/button'
import { InlineCounter } from '../../components/kit/kit'
import { Progress } from '../../components/feedback/progress/progress'
import { Select } from '../../components/inputs/select/select'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { transitions } from '../../design-system/motion/presets'
import { duration } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useInterval } from '../../hooks/use-timers'
import { cx } from '../../utilities/cx'
import s from './import-wizard.module.css'

export type ImportRecord = Record<string, string>

export interface ImportTarget {
  id: string
  label: string
  /** Header names that match exactly (case and punctuation ignored). */
  exact: string[]
  /** Header names that probably mean the same thing. */
  synonyms: string[]
  /** Must be mapped before the review step. */
  required?: boolean
  /** Returns a message when the value is not valid. */
  validate?: (value: string) => string | null
  /** Returns a safe cleaned value. Powers Auto fix. */
  fix?: (value: string) => string
  /** Recognises the field from its values when the header does not match. */
  sniff?: (value: string) => boolean
}

export interface ImportResult {
  created: number
  updated: number
  skipped: number
}

export interface ImportWizardProps {
  /** Fields to map to, each with header names, a validator and an optional safe fix. */
  targets?: ImportTarget[]
  /** Emails that already exist. Matching rows count as updates in the summary. */
  existingEmails?: Set<string>
  /** Imports one batch. Defaults to a simulation. */
  onImportBatch?: (records: ImportRecord[]) => void | Promise<void>
  /** Called once every batch is done. */
  onComplete?: (result: ImportResult) => void
  /** Rows per batch. */
  batchSize?: number
  /** Singular and plural names used in copy. */
  noun?: [string, string]
  /** Extra class on the root. */
  className?: string
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const norm = (v: string) => v.toLowerCase().replace(/[^a-z0-9]/g, '')

export const contactTargets: ImportTarget[] = [
  {
    id: 'name',
    label: 'Name',
    exact: ['name', 'full name'],
    synonyms: ['contact', 'person'],
    required: true,
    validate: (v) => (v.trim() ? null : 'Name is required'),
    fix: (v) => v.trim().replace(/\s+/g, ' '),
  },
  {
    id: 'email',
    label: 'Email',
    exact: ['email'],
    synonyms: ['e-mail', 'e-mail address', 'email address', 'mail'],
    required: true,
    validate: (v) => (EMAIL.test(v) ? null : 'Not a valid email address'),
    fix: (v) => v.replace(/\s/g, '').replace(/@+/g, '@').toLowerCase(),
    sniff: (v) => v.includes('@'),
  },
  { id: 'company', label: 'Company', exact: ['company'], synonyms: ['org', 'organization', 'organisation', 'employer'] },
  { id: 'title', label: 'Job title', exact: ['title', 'job title'], synonyms: ['role', 'position'] },
  {
    id: 'phone',
    label: 'Phone',
    exact: ['phone'],
    synonyms: ['mobile', 'tel', 'telephone', 'cell'],
    validate: (v) => (!v.trim() || v.replace(/\D/g, '').length >= 7 ? null : 'Phone number is too short'),
    fix: (v) => v.replace(/[^\d+ ]/g, '').trim(),
    sniff: (v) => /^\+?[\d\s()-]{7,}$/.test(v),
  },
]

const sampleHeaders = ['Name', 'E-mail address', 'Org', 'Title', 'Mobile', 'City', 'Joined', 'Plan']
const sampleData: string[][] = [
  ['Emma Collins', 'emma@northwind.studio', 'Northwind Studio', 'Product designer', '+49 30 5550 0141', 'Berlin', '2025-01-14', 'Team'],
  ['Olivia Bennett', 'olivia@lumen.io', 'Lumen', 'Platform engineer', '+1 415 555 0102', 'San Francisco', '2025-01-20', 'Business'],
  ['Priya Shah', 'priya.shah@@lumen.io', 'Lumen', 'Data lead', '+1 415 555 0103', 'San Francisco', '2025-02-02', 'Team'],
  ['Daniel Kim', 'd.kim@parcel.dev', 'Parcel', 'Backend engineer', '+81 3 5550 0104', 'Tokyo', '2025-02-11', 'Team'],
  ['Sofia Ramirez', 'sofia@alto.es', 'Alto', 'Operations lead', '+34 91 555 0105', 'Madrid', '2025-02-19', 'Business'],
  ['Hannah Walsh', 'hannah@northwind.studio', 'Northwind Studio', 'Engineering manager', '+49 30 5550 0106', 'Berlin', '2025-03-01', 'Team'],
  ['Ryan Sullivan', 'ryan@parcel.dev', 'Parcel', 'Site reliability engineer', '+1 212 555 0107', 'New York', '2025-03-04', 'Team'],
  ['Andre Williams', 'andre.williams-at-parcel.dev', 'Parcel', 'Support lead', '+1 212 555 0108', 'New York', '2025-03-09', 'Free'],
  ['Chloe Nguyen', 'chloe@alto.es', 'Alto', 'Designer', '+34 91 555 0109', 'Madrid', '2025-03-15', 'Team'],
  ['Ava Mitchell', 'ava@lumen.io', 'Lumen', 'Product manager', '+1 415 555 0110', 'San Francisco', '2025-03-22', 'Business'],
  ['', 'jasmine@brooks.co', 'Brooks & Co', 'Founder', '+44 20 5550 0111', 'London', '2025-03-30', 'Free'],
  ['Jordan Reyes', 'jordan@brooks.co', 'Brooks & Co', 'Developer', '+44 20 5550 0112', 'London', '2025-04-02', 'Team'],
  ['Mateo Alvarez', 'mateo@alto.es', 'Alto', 'Sales lead', '+34 91 555 0113', 'Madrid', '2025-04-08', 'Business'],
  ['Noah Berg', ' noah@berg.de ', 'Berg GmbH', 'Operations', '+49 89 5550 0114', 'Munich', '2025-04-12', 'Team'],
  ['Tyler Hayes', 'tyler@northwind.studio', 'Northwind Studio', 'Illustrator', '+49 30 5550 0115', 'Berlin', '2025-04-19', 'Free'],
  ['Mira Patel', 'mira@lumen.io', 'Lumen', 'Data analyst', '+1 415 555 0116', 'San Francisco', '2025-04-25', 'Team'],
  ['Nathan Cole', 'nathan@parcel.dev', 'Parcel', 'Developer', '555', 'New York', '2025-05-03', 'Team'],
  ['Diane Foster', 'diane@berg.de', 'Berg GmbH', 'Finance lead', '+49 89 5550 0118', 'Munich', '2025-05-09', 'Business'],
  ['Lena Fischer', 'lena@berg.de', 'Berg GmbH', 'Recruiter', '+49 89 5550 0119', 'Munich', '2025-05-16', 'Free'],
  ['Leo Tanaka', 'leo.tanaka@', 'Parcel', 'Designer', '+81 3 5550 0120', 'Tokyo', '2025-05-23', 'Team'],
  ['Zoe Martin', 'zoe@alto.es', 'Alto', 'Customer success', '+34 91 555 0121', 'Madrid', '2025-05-30', 'Business'],
  ['Marcus Johnson', 'marcus@northwind.studio', 'Northwind Studio', 'Engineer', '+49 30 5550 0122', 'Berlin', '2025-06-06', 'Team'],
]
const sampleExisting = new Set(['olivia@lumen.io', 'sofia@alto.es', 'd.kim@parcel.dev', 'ava@lumen.io'])

const csvQuote = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)
const sampleCsv = [sampleHeaders, ...sampleData].map((r) => r.map(csvQuote).join(',')).join('\n')

/** Parses CSV text, including quoted fields and line breaks inside quotes. */
export function parseCsv(input: string): string[][] {
  const out: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < input.length; i++) {
    const ch = input[i]
    if (quoted) {
      if (ch === '"' && input[i + 1] === '"') {
        cell += '"'
        i++
      } else if (ch === '"') quoted = false
      else cell += ch
    } else if (ch === '"') quoted = true
    else if (ch === ',') {
      row.push(cell)
      cell = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && input[i + 1] === '\n') i++
      row.push(cell)
      cell = ''
      out.push(row)
      row = []
    } else cell += ch
  }
  if (cell || row.length) {
    row.push(cell)
    out.push(row)
  }
  return out.filter((r) => r.some((c) => c.trim()))
}

interface Loaded {
  name: string
  bytes: number
  headers: string[]
  rows: string[][]
}
const MAX_ROWS = 5000
const fromText = (name: string, text: string, bytes: number): Loaded | string => {
  const table = parseCsv(text)
  if (table.length < 2) return 'That file has no data rows.'
  if (table.length - 1 > MAX_ROWS) return `That file has more than ${MAX_ROWS.toLocaleString('en-US')} rows.`
  const width = table[0].length
  return { name, bytes, headers: table[0].map((h) => h.trim()), rows: table.slice(1).map((r) => Array.from({ length: width }, (_, i) => r[i] ?? '')) }
}
const sampleFile = (): Loaded => fromText('contacts-september.csv', sampleCsv, new TextEncoder().encode(sampleCsv).length) as Loaded
const size = (b: number) => (b < 1024 ? `${b} B` : `${(b / 1024).toFixed(1)} KB`)

interface Match {
  target: string
  confidence: number
  how: string
}
function autoMap(file: Loaded, targets: ImportTarget[]): Match[] {
  const used = new Set<string>()
  return file.headers.map((header, ci) => {
    const key = norm(header)
    const values = file.rows.slice(0, 10).map((r) => r[ci]).filter((v) => v.trim())
    let best: Match = { target: 'skip', confidence: 0, how: 'No match' }
    for (const t of targets) {
      if (used.has(t.id)) continue
      let c = 0
      let how = ''
      if (t.exact.some((n) => norm(n) === key)) [c, how] = [100, 'Exact header']
      else if (t.synonyms.some((n) => norm(n) === key)) [c, how] = [92, 'Similar header']
      else if (t.sniff && values.length && values.filter((v) => t.sniff?.(v)).length / values.length >= 0.7) [c, how] = [70, 'Looks like ' + t.label.toLowerCase()]
      if (c > best.confidence) best = { target: t.id, confidence: c, how }
    }
    if (best.target !== 'skip') used.add(best.target)
    return best
  })
}

const stepsMeta = [
  { label: 'Upload', icon: Upload },
  { label: 'Map columns', icon: Table },
  { label: 'Review', icon: Search },
  { label: 'Import', icon: Download },
]

function Height({ children }: { children: ReactNode }) {
  const reduced = useReducedMotion()
  const ref = useRef<HTMLDivElement>(null)
  const [h, setH] = useState<number | null>(null)
  useEffect(() => {
    const node = ref.current
    if (!node || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(([entry]) => setH(Math.round(entry.borderBoxSize?.[0]?.blockSize ?? entry.contentRect.height)))
    ro.observe(node)
    return () => ro.disconnect()
  }, [])
  return (
    <motion.div className={s.height} initial={false} animate={{ height: h ?? 'auto' }} transition={reduced ? { duration: 0 } : transitions.collapse}>
      <div ref={ref}>{children}</div>
    </motion.div>
  )
}

function Cell({ value, message, label, onSave }: { value: string; message: string | null; label: string; onSave: (v: string) => void }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(value)
  const input = useRef<HTMLInputElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (editing) input.current?.select()
  }, [editing])
  const finish = (save: boolean) => {
    if (save && draft !== value) onSave(draft)
    setEditing(false)
    requestAnimationFrame(() => button.current?.focus())
  }
  if (editing)
    return (
      <input
        ref={input}
        className={s.edit}
        aria-label={label}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => setEditing(false) /* cancel on blur keeps keyboard flow predictable */}
        onKeyDown={(e: KeyboardEvent) => {
          if (e.key === 'Enter') finish(true)
          if (e.key === 'Escape') finish(false)
        }}
      />
    )
  return (
    <button
      ref={button}
      type="button"
      className={cx(s.cell, message && s.bad)}
      aria-label={`${label}${message ? `, ${message}` : ''}. ${value ? `Value ${value}.` : 'Empty.'} Edit`}
      onClick={() => {
        setDraft(value)
        setEditing(true)
      }}
    >
      {value.trim() ? value : <span className={s.empty}>Empty</span>}
    </button>
  )
}

/** A CSV import: upload and preview, map columns with confidence, fix highlighted cells, then import in batches. */
export function ImportWizard({
  targets = contactTargets,
  existingEmails = sampleExisting,
  onImportBatch,
  onComplete,
  batchSize = 5,
  noun = ['contact', 'contacts'],
  className,
}: ImportWizardProps) {
  const uid = useId()
  const reduced = useReducedMotion()
  const [step, setStep] = useState(0)
  const [dir, setDir] = useState(1)
  const [file, setFile] = useState<Loaded | null>(null)
  const [error, setError] = useState('')
  const [over, setOver] = useState(false)
  const [data, setData] = useState<string[][]>([])
  const [match, setMatch] = useState<Match[]>([])
  const [resolved, setResolved] = useState(0)
  const [view, setView] = useState('issues')
  const [queue, setQueue] = useState<string[]>([])
  const [batchesDone, setBatchesDone] = useState(0)
  const [finished, setFinished] = useState(false)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [note, setNote] = useState('')

  const byId = useMemo(() => new Map(targets.map((t) => [t.id, t])), [targets])
  const columns = useMemo(() => match.map((m, ci) => ({ ci, target: byId.get(m.target) })).filter((c): c is { ci: number; target: ImportTarget } => !!c.target), [match, byId])

  const issues = useMemo(() => {
    const map = new Map<string, string>()
    data.forEach((row, ri) =>
      columns.forEach(({ ci, target }) => {
        const msg = target.validate?.(row[ci] ?? '')
        if (msg) map.set(`${ri}:${ci}`, msg)
      }),
    )
    return map
  }, [data, columns])
  const badRows = useMemo(() => [...new Set([...issues.keys()].map((k) => Number(k.split(':')[0])))].sort((a, b) => a - b), [issues])
  const fixable = useMemo(
    () =>
      [...issues.keys()].filter((k) => {
        const [ri, ci] = k.split(':').map(Number)
        const t = match[ci] && byId.get(match[ci].target)
        if (!t?.fix) return false
        const next = t.fix(data[ri][ci])
        return next !== data[ri][ci] && !t.validate?.(next)
      }),
    [issues, match, byId, data],
  )
  const emailCol = columns.find((c) => c.target.id === 'email')?.ci ?? -1
  const goodRows = data.map((_, i) => i).filter((i) => !badRows.includes(i))
  const isExisting = (ri: number) => emailCol >= 0 && existingEmails.has(data[ri][emailCol].trim().toLowerCase())
  const updated = goodRows.filter(isExisting).length
  const result: ImportResult = { created: goodRows.length - updated, updated, skipped: badRows.length }
  const missing = targets.filter((t) => t.required && !columns.some((c) => c.target.id === t.id))
  const batches = Math.ceil(goodRows.length / Math.max(1, batchSize))

  const latest = useRef({ goodRows, data, columns, result, onImportBatch, onComplete, batchSize })
  useEffect(() => {
    latest.current = { goodRows, data, columns, result, onImportBatch, onComplete, batchSize }
  })

  const load = (loaded: Loaded) => {
    setFile(loaded)
    setData(loaded.rows)
    setMatch(autoMap(loaded, targets))
    setError('')
    setNote(`${loaded.name} loaded, ${loaded.rows.length} rows.`)
  }
  const readFile = async (f: File | undefined) => {
    if (!f) return
    if (!/\.csv$/i.test(f.name) && !f.type.includes('csv') && !f.type.startsWith('text/')) return setError('Choose a CSV file.')
    try {
      const out = fromText(f.name, await f.text(), f.size)
      if (typeof out === 'string') setError(out)
      else load(out)
    } catch {
      setError('That file could not be read.')
    }
  }
  const drop = (e: DragEvent) => {
    e.preventDefault()
    setOver(false)
    void readFile(e.dataTransfer.files[0])
  }
  const go = (n: number) => {
    setDir(n > step ? 1 : -1)
    setStep(n)
    if (n === 1) setResolved(reduced ? match.length : 0)
    if (n === 3) {
      setBatchesDone(0)
      setFinished(false)
      setFailed(false)
      setAttempt((a) => a + 1)
    }
  }
  const reset = () => {
    setFile(null)
    setData([])
    setMatch([])
    setQueue([])
    setDir(-1)
    setStep(0)
  }

  // Mapping resolves one column at a time.
  useInterval(() => setResolved((n) => n + 1), step === 1 && resolved < match.length ? 160 : null)
  // Auto fix applies one cell every 90ms so the counts roll down in a cascade.
  useInterval(() => {
    const [key, ...rest] = queue
    if (!key) return
    const [ri, ci] = key.split(':').map(Number)
    const t = match[ci] && byId.get(match[ci].target)
    if (t?.fix) setData((d) => d.map((r, i) => (i === ri ? r.map((v, j) => (j === ci ? t.fix?.(v) ?? v : v)) : r)))
    setQueue(rest)
    if (!rest.length) setNote('Auto fix finished.')
  }, queue.length ? 90 : null)

  // Import in batches.
  useEffect(() => {
    if (step !== 3 || !attempt) return
    let cancelled = false
    let timer: number | undefined
    const run = async () => {
      const { goodRows: ids, data: rows, columns: cols, result: res, onImportBatch: send, onComplete: done, batchSize: size } = latest.current
      const per = Math.max(1, size)
      try {
        for (let i = 0; i * per < ids.length; i++) {
          const records = ids.slice(i * per, (i + 1) * per).map((ri) => Object.fromEntries(cols.map(({ ci, target }) => [target.id, rows[ri][ci].trim()])))
          if (send) await send(records)
          else await new Promise<void>((r) => (timer = window.setTimeout(r, duration.considered * 1000 * 2)))
          if (cancelled) return
          setBatchesDone(i + 1)
        }
        if (cancelled) return
        setFinished(true)
        setNote(`Import finished. ${res.created + res.updated} imported, ${res.skipped} skipped.`)
        done?.(res)
      } catch {
        if (!cancelled) {
          setFailed(true)
          setNote('Import failed. Try again.')
        }
      }
    }
    void run()
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [step, attempt])

  const [one, many] = noun
  const nounFor = (n: number) => (n === 1 ? one : many)
  const heading = [
    ['Upload a file', 'CSV with headers, up to 5,000 rows.'],
    ['Map columns', 'Match each column in your file to a field. Check anything under 90%.'],
    ['Review', 'Fix the highlighted cells, or skip those rows and import the rest.'],
    [finished ? 'Import complete' : 'Importing', finished ? `${result.created + result.updated} ${nounFor(result.created + result.updated)} imported.` : `Sending ${goodRows.length} ${nounFor(goodRows.length)} in batches of ${batchSize}.`],
  ][step]
  const canNext = step === 0 ? !!file : step === 1 ? missing.length === 0 : step === 2 ? goodRows.length > 0 : false
  const nextLabel = step === 0 ? 'Map columns' : step === 1 ? 'Review' : `Import ${goodRows.length} ${nounFor(goodRows.length)}`
  const slide = reduced ? 0 : 20 * dir
  const blurTo = reduced ? 'none' : 'blur(4px)'
  const shown = view === 'all' ? data.map((_, i) => i) : badRows

  return (
    <section className={cx(s.card, className)} aria-label="Import wizard">
      <ol className={s.stepper}>
        {stepsMeta.map((m, i) => {
          const Icon = m.icon
          const state = i < step ? 'done' : i === step ? 'current' : 'todo'
          const content = (
            <>
              <span className={cx(s.node, state !== 'todo' && s.nodeOn)}>{state === 'done' ? <Check size={14} aria-hidden /> : <Icon size={14} aria-hidden />}</span>
              <span className={cx(s.stepLabel, state === 'current' && s.stepCurrent)}>{m.label}</span>
            </>
          )
          return (
            <li key={m.label} className={s.stepItem} aria-current={state === 'current' ? 'step' : undefined}>
              {state === 'done' && step < 3 ? <button type="button" className={s.stepButton} onClick={() => go(i)}>{content}</button> : <span className={s.stepButton}>{content}</span>}
              {i < stepsMeta.length - 1 && (
                <span className={s.line} aria-hidden>
                  <motion.span className={s.lineFill} initial={false} animate={{ scaleX: i < step ? 1 : 0 }} transition={reduced ? { duration: 0 } : transitions.spring} />
                </span>
              )}
            </li>
          )
        })}
      </ol>

      <Height>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={step}
            className={s.step}
            initial={{ opacity: 0, x: slide, filter: blurTo }}
            animate={{ opacity: 1, x: 0, filter: reduced ? 'none' : 'blur(0px)' }}
            exit={{ opacity: 0, x: -slide / 2, filter: blurTo, transition: reduced ? { duration: 0 } : transitions.exit }}
            transition={reduced ? { duration: 0 } : transitions.enter}
          >
            <h2 className={s.title}>{heading[0]}</h2>
            <p className={s.sub}>{heading[1]}</p>

            {step === 0 && (
              <>
                <AnimatePresence mode="wait" initial={false}>
                  {file ? (
                    <motion.div key="file" className={s.fileCard} initial={reduced ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={reduced ? { duration: 0 } : transitions.enter}>
                      <div className={s.fileHead}>
                        <Table size={20} className={s.fileIcon} aria-hidden />
                        <div className={s.fileMeta}>
                          <span className={s.fileName}>{file.name}</span>
                          <span className={s.muted}>{file.rows.length} rows · {file.headers.length} columns · {size(file.bytes)}</span>
                        </div>
                        <button type="button" className={s.remove} aria-label={`Remove ${file.name}`} onClick={() => { setFile(null); setData([]) }}>
                          <X size={18} aria-hidden />
                        </button>
                      </div>
                      <div className={s.scroll} tabIndex={0} role="region" aria-label="File preview">
                        <table className={s.table}>
                          <thead><tr>{file.headers.map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
                          <tbody>
                            {file.rows.slice(0, 5).map((r, ri) => <tr key={ri}>{r.map((v, ci) => <td key={ci}>{v}</td>)}</tr>)}
                          </tbody>
                        </table>
                      </div>
                      <p className={s.foot}>Showing {Math.min(5, file.rows.length)} of {file.rows.length} rows</p>
                    </motion.div>
                  ) : (
                    <motion.label
                      key="drop"
                      className={cx(s.drop, over && s.dropOver)}
                      onDragOver={(e) => { e.preventDefault(); setOver(true) }}
                      onDragLeave={() => setOver(false)}
                      onDrop={drop}
                      exit={{ opacity: 0 }}
                      transition={reduced ? { duration: 0 } : transitions.exit}
                    >
                      <input type="file" accept=".csv,text/csv" className={s.input} aria-describedby={`${uid}-hint`} onChange={(e) => { void readFile(e.target.files?.[0]); e.target.value = '' }} />
                      <Upload size={20} className={s.dropIcon} aria-hidden />
                      <span className={s.dropTitle}>Drop a CSV file here</span>
                      <span className={s.muted} id={`${uid}-hint`}>or <span className={s.choose}>choose a file</span></span>
                    </motion.label>
                  )}
                </AnimatePresence>
                {error && <p className={s.error} role="alert">{error}</p>}
                <div className={s.footer}>
                  {!file && <Button variant="secondary" onClick={() => load(sampleFile())}><Table size={16} aria-hidden /> Use sample file</Button>}
                  <span className={s.grow} />
                  <Button disabled={!canNext} onClick={() => go(1)}>{nextLabel} <ArrowRight size={16} aria-hidden /></Button>
                </div>
              </>
            )}

            {step === 1 && file && (
              <>
                <ul className={s.maps}>
                  {file.headers.map((h, ci) => {
                    const m = match[ci]
                    const ready = ci < resolved
                    const sample = file.rows.find((r) => r[ci]?.trim())?.[ci] ?? ''
                    return (
                      <li key={ci} className={s.mapRow}>
                        <div className={s.mapSource}>
                          <span className={s.mapName}>{h}</span>
                          <span className={s.muted}>{sample}</span>
                        </div>
                        <ArrowRight size={14} className={s.arrow} aria-hidden />
                        <div className={s.mapSelect}>
                          <Select
                            label={`Field for ${h}`}
                            value={ready ? m.target : 'skip'}
                            disabled={!ready}
                            onValueChange={(v) => setMatch(match.map((x, j) => (j === ci ? { target: v, confidence: v === 'skip' ? 0 : 100, how: v === 'skip' ? 'Not imported' : 'Set by you' } : x)))}
                            options={[{ value: 'skip', label: 'Do not import' }, ...targets.map((t) => ({ value: t.id, label: t.label, disabled: match.some((x, j) => j !== ci && x.target === t.id) }))]}
                          />
                        </div>
                        <div className={s.conf}>
                          <span className={s.meter} aria-hidden>
                            <motion.span className={cx(s.meterFill, m.confidence < 90 && s.meterLow)} initial={false} animate={{ scaleX: ready ? m.confidence / 100 : 0 }} transition={reduced ? { duration: 0 } : transitions.spring} />
                          </span>
                          <span className={s.confText}>{ready ? (m.confidence ? `${m.confidence}%` : 'No match') : 'Matching'}</span>
                        </div>
                      </li>
                    )
                  })}
                </ul>
                <p className={s.hint} role="status">{missing.length ? `Map a column to ${missing.map((t) => t.label.toLowerCase()).join(' and ')} to continue.` : ''}</p>
                <div className={s.footer}>
                  <Button variant="secondary" onClick={() => go(0)}><ArrowLeft size={16} aria-hidden /> Back</Button>
                  <span className={s.grow} />
                  <Button disabled={!canNext} onClick={() => go(2)}>{nextLabel} <ArrowRight size={16} aria-hidden /></Button>
                </div>
              </>
            )}

            {step === 2 && (
              <>
                <div className={s.stats}>
                  <span className={s.stat}><strong className={cx(s.statNum, issues.size > 0 && s.danger)}><InlineCounter value={issues.size} /></strong> {issues.size === 1 ? 'issue' : 'issues'}</span>
                  <span className={s.stat}><strong className={s.statNum}><InlineCounter value={goodRows.length} /></strong> ready</span>
                  <span className={s.stat}><strong className={s.statNum}><InlineCounter value={badRows.length} /></strong> to skip</span>
                  <span className={s.grow} />
                  <Button size="sm" variant="secondary" disabled={!fixable.length || queue.length > 0} onClick={() => { setQueue(fixable); setNote(`Fixing ${fixable.length} cells.`) }}>
                    Auto fix {fixable.length || ''}
                  </Button>
                </div>
                <SegmentedControl label="Rows to show" value={view} onValueChange={setView} options={[{ value: 'issues', label: `Issues (${badRows.length})` }, { value: 'all', label: `All rows (${data.length})` }]} />
                <div className={s.scroll} tabIndex={0} role="region" aria-label="Rows to review">
                  <table className={s.table}>
                    <thead><tr><th className={s.rowNo}>Row</th>{columns.map(({ ci, target }) => <th key={ci}>{target.label}</th>)}</tr></thead>
                    <tbody>
                      <AnimatePresence initial={false}>
                        {shown.map((ri) => (
                          <motion.tr
                            key={ri}
                            layout={!reduced}
                            className={s.tr}
                            exit={reduced ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, x: 24, backgroundColor: 'color-mix(in oklab, var(--success) 18%, transparent)', transition: { duration: duration.considered } }}
                            transition={reduced ? { duration: 0 } : transitions.spring}
                          >
                            <td className={s.rowNo}>{ri + 1}</td>
                            {columns.map(({ ci, target }) => (
                              <td key={ci}>
                                <Cell
                                  value={data[ri][ci] ?? ''}
                                  message={issues.get(`${ri}:${ci}`) ?? null}
                                  label={`${target.label}, row ${ri + 1}`}
                                  onSave={(v) => setData((d) => d.map((r, i) => (i === ri ? r.map((x, j) => (j === ci ? v : x)) : r)))}
                                />
                              </td>
                            ))}
                          </motion.tr>
                        ))}
                      </AnimatePresence>
                    </tbody>
                  </table>
                  {shown.length === 0 && <p className={s.clear}><Check size={16} aria-hidden /> No issues. Every row is ready.</p>}
                </div>
                <p className={s.hint}>Rows with unresolved issues are skipped. {updated > 0 && `${updated} ${nounFor(updated)} already exist and will be updated.`}</p>
                <div className={s.footer}>
                  <Button variant="secondary" onClick={() => go(1)}><ArrowLeft size={16} aria-hidden /> Back</Button>
                  <span className={s.grow} />
                  <Button disabled={!canNext} onClick={() => go(3)}>{nextLabel} <ArrowRight size={16} aria-hidden /></Button>
                </div>
              </>
            )}

            {step === 3 && (
              <>
                <Progress value={batches ? Math.round((batchesDone / batches) * 100) : 100} label="Importing" showValue />
                <p className={s.hint}>Batch {Math.min(batchesDone + (finished ? 0 : 1), batches)} of {batches}</p>
                {failed && <p className={s.error} role="alert">The import stopped. Rows already sent are kept.</p>}
                <dl className={s.summary}>
                  {[
                    ['Created', result.created],
                    ['Updated', result.updated],
                    ['Skipped', result.skipped],
                  ].map(([label, n]) => (
                    <div key={label as string} className={s.summaryItem}>
                      <dt className={s.muted}>{label}</dt>
                      <dd className={s.summaryNum}><InlineCounter value={finished ? (n as number) : 0} /></dd>
                    </div>
                  ))}
                </dl>
                <div className={s.footer}>
                  <span className={s.grow} />
                  {failed && <Button onClick={() => { setFailed(false); setBatchesDone(0); setAttempt((a) => a + 1) }}>Try again</Button>}
                  {finished && <Button variant="secondary" onClick={reset}>Import another file</Button>}
                </div>
              </>
            )}
          </motion.div>
        </AnimatePresence>
      </Height>
      <p className={s.sr} role="status" aria-live="polite">{note}</p>
    </section>
  )
}

export default ImportWizard
