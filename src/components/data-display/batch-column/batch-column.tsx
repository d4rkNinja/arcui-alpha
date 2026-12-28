'use client'
import { iconSize } from '../../../design-system/tokens/tokens'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowUpRight, CircleAlert, LoaderCircle, Pencil, Play, Square } from 'lucide-react'
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { cx } from '../../../utilities/cx'
import { lampArt, stockArt, trackArt } from './batch-column-art'
import styles from './batch-column.module.css'

export type EnrichRow = {
  /** Stable row id. */
  id: string
  /** Service name. */
  name: string
  /** Route shown beside the name. */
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
  /** Heading of the service sheet. */
  title?: string
  /** Services to check. */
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
  /** A short note after the service count. */
  note?: string
  /** Called whenever a stop changes state. */
  onCellChange?: (row: EnrichRow, cell: EnrichCell) => void
  /** Called when a run settles, with every stop. */
  onRunComplete?: (cells: Record<string, EnrichCell>) => void
  /** Class on the root. */
  className?: string
}

const sampleRows: EnrichRow[] = [
  { id: 'nj21', name: 'Nightjar 21', domain: 'Eastgate to Fenwick' },
  { id: 'nj22', name: 'Nightjar 22', domain: 'Fenwick to Eastgate' },
  { id: 'lp5', name: 'Lamplight 5', domain: 'Eastgate to Harrowmoor' },
  { id: 'ow9', name: 'Owl Local 9', domain: 'Harrowmoor to Brindle' },
  { id: 'mr3', name: 'Mail run 3', domain: 'Brindle to Eastgate' },
]

const sampleValues: Record<string, EnrichResult> = {
  'Nightjar 21': { value: 'Next depot visit 14 Jan · 1 open fault, a sticking berth door', source: { label: 'Depot sheet 21', href: 'https://depot.nightjar.example/sheets/21' } },
  'Nightjar 22': { value: 'Next depot visit 28 Jan · no open faults', source: { label: 'Depot sheet 22', href: 'https://depot.nightjar.example/sheets/22' } },
  'Lamplight 5': { value: 'Next depot visit 9 Feb · 2 open faults, a cold carriage heater and a dim lamp', source: { label: 'Signal box log', href: 'https://signals.nightjar.example/log/lp5' } },
  'Owl Local 9': { value: 'Next depot visit 3 Mar · 1 open fault, a loose luggage rack', source: { label: 'Depot sheet 9', href: 'https://depot.nightjar.example/sheets/9' } },
  'Mail run 3': { value: 'Next depot visit 21 Jan · no open faults', source: { label: 'Guard report 3', href: 'https://guards.nightjar.example/reports/3' } },
}
const sheets = ['the depot sheet', 'the signal box log', 'the guard report']

const hash = (s: string) => [...s].reduce((a, ch) => (Math.imul(a, 31) + ch.charCodeAt(0)) >>> 0, 7)

/** The built-in simulation. Owl Local 9 fails on the first attempt so the retry path is visible. */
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
    ctx.setActivity(`Finding the sheet for ${row.name}`)
    timers.push(window.setTimeout(() => ctx.setActivity(`Reading ${sheets[h % sheets.length]}`), total * 0.45))
    timers.push(
      window.setTimeout(() => {
        ctx.signal.removeEventListener('abort', stop)
        if (row.name === 'Owl Local 9' && ctx.attempt === 1) return reject(new Error('No depot sheet found'))
        const known = sampleValues[row.name]
        resolve(known ?? { value: `Next depot visit ${1 + (h % 27)} Feb · ${h % 3} open faults`, source: { label: 'Depot sheet', href: 'https://depot.nightjar.example/sheets' } })
      }, total),
    )
  })
}

function Stock({ name }: { name: string }) {
  const art = stockArt[hash(name) % stockArt.length]
  return (
    <span className={styles.stock} style={{ color: art.tone }} aria-hidden="true">
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        {art.paths.map((d) => <path key={d} d={d} />)}
      </svg>
    </span>
  )
}

