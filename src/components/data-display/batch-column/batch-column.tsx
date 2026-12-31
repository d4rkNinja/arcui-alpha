'use client'
import { iconSize } from '../../../design-system/tokens/tokens'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowUpRight, Check, CircleAlert, Pencil, Play, RotateCcw, Sparkles, Square } from 'lucide-react'
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { collapse, reveal, transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { cx } from '../../../utilities/cx'
import { Button } from '../../actions/button/button'
import { Input } from '../../inputs/input/input'
import { Textarea } from '../../inputs/textarea/textarea'
import { TextShimmer } from '../../typography/text-shimmer/text-shimmer'
import { InlineCounter } from '../../kit/kit'
import styles from './batch-column.module.css'
export type EnrichRow = {
  /** Stable row id. */
  id: string
  /** Row name, such as a company. */
  name: string
  /** Website or other short detail shown beside the name. */
  domain?: string
}

export type EnrichResult = { value: string; source?: { label: string; href: string } }

export type EnrichCell = {
  /** Where the cell is. */
  status: 'idle' | 'queued' | 'running' | 'done' | 'failed'
  /** The settled value. */
  value?: string
  /** Where the value came from. */
  source?: { label: string; href: string }
  /** The label shown while running. */
  activity?: string
  /** The failure reason. */
  error?: string
}

export type EnrichContext = {
  /** The column prompt. */
  prompt: string
  /** The column name. */
  column: string
  /** Aborts when the run is stopped or the panel unmounts. */
  signal: AbortSignal
  /** 1 for the first try, then higher for retries. */
  attempt: number
  /** Sets the pulsing label while the stop works. */
  setActivity: (text: string) => void
}

export type BatchColumnProps = {
  /** Heading of the table. */
  title?: string
  /** Rows to fill. */
  rows?: EnrichRow[]
  /** The AI column's name and prompt on first render. */
  defaultColumn?: { name: string; prompt: string }
  /** Called when the person saves an edited column. Saving re-runs every row. */
  onColumnChange?: (column: { name: string; prompt: string }) => void
  /** Fills one stop. Reject to mark it failed with the error's message. Simulated when omitted. */
  enrich?: (row: EnrichRow, context: EnrichContext) => Promise<EnrichResult>
  /** Cells restored before the first run, useful when a sheet already has answers. */
  initialCells?: Record<string, EnrichCell>
  /** How many stops run at once. */
  concurrency?: number
  /** Runs the column once when it first scrolls into view. */
  autoRun?: boolean
  /** The model shown in the footer. Pass null to hide it. */
  model?: { name: string; detail?: string } | null
  /** Shows the edit control on the column definition. */
  editable?: boolean
  /** A short note after the row count. */
  note?: string
  /** Called whenever a stop changes state. */
  onCellChange?: (row: EnrichRow, cell: EnrichCell) => void
  /** Called when a run settles, with every stop. */
  onRunComplete?: (cells: Record<string, EnrichCell>) => void
  /** Class on the root. */
  className?: string
}

const sampleRows: EnrichRow[] = [
  { id: 'northwind', name: 'Northwind Labs', domain: 'northwind.example' },
  { id: 'fernhill', name: 'Fernhill Software', domain: 'fernhill.example' },
  { id: 'cobalt', name: 'Cobalt Freight', domain: 'cobalt.example' },
  { id: 'juniper', name: 'Juniper Health', domain: 'juniper.example' },
  { id: 'marlow', name: 'Marlow Analytics', domain: 'marlow.example' },
]

const sampleValues: Record<string, EnrichResult> = {
  'Northwind Labs': { value: '240 people · Series B, $38M', source: { label: 'Press release', href: 'https://northwind.example/news' } },
  'Fernhill Software': { value: '85 people · Series A, $12M', source: { label: 'Company site', href: 'https://fernhill.example/about' } },
  'Cobalt Freight': { value: '610 people · Series C, $90M', source: { label: 'Filing', href: 'https://cobalt.example/investors' } },
  'Juniper Health': { value: '150 people · Series B, $27M', source: { label: 'Press release', href: 'https://juniper.example/news' } },
  'Marlow Analytics': { value: '42 people · Seed, $4M', source: { label: 'Company site', href: 'https://marlow.example/about' } },
}
const sources = ['the company site', 'recent press', 'public filings']
const tones = ['var(--tone-teal)', 'var(--tone-amber)', 'var(--tone-sky)']
const hash = (s: string) => [...s].reduce((a, ch) => (Math.imul(a, 31) + ch.charCodeAt(0)) >>> 0, 7)

/** The built-in simulation. Juniper Health fails on the first attempt so the retry path is visible. */
function simulate(row: EnrichRow, ctx: EnrichContext): Promise<EnrichResult> {
  const h = hash(row.name)
  const total = 1500 + (h % 3) * 350
  return new Promise((resolve, reject) => {
    const timers: number[] = []
    const stop = () => {
      timers.forEach((t) => window.clearTimeout(t))
      reject(new DOMException('Aborted', 'AbortError'))
    }
    if (ctx.signal.aborted) return stop()
    ctx.signal.addEventListener('abort', stop, { once: true })
    ctx.setActivity(`Searching for ${row.name}`)
    timers.push(window.setTimeout(() => ctx.setActivity(`Reading ${sources[h % sources.length]}`), total * 0.45))
    timers.push(
      window.setTimeout(() => {
        ctx.signal.removeEventListener('abort', stop)
        if (row.name === 'Juniper Health' && ctx.attempt === 1) return reject(new Error('No dated source found'))
        resolve(sampleValues[row.name] ?? { value: `${20 + (h % 400)} people · funding not published`, source: { label: 'Company site', href: 'https://example.com' } })
      }, total),
    )
  })
}
/** A table with an AI column. One prompt runs down every row; each cell shimmers while it works, then settles into a value with its source or a failure you can retry. Simulated without `enrich`. */
export function BatchColumn({
  title = 'Accounts',
  rows = sampleRows,
  defaultColumn = { name: 'Team size and funding', prompt: 'Find the headcount and the latest funding round' },
  onColumnChange,
  enrich,
  initialCells,
  concurrency = 2,
  autoRun = false,
  model = { name: 'Assistant', detail: 'web search' },
  editable = true,
  note = 'sample data',
  onCellChange,
  onRunComplete,
  className,
}: BatchColumnProps) {  const reduced = useReducedMotion()
  const [column, setColumn] = useState(defaultColumn)
  const [draft, setDraft] = useState(defaultColumn)
  const [editing, setEditing] = useState(false)
  const [cells, setCells] = useState<Record<string, EnrichCell>>(() => initialCells ?? {})
  const [message, setMessage] = useState(() => (initialCells && Object.keys(initialCells).length ? 'Restored saved values.' : ''))
  const [ranOnce, setRanOnce] = useState(() => Boolean(initialCells && Object.keys(initialCells).length))
  const ctl = useRef<AbortController | null>(null)
  const timers = useRef<number[]>([])
  const attempts = useRef<Record<string, number>>({})
  const live = useRef({ rows, column, enrich, onCellChange, onRunComplete, concurrency })
  const root = useRef<HTMLElement>(null)
  const cellsRef = useRef<Record<string, EnrichCell>>({})
  const editBtn = useRef<HTMLButtonElement>(null)
  const editorId = useId()

  useEffect(() => {
    live.current = { rows, column, enrich, onCellChange, onRunComplete, concurrency }
    cellsRef.current = cells
  })
  useEffect(() => () => {
    ctl.current?.abort()
    timers.current.forEach((t) => window.clearTimeout(t))
  }, [])

  const cell = (id: string): EnrichCell => cells[id] ?? { status: 'idle' }
  const patch = (row: EnrichRow, next: EnrichCell) => {
    setCells((p) => ({ ...p, [row.id]: next }))
    live.current.onCellChange?.(row, next)
  }

  const runIds = (ids: string[], reset: boolean) => {
    if (reset) {
      ctl.current?.abort()
      timers.current.forEach((t) => window.clearTimeout(t))
      timers.current = []
    }
    const controller = reset || !ctl.current || ctl.current.signal.aborted ? new AbortController() : ctl.current
    ctl.current = controller
    const queue = ids.slice()
    let active = 0
    let finished = 0
    const all = queue.length
    const byId = (id: string) => live.current.rows.find((r) => r.id === id)
    ids.forEach((id) => {
      const r = byId(id)
      if (r) patch(r, { status: 'queued' })
    })
    setMessage(live.current.enrich ? 'Running the column.' : 'Running the column. Simulated values, nothing is sent.')
    setRanOnce(true)
    const settle = () => {
      finished++
      active--
      if (finished >= all && !controller.signal.aborted) {
        timers.current.push(window.setTimeout(() => {
          const snap = cellsRef.current
          live.current.onRunComplete?.(snap)
          const n = Object.values(snap).filter((c) => c.status === 'done').length
          setMessage(`Run finished. ${n} of ${live.current.rows.length} rows filled.`)
        }, 0))
      }
      pump(0)
    }
    const start = (r: EnrichRow) => {
      attempts.current[r.id] = (attempts.current[r.id] ?? 0) + 1
      patch(r, { status: 'running', activity: 'Starting' })
      const fn = live.current.enrich ?? simulate
      fn(r, {
        prompt: live.current.column.prompt,
        column: live.current.column.name,
        signal: controller.signal,
        attempt: attempts.current[r.id],
        setActivity: (text) => !controller.signal.aborted && setCells((p) => ({ ...p, [r.id]: { ...(p[r.id] ?? { status: 'running' }), status: 'running', activity: text } })),
      })
        .then((res) => {
          if (!controller.signal.aborted) patch(r, { status: 'done', value: res.value, source: res.source })
        })
        .catch((e: unknown) => {
          if (controller.signal.aborted) return
          patch(r, { status: 'failed', error: e instanceof Error ? e.message : 'Failed' })
        })
        .finally(() => {
          if (!controller.signal.aborted) settle()
        })
    }
    const pump = (delay: number) => {
      while (active < live.current.concurrency && queue.length) {
        const r = byId(queue.shift() as string)
        if (!r) continue
        active++
        if (delay) {
          const k = active - 1
          timers.current.push(window.setTimeout(() => !controller.signal.aborted && start(r), k * 140))
        } else start(r)
      }
    }
    pump(1)
  }

  const runAll = () => runIds(live.current.rows.map((r) => r.id), true)
  const stop = () => {
    ctl.current?.abort()
    timers.current.forEach((t) => window.clearTimeout(t))
    timers.current = []
    setCells((p) => Object.fromEntries(Object.entries(p).map(([k, c]) => [k, c.status === 'queued' || c.status === 'running' ? { status: 'idle' as const } : c])))
    setMessage('Run stopped.')
  }
  const runOne = (r: EnrichRow) => {
    const busy = Object.values(cells).some((c) => c.status === 'queued' || c.status === 'running')
    runIds([r.id], !busy)
  }

  useEffect(() => {
    if (!autoRun) return
    const el = root.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) {
        io.disconnect()
        runIds(live.current.rows.map((r) => r.id), true)
      }
    })
    io.observe(el)
    return () => io.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoRun])

  const running = Object.values(cells).some((c) => c.status === 'queued' || c.status === 'running')
  const done = rows.filter((r) => cell(r.id).status === 'done').length
  const failedCount = rows.filter((r) => cell(r.id).status === 'failed').length
  const runLabel = running ? 'Stop' : ranOnce && done === rows.length ? 'Run again' : 'Run column'
  const save = () => {
    const next = { name: draft.name.trim() || column.name, prompt: draft.prompt.trim() || column.prompt }
    live.current.column = next
    setColumn(next)
    setEditing(false)
    onColumnChange?.(next)
    runIds(rows.map((r) => r.id), true)
    editBtn.current?.focus()
  }
  const cancelEdit = () => {
    setEditing(false)
    setDraft(column)
    editBtn.current?.focus()
  }
  const onEditKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') { e.stopPropagation(); cancelEdit() }
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); save() }
  }

  // Only a result is worth the slow focus pull. Queued and working notes arrive at once, so a restart never leaves the rows blank.
  const swap = reduced ? { initial: false as const } : { ...reveal, exit: { opacity: 0, transition: transitions.instant } }
  const quick = reduced ? swap : { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0, transition: transitions.instant }, transition: transitions.instant }

  const renderValue = (c: EnrichCell): ReactNode => {
    if (c.status === 'done') {
      return (
        <>
          <Check className={styles.ok} size={iconSize.sm} aria-hidden="true" />
          <span className={styles.value}>{c.value}</span>
          {c.source && (
            <a className={styles.source} href={c.source.href} target="_blank" rel="noreferrer" aria-label={`${c.source.label}, opens in a new tab`}>
              {c.source.label}
              <ArrowUpRight size={iconSize.xs} aria-hidden="true" />
            </a>
          )}
        </>
      )
    }
    if (c.status === 'running') {
      return (
        <>
          <span className={styles.spinner} aria-hidden="true" />
          <TextShimmer key={c.activity} active={!reduced} className={styles.activity}>{c.activity ?? 'Working'}</TextShimmer>
        </>
      )
    }
    if (c.status === 'failed') {
      return (
        <>
          <CircleAlert className={styles.bad} size={iconSize.sm} aria-hidden="true" />
          <span className={styles.bad}>{c.error ?? 'Failed'}</span>
        </>
      )
    }
    return <span className={styles.muted}>{c.status === 'queued' ? 'Queued' : 'Not run'}</span>
  }

  return (
    <section ref={root} data-house className={cx(styles.root, className)} aria-label={title}>
      <header className={styles.head}>
        <div className={styles.headText}>
          <h3 className={styles.title}>{title}</h3>
          <p className={styles.meta}>{rows.length} rows{note ? `, ${note}` : ''}</p>
        </div>
        <Button variant={running ? 'secondary' : 'primary'} onClick={running ? stop : runAll}>
          {running ? <Square size={iconSize.xs} fill="currentColor" aria-hidden="true" /> : <Play size={iconSize.sm} aria-hidden="true" />}
          {runLabel}
        </Button>
      </header>

      <div className={styles.column}>
        <div className={styles.colHead}>
          <Sparkles className={styles.spark} size={iconSize.md} aria-hidden="true" />
          <div className={styles.colText}>
            <span className={styles.colName}>{column.name}</span>
            <span className={styles.colPrompt}>{column.prompt}</span>
          </div>
          {editable && (
            <Button ref={editBtn} variant="ghost" size="sm" iconOnly aria-label="Edit column" aria-expanded={editing} aria-controls={editorId} onClick={() => { setDraft(column); setEditing(!editing) }}>
              <Pencil size={iconSize.sm} aria-hidden="true" />
            </Button>
          )}
        </div>
        <AnimatePresence initial={false}>
          {editing && (
            <motion.div id={editorId} className={styles.clip} {...(reduced ? {} : collapse)}>
              <div className={styles.editor} onKeyDown={onEditKey}>
                <Input label="Column name" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} autoFocus />
                <Textarea label="Prompt" rows={2} autoResize value={draft.prompt} onChange={(e) => setDraft({ ...draft, prompt: e.target.value })} />
                <div className={styles.editorActions}>
                  <Button variant="ghost" size="sm" onClick={cancelEdit}>Cancel</Button>
                  <Button variant="secondary" size="sm" onClick={save}>Save and run</Button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        <div className={styles.track} data-on={running || undefined} aria-hidden="true">
          <motion.i className={styles.fill} initial={false} animate={{ scaleX: rows.length ? (done + failedCount) / rows.length : 0 }} transition={reduced ? transitions.instant : transitions.spring} />
        </div>
      </div>

      <ol className={styles.rows}>
        {rows.map((r) => {
          const c = cell(r.id)
          const verb = c.status === 'failed' ? 'Retry' : c.status === 'done' ? 'Run again' : 'Run'
          return (
            <li key={r.id} className={styles.row} data-status={c.status}>
              <span className={styles.logo} style={{ color: tones[hash(r.name) % tones.length] }} aria-hidden="true">{r.name.charAt(0)}</span>
              <div className={styles.body}>
                <div className={styles.who}>
                  <span className={styles.rname}>{r.name}</span>
                  {r.domain && <span className={styles.domain}>{r.domain}</span>}
                </div>
                <div className={styles.answer} aria-busy={c.status === 'running'}>
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.div key={c.status + (c.value ?? '')} className={styles.answerInner} {...(c.status === 'done' ? swap : quick)}>{renderValue(c)}</motion.div>
                  </AnimatePresence>
                </div>
              </div>
              {c.status !== 'running' && c.status !== 'queued' && (
                <span className={styles.rowAction}>
                  {c.status === 'failed' ? (
                    <Button variant="secondary" size="sm" aria-label={`Retry ${r.name}`} onClick={() => runOne(r)}><RotateCcw size={iconSize.sm} aria-hidden="true" />Retry</Button>
                  ) : (
                    <Button variant="ghost" size="sm" iconOnly aria-label={`${verb} ${r.name}`} title={`${verb} ${r.name}`} onClick={() => runOne(r)}>
                      {c.status === 'done' ? <RotateCcw size={iconSize.sm} aria-hidden="true" /> : <Play size={iconSize.sm} aria-hidden="true" />}
                    </Button>
                  )}
                </span>
              )}
            </li>
          )
        })}
      </ol>

      <footer className={styles.foot}>
        <span className={styles.summary}>
          {running || done || failedCount ? <><InlineCounter value={done} label="Rows filled" /> of {rows.length} filled</> : 'Not run yet'}
          {!running && failedCount > 0 && <span className={styles.bad}>, {failedCount} failed</span>}
        </span>
        {model && <span className={styles.model}>{model.name}{model.detail ? `, ${model.detail}` : ''}</span>}
      </footer>
      <span role="status" className={styles.sr}>{message}</span>
    </section>
  )
}
export { BatchColumnDemo } from './batch-column-demo'
