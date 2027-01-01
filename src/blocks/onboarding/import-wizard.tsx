'use client'
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { AlertCircle, ArrowLeft, ArrowRight, Check, Columns3, Download, FileSpreadsheet, ListChecks, Upload, WandSparkles, X } from 'lucide-react'
import { Button } from '../../components/actions/button/button'
import { InlineCounter } from '../../components/kit/kit'
import { Progress } from '../../components/feedback/progress/progress'
import { Select } from '../../components/inputs/select/select'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { collapse, defocus, draw, success, transitions } from '../../design-system/motion/presets'
import { blur, iconSize, duration, distance } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useInterval } from '../../hooks/use-timers'
import { cx } from '../../utilities/cx'
import s from './import-wizard.module.css'
import { FileDropzone } from '../../components/inputs/file-dropzone/file-dropzone'
import { Stepper } from '../../components/feedback/stepper/stepper'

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
  /** Contact fields a file column can be matched to, each with header names, a check and an optional safe fix. */
  targets?: ImportTarget[]
  /** Emails already saved. Rows that match count as updates in the summary. */
  existingEmails?: Set<string>
  /** Sends one batch of records. Defaults to a simulated send. */
  onImportBatch?: (records: ImportRecord[]) => void | Promise<void>
  /** Called once every batch is sent. */
  onComplete?: (result: ImportResult) => void
  /** Rows per batch. */
  batchSize?: number
  /** Singular and plural names used in the wording. */
  noun?: [string, string]
  /** File loaded by "Use sample file". */
  sample?: { name: string; text: string }
  /** Extra class on the root. */
  className?: string
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const norm = (v: string) => v.toLowerCase().replace(/[^a-z0-9]/g, '')

export const contactTargets: ImportTarget[] = [
  {
    id: 'name',
    label: 'Full name',
    exact: ['name', 'full name'],
    synonyms: ['contact', 'contact name', 'person'],
    required: true,
    validate: (v) => (v.trim() ? null : 'Name is missing'),
    fix: (v) => v.trim().replace(/\s+/g, ' '),
  },
  {
    id: 'email',
    label: 'Email',
    exact: ['email'],
    synonyms: ['e-mail', 'work e-mail', 'work email', 'email address', 'mail'],
    required: true,
    validate: (v) => {
      if (!EMAIL.test(v.trim()) || v.includes('@@')) return 'Not a valid email'
      return v === v.trim().toLowerCase() ? null : 'Has spaces or capitals'
    },
    fix: (v) => v.replace(/\s/g, '').replace(/@+/g, '@').toLowerCase(),
    sniff: (v) => v.includes('@'),
  },
  { id: 'company', label: 'Company', exact: ['company'], synonyms: ['organisation', 'organization', 'org', 'account'] },
  { id: 'title', label: 'Job title', exact: ['job title'], synonyms: ['title', 'role', 'position'] },
  {
    id: 'phone',
    label: 'Phone',
    exact: ['phone'],
    synonyms: ['mobile', 'tel', 'telephone', 'cell'],
    validate: (v) => {
      if (!v.trim()) return null
      if (v.replace(/\D/g, '').length < 7) return 'Too few digits'
      return /^[\d+ ()-]+$/.test(v) ? null : 'Has letters or symbols'
    },
    fix: (v) => v.replace(/[^\d+ ()-]/g, '').trim(),
    sniff: (v) => /^\+[\d\s()-]{7,}$/.test(v),
  },
]

