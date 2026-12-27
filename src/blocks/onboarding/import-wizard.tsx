'use client'
import { useEffect, useId, useMemo, useRef, useState, type DragEvent, type KeyboardEvent, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowLeft, ArrowRight, Check, Table, Upload, X } from 'lucide-react'
import { Button } from '../../components/actions/button/button'
import { InlineCounter } from '../../components/kit/kit'
import { Progress } from '../../components/feedback/progress/progress'
import { Select } from '../../components/inputs/select/select'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { transitions } from '../../design-system/motion/presets'
import { iconSize, duration } from '../../design-system/tokens/tokens'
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
  /** Member fields a sheet column can be matched to, each with header names, a check and an optional safe fix. */
  targets?: ImportTarget[]
  /** Emails already on the register. Rows that match count as updates in the summary. */
  existingEmails?: Set<string>
  /** Sends one batch of records. Defaults to a simulated send. */
  onImportBatch?: (records: ImportRecord[]) => void | Promise<void>
  /** Called once every batch is sent. */
  onComplete?: (result: ImportResult) => void
  /** Rows per batch. */
  batchSize?: number
  /** Singular and plural names used in the wording. */
  noun?: [string, string]
  /** Extra class on the root. */
  className?: string
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const norm = (v: string) => v.toLowerCase().replace(/[^a-z0-9]/g, '')

export const contactTargets: ImportTarget[] = [
  {
    id: 'name',
    label: 'Member name',
    exact: ['name', 'member name', 'full name'],
    synonyms: ['borrower', 'member', 'person'],
    required: true,
    validate: (v) => (v.trim() ? null : 'The name is missing'),
    fix: (v) => v.trim().replace(/\s+/g, ' '),
  },
  {
    id: 'email',
    label: 'Email',
    exact: ['email'],
    synonyms: ['e-mail', 'e-mail address', 'email address', 'mail'],
    required: true,
    validate: (v) => (EMAIL.test(v) ? null : 'This is not a usable email address'),
    fix: (v) => v.replace(/\s/g, '').replace(/@+/g, '@').toLowerCase(),
    sniff: (v) => v.includes('@'),
  },
  { id: 'district', label: 'District', exact: ['district', 'neighbourhood'], synonyms: ['area', 'ward', 'quarter', 'borough'] },
  { id: 'craft', label: 'Main craft', exact: ['craft', 'trade'], synonyms: ['speciality', 'specialty', 'occupation', 'skill'] },
  {
    id: 'phone',
    label: 'Phone',
    exact: ['phone'],
    synonyms: ['mobile', 'tel', 'telephone', 'cell'],
    validate: (v) => (!v.trim() || v.replace(/\D/g, '').length >= 7 ? null : 'The number has too few digits'),
    fix: (v) => v.replace(/[^\d+ ]/g, '').trim(),
    sniff: (v) => /^\+?[\d\s()-]{7,}$/.test(v),
  },
]