/** A service sheet with an AI column. One question runs down every stop on the line; each stop pulses while it works, then settles into an answer with its source or a failure you can retry. Simulated without `enrich`. */
export function BatchColumn({
  title = 'Night services',
  rows = sampleRows,
  defaultColumn = { name: 'Next depot visit and open faults', prompt: 'Find the next depot visit and list any open faults' },
  onColumnChange,
  enrich,
  initialCells,
  concurrency = 2,
  autoRun = false,
  model = { name: 'Lampwick 2', detail: 'Depot sheet search' },
  editable = true,
  note = 'made-up timetable',
  onCellChange,
  onRunComplete,
  className,
}: BatchColumnProps) {
  const reduced = useReducedMotion()
  const [column, setColumn] = useState(defaultColumn)
  const [draft, setDraft] = useState(defaultColumn)
  const [editing, setEditing] = useState(false)
  const [cells, setCells] = useState<Record<string, EnrichCell>>(() => initialCells ?? {})
  const [message, setMessage] = useState(() => (initialCells && Object.keys(initialCells).length ? 'Restored answers from the sheet.' : ''))
  const [ranOnce, setRanOnce] = useState(() => Boolean(initialCells && Object.keys(initialCells).length))
  const ctl = useRef<AbortController | null>(null)
  const timers = useRef<number[]>([])
  const attempts = useRef<Record<string, number>>({})
  const live = useRef({ rows, column, enrich, onCellChange, onRunComplete, concurrency })
  const root = useRef<HTMLElement>(null)
  const cellsRef = useRef<Record<string, EnrichCell>>({})
  const editBtn = useRef<HTMLButtonElement>(null)
  const nameId = useId()
  const promptId = useId()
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
    setMessage('Checking every service. Simulated values, nothing was sent.')
    setRanOnce(true)
    const settle = () => {
      finished++
      active--
      if (finished >= all && !controller.signal.aborted) {
        timers.current.push(window.setTimeout(() => {
          const snap = cellsRef.current
          live.current.onRunComplete?.(snap)
          const n = Object.values(snap).filter((c) => c.status === 'done').length
          setMessage(`Run finished. ${n} of ${live.current.rows.length} services answered.`)
        }, 0))
      }
      pump(0)
    }
    const start = (r: EnrichRow) => {
      attempts.current[r.id] = (attempts.current[r.id] ?? 0) + 1
      patch(r, { status: 'running', activity: 'Opening the sheet' })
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
  const footer = running || done || failedCount ? `${done} of ${rows.length} answered${!running && failedCount ? ` · ${failedCount} failed` : ''}` : 'Nothing checked yet'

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

  const swap = reduced ? { initial: false as const } : { initial: { opacity: 0, y: 2 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0 }, transition: transitions.instant }

  const renderNode = (c: EnrichCell): ReactNode => {
    if (c.status === 'done') return <svg viewBox="0 0 16 16" width="14" height="14" className={styles.ok} aria-hidden="true"><motion.path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" initial={reduced ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={transitions.page} /></svg>
    if (c.status === 'running') return <LoaderCircle size={iconSize.sm} className={styles.spin} aria-hidden="true" />
    if (c.status === 'failed') return <CircleAlert size={iconSize.sm} className={styles.bad} aria-hidden="true" />
    return <span className={cx(styles.dot, c.status === 'queued' && styles.dotQueued)} />
  }

  const renderValue = (c: EnrichCell): ReactNode => {
    if (c.status === 'done') {
      return (
        <>
          <span className={styles.value}>{c.value}</span>
          {c.source && (
            <a className={styles.source} href={c.source.href} target="_blank" rel="noreferrer" aria-label={`${c.source.label}, opens in a new tab`}>
              <span className={styles.sourceText}>{c.source.label}</span>
              <ArrowUpRight size={iconSize.sm} aria-hidden="true" />
            </a>
          )}
        </>
      )
    }
    if (c.status === 'running') return <span className={cx(styles.muted, !reduced && styles.pulse)}>{c.activity}</span>
    if (c.status === 'queued') return <span className={styles.muted}>Waiting for a free clerk</span>
    if (c.status === 'failed') return <span className={styles.bad}>Failed<span className={styles.reason}>: {c.error}</span></span>
    return <span className={styles.muted}>Not checked</span>
  }

  return (
    <section ref={root} data-house className={cx(styles.root, className)} aria-label={title}>
      <header className={styles.head}>
        <h3 className={styles.title}>{title}</h3>
        <span className={styles.meta}>{rows.length} services{note ? ` · ${note}` : ''}</span>
      </header>
      <div className={styles.body}>
        <div className={styles.side}>
          <svg className={styles.trackArt} viewBox={trackArt.viewBox} width="96" height="16" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" aria-hidden="true">
            {trackArt.paths.map((d) => <path key={d} d={d} />)}
          </svg>
          <div className={styles.colHead}>
            <div className={styles.colText}>
              <span className={styles.colName}>{column.name}</span>
              <span className={styles.colPrompt}>{column.prompt}</span>
            </div>
            {editable && (
              <button ref={editBtn} type="button" className={styles.icon} aria-label="Edit column" aria-expanded={editing} aria-controls={editorId} onClick={() => { setDraft(column); setEditing(!editing) }}>
                <Pencil size={iconSize.sm} aria-hidden="true" />
              </button>
            )}
          </div>
          <AnimatePresence initial={false}>
            {editing && (
              <motion.div id={editorId} className={styles.clip} initial={reduced ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={reduced ? transitions.instant : transitions.collapse}>
                <div className={styles.editor} onKeyDown={onEditKey}>
                  <label htmlFor={nameId}>Column name</label>
                  <input id={nameId} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} autoFocus />
                  <label htmlFor={promptId}>Prompt</label>
                  <textarea id={promptId} rows={3} value={draft.prompt} onChange={(e) => setDraft({ ...draft, prompt: e.target.value })} />
                  <div className={styles.editorActions}>
                    <button type="button" className={styles.btn} onClick={cancelEdit}>Cancel</button>
                    <button type="button" className={styles.save} onClick={save}>Save and run</button>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
          <button type="button" className={cx(styles.run, running && styles.halt)} onClick={running ? stop : runAll}>
            {running ? <Square size={iconSize.xs} fill="currentColor" aria-hidden="true" /> : <Play size={iconSize.sm} aria-hidden="true" />}
            {running ? 'Stop' : ranOnce && done === rows.length ? 'Run again' : 'Check all stops'}
          </button>
          <dl className={styles.runSummary} aria-label="Run summary">
            <div><dt>Answered</dt><dd>{done}</dd></div>
            <div><dt>Needs retry</dt><dd>{failedCount}</dd></div>
            <div><dt>Not settled</dt><dd>{Math.max(0, rows.length - done - failedCount)}</dd></div>
          </dl>
        </div>
        <ol className={styles.route}>
          {rows.map((r) => {
            const c = cell(r.id)
            const verb = c.status === 'failed' ? 'Retry' : c.status === 'done' ? 'Run again' : 'Run'
            return (
              <li key={r.id} className={cx(styles.stop, c.status === 'running' && styles.active)} data-status={c.status}>
                <span className={styles.node}>
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.span key={c.status} className={styles.nodeInner} {...swap}>{renderNode(c)}</motion.span>
                  </AnimatePresence>
                </span>
                <div className={styles.stopBody}>
                  <div className={styles.who}>
                    <Stock name={r.name} />
                    <span className={styles.rname}>{r.name}</span>
                    {r.domain && <span className={styles.domain}>{r.domain}</span>}
                  </div>
                  <div className={styles.answer} aria-busy={c.status === 'running'}>
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.div key={c.status + (c.status === 'done' ? c.value : '')} className={styles.answerInner} {...swap}>{renderValue(c)}</motion.div>
                    </AnimatePresence>
                  </div>
                </div>
                {(c.status === 'failed' || c.status === 'done' || c.status === 'idle') && (
                  <button type="button" className={cx(styles.rowBtn, c.status === 'failed' && styles.show)} aria-label={`${verb} ${r.name}`} onClick={() => runOne(r)}>{verb}</button>
                )}
              </li>
            )
          })}
        </ol>
      </div>
      <footer className={styles.foot}>
        {model ? (
          <span className={styles.model}>
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={styles.mark} style={{ color: lampArt.tone }} aria-hidden="true">
              {lampArt.paths.map((d) => <path key={d} d={d} />)}
            </svg>
            {model.name}
            {model.detail && <span className={styles.detail}> · {model.detail}</span>}
          </span>
        ) : <span />}
        <span className={styles.status}>{footer}</span>
      </footer>
      <span role="status" className={styles.sr}>{message}</span>
    </section>
  )
}

export { BatchColumnDemo } from './batch-column-demo'