const sampleHeaders = ['Name', 'Work e-mail', 'Organisation', 'Title', 'Contact number', 'Account owner', 'Created', 'Plan']
const sampleData: string[][] = (
  [
    ['Amara Osei', 'amara@copperline.example', 'Copperline', 'Product lead', '+44 20 7946 0101'],
    ['Jonas Weber', 'jonas.weber@halden.example', 'Halden Labs', 'Platform engineer', '+49 30 5550 1102'],
    ['Priya Nair', 'priya.nair@@meridian.example', 'Meridian Health', 'Operations manager', '+44 20 7946 0103'],
    ['Luis Ortega', 'luis@vantage.example', 'Vantage Studio', 'Designer', '+34 91 555 0104'],
    ['Hana Suzuki', 'hana@relaysys.example', 'Relay Systems', 'Data analyst', '+81 3 5550 0105'],
    ['Tom Becker', ' Tom.Becker@Oakfield.example', 'Oakfield', 'Finance lead', '+1 415 555 0106'],
    ['Nia Clarke', 'nia@copperline.example', 'Copperline', 'Support lead', '+44 20 7946 0107'],
    ['', 'r.haddad@halden.example', 'Halden Labs', 'Engineer', '+49 30 5550 1108'],
    ['Sofia Lindqvist', 'sofia@northbeam.example', 'Northbeam', 'Marketing manager', '+46 8 555 0109'],
    ['Daniel Mensah', 'daniel@meridian.example', 'Meridian Health', 'Security engineer', 'tel: +44 20 7946 0110'],
    ['Elena Petrova', 'elena@vantage.example', 'Vantage Studio', 'Art director', '+1 415 555 0111'],
    ['Marcus Hill', 'marcus@relaysys.example', 'Relay Systems', 'Account executive', '555'],
    ['Aisha Karim', 'aisha@oakfield.example', 'Oakfield', 'Controller', '+1 415 555 0113'],
    ['Ben Sorensen', 'ben.sorensen at northbeam.example', 'Northbeam', 'Developer', '+45 33 55 01 14'],
    ['Chloe Martin', 'chloe@copperline.example', 'Copperline', 'Product designer', '+33 1 55 50 01 15'],
    ['Ravi Shah', 'Ravi.Shah@halden.example', 'Halden Labs', 'Engineering manager', '+49 30 5550 1116'],
    ['Grace Lin', 'grace@meridian.example', 'Meridian Health', 'Clinical lead', '+44 20 7946 0117'],
    ['Owen Price', 'owen@', 'Vantage Studio', 'Producer', '+1 415 555 0118'],
    ['Ines Costa', 'ines@relaysys.example', 'Relay Systems', 'Solutions architect', '+351 21 555 0119'],
    ['Felix Braun', 'felix@oakfield.example', 'Oakfield', 'Analyst', '+49 30 5550 1120'],
    ['Maya Cohen', 'maya@northbeam.example', 'Northbeam', 'Founder', '+972 3 555 0121'],
    ['Peter Novak', 'peter@copperline.example', 'Copperline', 'Recruiter', '+420 2 5550 0122'],
  ] as string[][]
).map((row, i) => [...row, ['R. Iyer', 'M. Alvarez', 'K. Boateng'][i % 3], `2026-03-${String(i + 2).padStart(2, '0')}`, ['Team', 'Business', 'Starter'][i % 3]])
const sampleExisting = new Set(['jonas.weber@halden.example', 'nia@copperline.example', 'aisha@oakfield.example', 'maya@northbeam.example'])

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

const defaultSample = { name: 'contacts-march.csv', text: sampleCsv }

interface Loaded {
  name: string
  bytes: number
  headers: string[]
  rows: string[][]
}
const MAX_ROWS = 5000
const fromText = (name: string, text: string, bytes: number): Loaded | string => {
  const table = parseCsv(text)
  if (table.length < 2) return 'This file has a header row but no rows under it.'
  if (table.length - 1 > MAX_ROWS) return `This file has more than ${MAX_ROWS.toLocaleString('en-US')} rows. Split it and try again.`
  const width = table[0].length
  return { name, bytes, headers: table[0].map((h) => h.trim()), rows: table.slice(1).map((r) => Array.from({ length: width }, (_, i) => r[i] ?? '')) }
}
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
      else if (t.sniff && values.length && values.filter((v) => t.sniff?.(v)).length / values.length >= 0.7) [c, how] = [72, 'Guessed from values']
      if (c > best.confidence) best = { target: t.id, confidence: c, how }
    }
    if (best.target !== 'skip') used.add(best.target)
    return best
  })
}

const steps = [
  { id: 'upload', label: 'Upload', icon: <Upload size={iconSize.sm} aria-hidden /> },
  { id: 'match', label: 'Match', icon: <Columns3 size={iconSize.sm} aria-hidden /> },
  { id: 'review', label: 'Review', icon: <ListChecks size={iconSize.sm} aria-hidden /> },
  { id: 'import', label: 'Import', icon: <Download size={iconSize.sm} aria-hidden /> },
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
    <motion.div className={s.height} initial={false} animate={{ height: h ?? 'auto' }} transition={reduced ? transitions.instant : transitions.collapse}>
      <div ref={ref} className={s.measure}>{children}</div>
    </motion.div>
  )
}