const sampleHeaders = ['Borrower', 'Reach them at', 'District', 'Craft', 'Mobile', 'Card no.', 'Joined', 'Deposit']
const sampleData: string[][] = [
  ['Ottilie Brandt', 'ottilie@marrowlane.example', 'Canal Row', 'Carpenter', '+44 161 555 0141', 'T-0412', '2026-02-03', 'Paid'],
  ['Kofi Adjei', 'kofi.adjei@kilnhill.example', 'Kiln Hill', 'Bike mechanic', '+44 161 555 0142', 'T-0413', '2026-02-05', 'Paid'],
  ['Wilhelmina Rao', 'wilhelmina@@saltmarket.example', 'Saltmarket', 'Gardener', '+44 161 555 0143', 'T-0414', '2026-02-09', 'Paid'],
  ['Tarek Nilsson', 't.nilsson@oldtannery.example', 'Old Tannery', 'Tiler', '+44 161 555 0144', 'T-0415', '2026-02-12', 'Waived'],
  ['Inés Okafor', 'ines@marrowlane.example', 'Canal Row', 'Upholsterer', '+44 161 555 0145', 'T-0416', '2026-02-14', 'Paid'],
  ['Bram Castellano', 'bram@kilnhill.example', 'Kiln Hill', 'Plumber', '+44 161 555 0146', 'T-0417', '2026-02-18', 'Paid'],
  ['Sunniva Hart', 'sunniva@harboursteps.example', 'Harbour Steps', 'Potter', '+44 161 555 0147', 'T-0418', '2026-02-21', 'Paid'],
  ['Dmitri Quaye', 'dmitri.quaye-at-saltmarket.example', 'Saltmarket', 'Welder', '+44 161 555 0148', 'T-0419', '2026-02-25', 'Paid'],
  ['Lucía Vandermeer', 'lucia@oldtannery.example', 'Old Tannery', 'Weaver', '+44 161 555 0149', 'T-0420', '2026-03-01', 'Waived'],
  ['Hakon Abara', 'hakon@harboursteps.example', 'Harbour Steps', 'Boat builder', '+44 161 555 0150', 'T-0421', '2026-03-04', 'Paid'],
  ['', 'perpetua@canalrow.example', 'Canal Row', 'Locksmith', '+44 161 555 0151', 'T-0422', '2026-03-08', 'Paid'],
  ['Yusuf Lindgren', 'yusuf@kilnhill.example', 'Kiln Hill', 'Joiner', '+44 161 555 0152', 'T-0423', '2026-03-11', 'Paid'],
  ['Marisol Teague', 'marisol@saltmarket.example', 'Saltmarket', 'Roofer', '+44 161 555 0153', 'T-0424', '2026-03-15', 'Paid'],
  ['Anselm Dube', ' anselm@oldtannery.example ', 'Old Tannery', 'Stonemason', '+44 161 555 0154', 'T-0425', '2026-03-19', 'Paid'],
  ['Greta Oyelaran', 'greta@harboursteps.example', 'Harbour Steps', 'Sailmaker', '+44 161 555 0155', 'T-0426', '2026-03-22', 'Waived'],
  ['Pavel Moretti', 'pavel@canalrow.example', 'Canal Row', 'Electrician', '+44 161 555 0156', 'T-0427', '2026-03-26', 'Paid'],
  ['Zainab Holloway', 'zainab@kilnhill.example', 'Kiln Hill', 'Beekeeper', '555', 'T-0428', '2026-03-30', 'Paid'],
  ['Cormac Ibarra', 'cormac@saltmarket.example', 'Saltmarket', 'Glazier', '+44 161 555 0158', 'T-0429', '2026-04-02', 'Paid'],
  ['Freya Mbeki', 'freya@oldtannery.example', 'Old Tannery', 'Cobbler', '+44 161 555 0159', 'T-0430', '2026-04-06', 'Paid'],
  ['Oskar Pellegrini', 'oskar.pellegrini@', 'Harbour Steps', 'Rigger', '+44 161 555 0160', 'T-0431', '2026-04-09', 'Paid'],
  ['Nadia Thorvald', 'nadia@canalrow.example', 'Canal Row', 'Furniture restorer', '+44 161 555 0161', 'T-0432', '2026-04-13', 'Paid'],
  ['Emeka Salonen', 'emeka@kilnhill.example', 'Kiln Hill', 'Blacksmith', '+44 161 555 0162', 'T-0433', '2026-04-17', 'Paid'],
]
const sampleExisting = new Set(['kofi.adjei@kilnhill.example', 'bram@kilnhill.example', 'lucia@oldtannery.example', 'greta@harboursteps.example'])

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
  if (table.length < 2) return 'This sheet has a header row but no members under it.'
  if (table.length - 1 > MAX_ROWS) return `This sheet has more than ${MAX_ROWS.toLocaleString('en-US')} rows. Split it and try again.`
  const width = table[0].length
  return { name, bytes, headers: table[0].map((h) => h.trim()), rows: table.slice(1).map((r) => Array.from({ length: width }, (_, i) => r[i] ?? '')) }
}
const sampleFile = (): Loaded => fromText('spring-signups.csv', sampleCsv, new TextEncoder().encode(sampleCsv).length) as Loaded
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
      if (t.exact.some((n) => norm(n) === key)) [c, how] = [100, 'Same header']
      else if (t.synonyms.some((n) => norm(n) === key)) [c, how] = [92, 'Close header']
      else if (t.sniff && values.length && values.filter((v) => t.sniff?.(v)).length / values.length >= 0.7) [c, how] = [70, 'Values look like ' + t.label.toLowerCase()]
      if (c > best.confidence) best = { target: t.id, confidence: c, how }
    }
    if (best.target !== 'skip') used.add(best.target)
    return best
  })
}