/** A table or list cell that turns into a field in place. Enter or leaving the field saves, Escape keeps the old value. */
function Cell({ value, message, label, onSave }: { value: string; message: string | null; label: string; onSave: (v: string) => void }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(value)
  const input = useRef<HTMLInputElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const done = useRef(true)
  useEffect(() => {
    if (editing) input.current?.select()
  }, [editing])
  const finish = (save: boolean, refocus: boolean) => {
    if (done.current) return
    done.current = true
    if (save && draft !== value) onSave(draft)
    setEditing(false)
    if (refocus) requestAnimationFrame(() => button.current?.focus())
  }
  if (editing)
    return (
      // reuse-ok: chromeless in-cell editor; InlineEdit cannot show the cell's flagged state or accessible message
      <input
        ref={input}
        className={s.edit}
        aria-label={label}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => finish(true, false)}
        onKeyDown={(e: KeyboardEvent) => {
          if (e.key === 'Enter') finish(true, true)
          if (e.key === 'Escape') finish(false, true)
        }}
      />
    )
  return (
    // reuse-ok: the whole cell is the edit trigger
    <button
      ref={button}
      type="button"
      className={cx(s.cell, message && s.bad)}
      aria-label={`${label}${message ? `, ${message}` : ''}. ${value ? `Value ${value}.` : 'Empty.'} Edit`}
      onClick={() => {
        done.current = false
        setDraft(value)
        setEditing(true)
      }}
    >
      {message && <AlertCircle className={s.badIcon} size={iconSize.sm} aria-hidden />}
      <span className={s.cellText}>
        <span className={cx(s.cellValue, !value.trim() && s.empty)}>{value.trim() ? value : 'Empty'}</span>
        {message && <span className={s.cellMessage}>{message}</span>}
      </span>
    </button>
  )
}