const stepNames = ['Pick a sheet', 'Match columns', 'Check rows', 'Import']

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
    <motion.div className={s.height} initial={false} animate={{ height: h ?? 'auto' }} transition={reduced ? transitions.instant : transitions.collapse}>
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
        onBlur={() => setEditing(false) /* leaving the field drops the edit, so keyboard focus stays predictable */}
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

/** A sign-up sheet import for the lending library: pick a CSV, match its columns to member fields, correct flagged cells, then send the members in batches. */
export function ImportWizard({
  targets = contactTargets,
  existingEmails = sampleExisting,
  onImportBatch,
  onComplete,
  batchSize = 5,
  noun = ['member', 'members'],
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
    setNote(`${loaded.name} is ready, ${loaded.rows.length} rows.`)
  }
  const readFile = async (f: File | undefined) => {
    if (!f) return
    if (!/\.csv$/i.test(f.name) && !f.type.includes('csv') && !f.type.startsWith('text/')) return setError('Only CSV sheets can be imported. Export the sheet as CSV first.')
    try {
      const out = fromText(f.name, await f.text(), f.size)
      if (typeof out === 'string') setError(out)
      else load(out)
    } catch {
      setError('The sheet could not be opened. Check the file and try again.')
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

  // Columns are matched one at a time.
  useInterval(() => setResolved((n) => n + 1), step === 1 && resolved < match.length ? 160 : null)
  // Auto fix corrects one cell at a time so the counts step down in a cascade.
  useInterval(() => {
    const [key, ...rest] = queue
    if (!key) return
    const [ri, ci] = key.split(':').map(Number)
    const t = match[ci] && byId.get(match[ci].target)
    if (t?.fix) setData((d) => d.map((r, i) => (i === ri ? r.map((v, j) => (j === ci ? t.fix?.(v) ?? v : v)) : r)))
    setQueue(rest)
    if (!rest.length) setNote('Auto fix is done.')
  }, queue.length ? 90 : null)

  // Send the members in batches.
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
        setNote(`The import is done. ${res.created + res.updated} added or updated, ${res.skipped} left out.`)
        done?.(res)
      } catch {
        if (!cancelled) {
          setFailed(true)
          setNote('The import stopped. You can try again.')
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
    ['Pick a sign-up sheet', 'Use a CSV with a header row and up to 5,000 rows.'],
    ['Match columns', 'Pair each column in the sheet with a member field. Look twice at any match below 90%.'],
    ['Check rows', 'Correct the highlighted cells, or leave those rows out and import the rest.'],
    [finished ? 'Import finished' : 'Importing', finished ? `${result.created + result.updated} ${nounFor(result.created + result.updated)} added or updated.` : `Sending ${goodRows.length} ${nounFor(goodRows.length)} in batches of ${batchSize}.`],
  ][step]
  const canNext = step === 0 ? !!file : step === 1 ? missing.length === 0 : step === 2 ? goodRows.length > 0 : false
  const nextLabel = step === 0 ? 'Match columns' : step === 1 ? 'Check rows' : `Import ${goodRows.length} ${nounFor(goodRows.length)}`
  const slide = reduced ? 0 : 20 * dir
  const blurTo = reduced ? 'none' : 'blur(4px)'
  const shown = view === 'all' ? data.map((_, i) => i) : badRows
  const total = data.length

  const forward = step < 3 && (
    <Button size="sm" disabled={!canNext} onClick={() => go(step + 1)}>
      {nextLabel} <ArrowRight size={iconSize.md} aria-hidden />
    </Button>
  )

  return (
    <section data-house="" className={cx(s.root, className)} aria-label="Sign-up sheet import">
      <header className={s.head}>
        <motion.h2 key={step} className={s.title} initial={reduced ? false : { opacity: 0, x: slide / 2 }} animate={{ opacity: 1, x: 0 }} transition={reduced ? transitions.instant : transitions.enter}>
          {heading[0]}
        </motion.h2>
        <div className={s.actions}>
          {(step === 1 || step === 2) && (
            <Button size="sm" variant="secondary" onClick={() => go(step - 1)}>
              <ArrowLeft size={iconSize.md} aria-hidden /> Back
            </Button>
          )}
          {forward}
          {step === 3 && failed && (
            <Button
              size="sm"
              onClick={() => {
                setFailed(false)
                setBatchesDone(0)
                setAttempt((a) => a + 1)
              }}
            >
              Try again
            </Button>
          )}
          {step === 3 && finished && (
            <Button size="sm" variant="secondary" onClick={reset}>
              Import another sheet
            </Button>
          )}
        </div>
      </header>

      <div className={s.body}>
        <aside className={s.margin}>
          <p className={s.compact}>
            <span>Part {step + 1} of {stepNames.length}: {stepNames[step]}</span>
            <span className={s.compactTrack} aria-hidden>
              <motion.span className={s.compactFill} initial={false} animate={{ scaleX: (step + 1) / stepNames.length }} transition={reduced ? transitions.instant : transitions.spring} />
            </span>
          </p>
          <nav className={s.index} aria-label="Stages of the import">
            <ol className={s.steps}>
              {stepNames.map((label, i) => {
                const state = i < step ? 'done' : i === step ? 'current' : 'todo'
                return (
                  <li key={label} className={s.stepItem} aria-current={state === 'current' ? 'step' : undefined}>
                    <span className={s.rail} aria-hidden>
                      <span className={cx(s.node, state !== 'todo' && s.nodeOn)}>{state === 'done' ? <Check size={iconSize.xs} /> : i + 1}</span>
                      {i < stepNames.length - 1 && (
                        <span className={s.line}>
                          <motion.span className={s.lineFill} initial={false} animate={{ scaleY: i < step ? 1 : 0 }} transition={reduced ? transitions.instant : transitions.spring} />
                        </span>
                      )}
                    </span>
                    {state === 'done' && step < 3 ? (
                      <button type="button" className={s.stepButton} onClick={() => go(i)}>{label}</button>
                    ) : (
                      <span className={cx(s.stepText, state === 'current' && s.stepCurrent)}>{label}</span>
                    )}
                  </li>
                )
              })}
            </ol>
          </nav>
          {step === 2 && (
            <dl className={s.tally}>
              <div className={s.tallyRow}>
                <dt>Flagged cells</dt>
                <dd className={cx(issues.size > 0 && s.danger)}><InlineCounter value={issues.size} /></dd>
              </div>
              <div className={s.tallyRow}>
                <dt>Ready rows</dt>
                <dd><InlineCounter value={goodRows.length} /></dd>
              </div>
              <div className={s.tallyRow}>
                <dt>Rows left out</dt>
                <dd><InlineCounter value={badRows.length} /></dd>
              </div>
            </dl>
          )}
        </aside>

        <div className={s.main}>
          <Height>
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={step}
                className={s.step}
                initial={{ opacity: 0, x: slide, filter: blurTo }}
                animate={{ opacity: 1, x: 0, filter: reduced ? 'none' : 'blur(0px)' }}
                exit={{ opacity: 0, x: -slide / 2, filter: blurTo, transition: reduced ? transitions.instant : transitions.exit }}
                transition={reduced ? transitions.instant : transitions.enter}
              >
                <p className={s.sub}>{heading[1]}</p>

                {step === 0 && (
                  <>
                    <AnimatePresence mode="wait" initial={false}>
                      {file ? (
                        <motion.div key="file" className={s.file} initial={reduced ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={reduced ? transitions.instant : transitions.enter}>
                          <div className={s.fileHead}>
                            <Table size={iconSize.lg} className={s.fileIcon} aria-hidden />
                            <div className={s.fileMeta}>
                              <span className={s.fileName}>{file.name}</span>
                              <span className={s.muted}>{file.rows.length} rows, {file.headers.length} columns, {size(file.bytes)}</span>
                            </div>
                            <button
                              type="button"
                              className={s.remove}
                              aria-label={`Remove ${file.name}`}
                              onClick={() => {
                                setFile(null)
                                setData([])
                              }}
                            >
                              <X size={iconSize.md} aria-hidden />
                            </button>
                          </div>
                          <div className={s.scroll} tabIndex={0} role="region" aria-label="First rows of the sheet">
                            <table className={s.table}>
                              <thead><tr>{file.headers.map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
                              <tbody>
                                {file.rows.slice(0, 5).map((r, ri) => <tr key={ri}>{r.map((v, ci) => <td key={ci}>{v}</td>)}</tr>)}
                              </tbody>
                            </table>
                          </div>
                          <p className={s.foot}>Showing the first {Math.min(5, file.rows.length)} of {file.rows.length} rows</p>
                        </motion.div>
                      ) : (
                        <motion.label
                          key="drop"
                          className={cx(s.drop, over && s.dropOver)}
                          onDragOver={(e) => {
                            e.preventDefault()
                            setOver(true)
                          }}
                          onDragLeave={() => setOver(false)}
                          onDrop={drop}
                          exit={{ opacity: 0 }}
                          transition={reduced ? transitions.instant : transitions.exit}
                        >
                          <input
                            type="file"
                            accept=".csv,text/csv"
                            className={s.input}
                            aria-describedby={`${uid}-hint`}
                            onChange={(e) => {
                              void readFile(e.target.files?.[0])
                              e.target.value = ''
                            }}
                          />
                          <Upload size={iconSize.lg} className={s.dropIcon} aria-hidden />
                          <span className={s.dropText}>
                            <span className={s.dropTitle}>Drop the sign-up sheet here</span>
                            <span className={s.muted} id={`${uid}-hint`}>or <span className={s.choose}>browse for a CSV file</span></span>
                          </span>
                        </motion.label>
                      )}
                    </AnimatePresence>
                    {error && <p className={s.error} role="alert">{error}</p>}
                    {!file && (
                      <div className={s.sampleRow}>
                        <Button variant="secondary" size="sm" onClick={() => load(sampleFile())}>
                          <Table size={iconSize.md} aria-hidden /> Use the sample sheet
                        </Button>
                        <span className={s.muted}>Sample members are made up.</span>
                      </div>
                    )}
                  </>
                )}

                {step === 1 && file && (
                  <>
                    <div className={s.ledgerHead} aria-hidden>
                      <span>Sheet column</span>
                      <span>Member field</span>
                      <span>Match</span>
                    </div>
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
                            <div className={s.mapSelect}>
                              <Select
                                label={`Field for ${h}`}
                                value={ready ? m.target : 'skip'}
                                disabled={!ready}
                                onValueChange={(v) => setMatch(match.map((x, j) => (j === ci ? { target: v, confidence: v === 'skip' ? 0 : 100, how: v === 'skip' ? 'Left out' : 'Chosen by you' } : x)))}
                                options={[{ value: 'skip', label: 'Leave out' }, ...targets.map((t) => ({ value: t.id, label: t.label, disabled: match.some((x, j) => j !== ci && x.target === t.id) }))]}
                              />
                            </div>
                            <div className={s.conf}>
                              <span className={s.confText}>{ready ? (m.confidence ? `${m.confidence}%, ${m.how.toLowerCase()}` : 'No match') : 'Matching'}</span>
                              <span className={s.meter} aria-hidden>
                                <motion.span className={cx(s.meterFill, m.confidence < 90 && s.meterLow)} initial={false} animate={{ scaleX: ready ? m.confidence / 100 : 0 }} transition={reduced ? transitions.instant : transitions.spring} />
                              </span>
                            </div>
                          </li>
                        )
                      })}
                    </ul>
                    <p className={s.hint} role="status">{missing.length ? `Match a column to ${missing.map((t) => t.label.toLowerCase()).join(' and ')} before you continue.` : ''}</p>
                  </>
                )}

                {step === 2 && (
                  <>
                    <div className={s.reviewBar}>
                      <SegmentedControl label="Rows to show" value={view} onValueChange={setView} options={[{ value: 'issues', label: `Flagged (${badRows.length})` }, { value: 'all', label: `All rows (${total})` }]} />
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={!fixable.length || queue.length > 0}
                        onClick={() => {
                          setQueue(fixable)
                          setNote(`Correcting ${fixable.length} cells.`)
                        }}
                      >
                        Auto fix {fixable.length || ''}
                      </Button>
                    </div>
                    <div className={s.scroll} tabIndex={0} role="region" aria-label="Rows to check">
                      <table className={s.table}>
                        <thead><tr><th className={s.rowNo}>Row</th>{columns.map(({ ci, target }) => <th key={ci}>{target.label}</th>)}</tr></thead>
                        <tbody>
                          <AnimatePresence initial={false}>
                            {shown.map((ri) => (
                              <motion.tr
                                key={ri}
                                layout={!reduced}
                                className={s.tr}
                                exit={reduced ? { opacity: 0, transition: transitions.instant } : { opacity: 0, x: 24, transition: { duration: duration.considered } }}
                                transition={reduced ? transitions.instant : transitions.spring}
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
                      {shown.length === 0 && <p className={s.clear}><Check size={iconSize.md} aria-hidden /> Nothing is flagged. Every row can go in.</p>}
                    </div>
                    <p className={s.hint}>Flagged rows stay out of the import. {updated > 0 && `${updated} ${nounFor(updated)} already on the register will be updated.`}</p>
                  </>
                )}

                {step === 3 && (
                  <>
                    <Progress value={batches ? Math.round((batchesDone / batches) * 100) : 100} label="Sending" showValue />
                    <p className={s.hint}>Batch {Math.min(batchesDone + (finished ? 0 : 1), batches)} of {batches}</p>
                    {failed && <p className={s.error} role="alert">The import stopped part way. Members already sent are kept.</p>}
                    <dl className={s.summary}>
                      {(
                        [
                          ['Added', result.created],
                          ['Updated', result.updated],
                          ['Left out', result.skipped],
                        ] as const
                      ).map(([label, n]) => (
                        <div key={label} className={s.summaryRow}>
                          <dt>{label}</dt>
                          <dd className={s.summaryNum}><InlineCounter value={finished ? n : 0} /></dd>
                          <span className={s.summaryTrack} aria-hidden>
                            <motion.span className={s.summaryFill} initial={false} animate={{ scaleX: finished && total ? n / total : 0 }} transition={reduced ? transitions.instant : transitions.spring} />
                          </span>
                        </div>
                      ))}
                    </dl>
                  </>
                )}
              </motion.div>
            </AnimatePresence>
          </Height>
        </div>
      </div>
      <p className={s.sr} role="status" aria-live="polite">{note}</p>
    </section>
  )
}

export default ImportWizard