/** A CSV import in four steps: upload a file, match its columns to contact fields, correct flagged cells, then send the rows in batches. */
export function ImportWizard({
  targets = contactTargets,
  existingEmails = sampleExisting,
  onImportBatch,
  onComplete,
  batchSize = 5,
  noun = ['contact', 'contacts'],
  sample = defaultSample,
  className,
}: ImportWizardProps) {
  const reduced = useReducedMotion()
  const [step, setStep] = useState(0)
  const [dir, setDir] = useState(1)
  const [file, setFile] = useState<Loaded | null>(null)
  const [error, setError] = useState('')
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
  const title = useRef<HTMLHeadingElement>(null)
  const actions = useRef<HTMLDivElement>(null)
  const hadFile = useRef(false)
  const review = useRef<HTMLDivElement>(null)
  const moved = useRef(false)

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
  const nameCol = columns.find((c) => c.target.id === 'name')?.ci ?? columns[0]?.ci ?? 0
  const goodRows = data.map((_, i) => i).filter((i) => !badRows.includes(i))
  const isExisting = (ri: number) => emailCol >= 0 && existingEmails.has(data[ri][emailCol].trim().toLowerCase())
  const updated = goodRows.filter(isExisting).length
  const result: ImportResult = { created: goodRows.length - updated, updated, skipped: badRows.length }
  const missing = targets.filter((t) => t.required && !columns.some((c) => c.target.id === t.id))
  const per = Math.max(1, batchSize)
  const batches = Math.ceil(goodRows.length / per)
  const sent = finished ? goodRows.length : Math.min(batchesDone * per, goodRows.length)

  const latest = useRef({ goodRows, data, columns, result, onImportBatch, onComplete, per, batchesDone })
  useEffect(() => {
    latest.current = { goodRows, data, columns, result, onImportBatch, onComplete, per, batchesDone }
  })

  const load = (loaded: Loaded) => {
    setFile(loaded)
    setData(loaded.rows)
    setMatch(autoMap(loaded, targets))
    setError('')
    setNote(`${loaded.name} is ready, ${loaded.rows.length} rows.`)
  }
  const loadSample = () => {
    const out = fromText(sample.name, sample.text, new TextEncoder().encode(sample.text).length)
    if (typeof out === 'string') setError(out)
    else load(out)
  }
  const readFile = async (f: File | undefined) => {
    if (!f) return
    if (!/\.csv$/i.test(f.name) && !f.type.includes('csv') && !f.type.startsWith('text/')) return setError('Only CSV files can be imported. Export the sheet as CSV first.')
    try {
      const out = fromText(f.name, await f.text(), f.size)
      if (typeof out === 'string') setError(out)
      else load(out)
    } catch {
      setError('The file could not be opened. Check it and try again.')
    }
  }
  const go = (n: number) => {
    moved.current = true
    setDir(n > step ? 1 : -1)
    setStep(n)
    if (n === 1 && step === 0) setResolved(reduced ? match.length : 0)
    if (n === 3) {
      setBatchesDone(0)
      latest.current.batchesDone = 0
      setFinished(false)
      setFailed(false)
      setAttempt((a) => a + 1)
    }
  }
  const reset = () => {
    moved.current = true
    setFile(null)
    setData([])
    setMatch([])
    setQueue([])
    setView('issues')
    setFinished(false)
    setDir(-1)
    setStep(0)
  }
  const save = (ri: number, ci: number, v: string) => {
    setData((d) => d.map((r, i) => (i === ri ? r.map((x, j) => (j === ci ? v : x)) : r)))
    const clears = !columns.find((c) => c.ci === ci)?.target.validate?.(v) && [...issues.keys()].filter((k) => k.startsWith(`${ri}:`)).length === 1
    // The row is about to leave the list, so keep keyboard focus on the list itself.
    if (clears && view === 'issues') requestAnimationFrame(() => review.current?.focus())
  }
  const downloadSkipped = () => {
    if (!file) return
    const text = [file.headers, ...badRows.map((ri) => data[ri])].map((r) => r.map(csvQuote).join(',')).join('\n')
    const url = URL.createObjectURL(new Blob([text], { type: 'text/csv' }))
    const link = document.createElement('a')
    link.href = url
    link.download = `skipped-${file.name}`
    link.click()
    URL.revokeObjectURL(url)
  }

  // Columns are matched one at a time.
  useInterval(() => setResolved((n) => n + 1), step === 1 && resolved < match.length ? duration.instant * 1000 : null)
  // Auto fix corrects one cell at a time so the counts step down in a cascade.
  useInterval(() => {
    const [key, ...rest] = queue
    if (!key) return
    const [ri, ci] = key.split(':').map(Number)
    const t = match[ci] && byId.get(match[ci].target)
    if (t?.fix) setData((d) => d.map((r, i) => (i === ri ? r.map((v, j) => (j === ci ? t.fix?.(v) ?? v : v)) : r)))
    setQueue(rest)
    if (!rest.length) setNote('Formatting issues fixed.')
  }, queue.length ? duration.instant * 1000 : null)

  // Send the rows in batches. A retry resumes after the last batch that arrived, so nothing is sent twice.
  useEffect(() => {
    if (step !== 3 || !attempt) return
    let cancelled = false
    let timer: number | undefined
    const run = async () => {
      const { goodRows: ids, data: rows, columns: cols, result: res, onImportBatch: send, onComplete: done, per: count, batchesDone: from } = latest.current
      try {
        for (let i = from; i * count < ids.length; i++) {
          const records = ids.slice(i * count, (i + 1) * count).map((ri) => Object.fromEntries(cols.map(({ ci, target }) => [target.id, rows[ri][ci].trim()])))
          if (send) await send(records)
          else await new Promise<void>((r) => (timer = window.setTimeout(r, duration.considered * 1000 * 2)))
          if (cancelled) return
          setBatchesDone(i + 1)
        }
        if (cancelled) return
        setFinished(true)
        setNote(`Import finished. ${res.created + res.updated} added or updated, ${res.skipped} skipped.`)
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

  // Move focus to the new step's title, so keyboard and screen reader users land where the work is.
  useEffect(() => {
    if (moved.current) title.current?.focus({ preventScroll: true })
  }, [step, finished])

  // Choosing or removing a file takes the pressed button away, so focus moves to the action that replaces it.
  const hasFile = !!file
  useEffect(() => {
    if (hasFile === hadFile.current) return
    hadFile.current = hasFile
    if (step !== 0 || document.activeElement !== document.body) return
    const buttons = actions.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')
    buttons?.[buttons.length - 1]?.focus({ preventScroll: true })
  }, [hasFile, step])

  const [one, many] = noun
  const nounFor = (n: number) => (n === 1 ? one : many)
  const total = data.length
  const matched = columns.length
  const imported = result.created + result.updated
  const heading: [string, ReactNode] =
    step === 0
      ? file
        ? ['Check the file', 'Look over the first rows before matching columns.']
        : ['Upload a file', 'CSV with a header row, up to 5,000 rows.']
      : step === 1
        ? ['Match columns', resolved < match.length ? 'Reading column names and values.' : `${matched} of ${match.length} columns matched. Check anything under 90%.`]
        : step === 2
          ? ['Review rows', badRows.length ? <><InlineCounter value={badRows.length} /> {badRows.length === 1 ? 'row needs' : 'rows need'} attention, <InlineCounter value={goodRows.length} /> ready. Rows with issues are skipped.</> : `All ${total} rows are ready to import.`]
          : [finished ? `${imported} ${nounFor(imported)} imported` : failed ? 'Import stopped' : `Importing ${nounFor(2)}`, file?.name]
  const slide = reduced ? 0 : distance.lg * dir
  const shown = view === 'all' ? data.map((_, i) => i) : badRows
  const enterFrom = reduced ? false : { opacity: 0, y: distance.sm }

  return (
    <section data-house="" className={cx(s.root, className)} aria-label="CSV import">
      <Stepper label="Import steps" caption={false} steps={steps} current={finished ? steps.length : step} onStepSelect={step < 3 ? go : undefined} />

      <div className={s.head}>
        <h3 ref={title} tabIndex={-1} className={s.title}>
          <AnimatePresence initial={false}>
            {step === 3 && finished && (
              <motion.span key="ok" className={s.okMark} aria-hidden {...(reduced ? {} : success)}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
                  <motion.path d="M5.5 12.5l4.25 4.25L18.5 8" {...(reduced ? {} : draw)} />
                </svg>
              </motion.span>
            )}
          </AnimatePresence>
          {heading[0]}
        </h3>
        <p className={s.sub}>{heading[1]}</p>
      </div>

      <Height>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={step}
            className={s.step}
            initial={{ opacity: 0, x: slide, filter: defocus(blur.soft) }}
            animate={{ opacity: 1, x: 0, filter: 'blur(0px)', transitionEnd: { filter: 'none' } }}
            exit={{ opacity: 0, x: -slide, filter: defocus(blur.soft), transition: reduced ? transitions.instant : transitions.exit }}
            transition={reduced ? transitions.instant : transitions.enter}
          >
            {step === 0 && (
              <>
                <AnimatePresence mode="wait" initial={false}>
                  {file ? (
                    <motion.div key="file" className={s.file} initial={enterFrom} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={reduced ? transitions.instant : transitions.enter}>
                      <div className={s.fileHead}>
                        <FileSpreadsheet size={iconSize.lg} className={s.fileIcon} aria-hidden />
                        <div className={s.fileMeta}>
                          <span className={s.fileName}>{file.name}</span>
                          <span className={s.muted}>{file.rows.length} rows, {file.headers.length} columns, {size(file.bytes)}</span>
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          iconOnly
                          aria-label={`Remove ${file.name}`}
                          onClick={() => {
                            setFile(null)
                            setData([])
                          }}
                        >
                          <X size={iconSize.md} aria-hidden />
                        </Button>
                      </div>
                      <div className={s.scroll} tabIndex={0} role="region" aria-label="First rows of the file">
                        {/* reuse-ok: a plain preview of whatever columns the file has, with no sorting or selection */}
                        <table className={s.table}>
                          <thead><tr>{file.headers.map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
                          <tbody>
                            {file.rows.slice(0, 4).map((r, ri) => <tr key={ri}>{r.map((v, ci) => <td key={ci}>{v}</td>)}</tr>)}
                          </tbody>
                        </table>
                      </div>
                    </motion.div>
                  ) : (
                    <motion.div key="drop" className={s.drop} exit={{ opacity: 0 }} transition={reduced ? transitions.instant : transitions.exit}>
                      <FileDropzone accept=".csv" multiple={false} label="Drop a CSV file here" description="or choose a file" onFilesChange={(files) => void readFile(files[0])} />
                    </motion.div>
                  )}
                </AnimatePresence>
                {error && <p className={s.error} role="alert">{error}</p>}
              </>
            )}

            {step === 1 && file && (
              <>
                <ul className={s.maps} aria-label="Columns in the file">
                  {file.headers.map((h, ci) => {
                    const m = match[ci]
                    const ready = ci < resolved
                    const preview = file.rows.slice(0, 3).map((r) => r[ci]?.trim()).filter(Boolean).slice(0, 2).join(', ')
                    const tone = m.confidence >= 90 ? s.high : s.low
                    return (
                      <li key={ci} className={s.mapRow}>
                        <div className={s.mapSource}>
                          <span className={s.mapName}>{h}</span>
                          <span className={s.mapSample}>{preview}</span>
                        </div>
                        <ArrowRight className={s.mapArrow} size={iconSize.md} aria-hidden />
                        <div className={s.mapSelect}>
                          <Select
                            label={`Field for ${h}`}
                            value={ready ? m.target : 'skip'}
                            disabled={!ready}
                            onValueChange={(v) => setMatch(match.map((x, j) => (j === ci ? { target: v, confidence: v === 'skip' ? 0 : 100, how: v === 'skip' ? 'Skipped' : 'Chosen by you' } : x)))}
                            options={[{ value: 'skip', label: 'Do not import' }, ...targets.map((t) => ({ value: t.id, label: t.required ? `${t.label} (required)` : t.label, disabled: match.some((x, j) => j !== ci && x.target === t.id) }))]}
                          />
                        </div>
                        <div className={cx(s.conf, ready && m.target !== 'skip' && tone)} title={ready ? m.how : undefined}>
                          <span className={s.meter} aria-hidden>
                            <motion.span className={s.meterFill} initial={false} animate={{ scaleX: ready ? m.confidence / 100 : 0 }} transition={reduced ? transitions.instant : transitions.spring} />
                          </span>
                          <span className={s.confText}>
                            {!ready ? <span className={s.pending}>Reading</span> : m.target === 'skip' ? 'Skipped' : <><span className={s.sr}>{m.how}, confidence </span><InlineCounter value={m.confidence} suffix="%" /></>}
                          </span>
                        </div>
                      </li>
                    )
                  })}
                </ul>
                <p className={s.error} role="status">{missing.length ? `Match a column to ${missing.map((t) => t.label.toLowerCase()).join(' and ')} to continue.` : ''}</p>
              </>
            )}

            {step === 2 && (
              <>
                <div className={s.reviewBar}>
                  <SegmentedControl label="Rows to show" value={view} onValueChange={setView} options={[{ value: 'issues', label: 'Issues', accessory: <span className={s.count}>{badRows.length}</span> }, { value: 'all', label: 'All rows', accessory: <span className={s.count}>{total}</span> }]} />
                  <AnimatePresence initial={false}>
                    {(fixable.length > 0 || queue.length > 0) && (
                      <motion.div key="fix" initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={reduced ? transitions.instant : transitions.enter}>
                        <Button
                          size="sm"
                          variant="soft"
                          loading={queue.length > 0}
                          onClick={() => {
                            setQueue(fixable)
                            setNote(`Fixing ${fixable.length} cells.`)
                          }}
                        >
                          <WandSparkles size={iconSize.md} aria-hidden /> {`Fix ${queue.length || fixable.length} formatting ${(queue.length || fixable.length) === 1 ? 'issue' : 'issues'}`}
                        </Button>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
                <div ref={review} className={s.review} tabIndex={0} role="region" aria-label="Rows to check">
                  {view === 'issues' ? (
                    <ul className={s.issues}>
                      <AnimatePresence initial={false}>
                        {shown.map((ri) => (
                          <motion.li key={ri} className={s.issue} {...(reduced ? { exit: { opacity: 0, transition: transitions.instant } } : collapse)}>
                            <div className={s.issueInner}>
                              <div className={s.issueWho}>
                                <span className={s.mapName}>{data[ri][nameCol]?.trim() || 'No name'}</span>
                                <span className={s.muted}>Row {ri + 1}</span>
                              </div>
                              <div className={s.issueCells}>
                                {columns.filter(({ ci }) => issues.has(`${ri}:${ci}`)).map(({ ci, target }) => (
                                  <Cell key={ci} value={data[ri][ci] ?? ''} message={issues.get(`${ri}:${ci}`) ?? null} label={`${target.label}, row ${ri + 1}`} onSave={(v) => save(ri, ci, v)} />
                                ))}
                              </div>
                            </div>
                          </motion.li>
                        ))}
                      </AnimatePresence>
                    </ul>
                  ) : (
                    // reuse-ok: in-cell editing with flagged cells, which the library tables do not offer
                    <table className={cx(s.table, s.grid)}>
                      <thead><tr><th className={s.rowNo}>Row</th>{columns.map(({ ci, target }) => <th key={ci}>{target.label}</th>)}</tr></thead>
                      <tbody>
                        {shown.map((ri) => (
                          <tr key={ri}>
                            <td className={s.rowNo}>{ri + 1}</td>
                            {columns.map(({ ci, target }) => (
                              <td key={ci}>
                                <Cell value={data[ri][ci] ?? ''} message={issues.get(`${ri}:${ci}`) ?? null} label={`${target.label}, row ${ri + 1}`} onSave={(v) => save(ri, ci, v)} />
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                  {view === 'issues' && badRows.length === 0 && (
                    <motion.p className={s.clear} initial={enterFrom} animate={{ opacity: 1, y: 0 }} transition={reduced ? transitions.instant : transitions.enter}>
                      <Check size={iconSize.md} aria-hidden /> No issues left. Every row can be imported.
                    </motion.p>
                  )}
                </div>
              </>
            )}

            {step === 3 && (
              <div className={s.run}>
                <p className={s.big}>
                  <InlineCounter value={sent} />
                  <span className={s.bigOf}>of {goodRows.length} rows sent</span>
                </p>
                <Progress value={batches ? Math.round((batchesDone / batches) * 100) : 100} label={finished ? 'All batches sent' : `Batch ${Math.min(batchesDone + 1, batches)} of ${batches}`} showValue />
                {failed && <p className={s.error} role="alert">The import stopped part way. Rows already sent are kept.</p>}
                <dl className={s.summary}>
                  {([['Created', result.created], ['Updated', result.updated], ['Skipped', result.skipped]] as const).map(([label, n]) => (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd><InlineCounter value={finished ? n : 0} /></dd>
                    </div>
                  ))}
                </dl>
                {!onImportBatch && <p className={s.note}>Sample import. No data leaves this page.</p>}
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </Height>

      <div ref={actions} className={s.actions}>
        {step === 0 && !file && (
          <Button variant="secondary" onClick={loadSample}>
            <FileSpreadsheet size={iconSize.md} aria-hidden /> Use sample file
          </Button>
        )}
        {(step === 1 || step === 2) && (
          <Button variant="ghost" onClick={() => go(step - 1)}>
            <ArrowLeft size={iconSize.md} aria-hidden /> Back
          </Button>
        )}
        {step === 3 && finished && result.skipped > 0 && (
          <Button variant="secondary" onClick={downloadSkipped}>
            <Download size={iconSize.md} aria-hidden /> Download skipped rows
          </Button>
        )}
        <span className={s.spacer} />
        {step < 3 && (
          <Button disabled={step === 0 ? !file : step === 1 ? missing.length > 0 || resolved < match.length : goodRows.length === 0 || queue.length > 0} onClick={() => go(step + 1)}>
            {step === 0 ? 'Match columns' : step === 1 ? 'Review rows' : `Import ${goodRows.length} ${nounFor(goodRows.length)}`} <ArrowRight size={iconSize.md} aria-hidden />
          </Button>
        )}
        {step === 3 && failed && (
          <Button
            onClick={() => {
              setFailed(false)
              setAttempt((a) => a + 1)
            }}
          >
            Try again
          </Button>
        )}
        {step === 3 && finished && (
          <Button onClick={reset}>
            <Upload size={iconSize.md} aria-hidden /> Import another file
          </Button>
        )}
      </div>
      <p className={s.sr} role="status" aria-live="polite">{note}</p>
    </section>
  )
}

export default ImportWizard
