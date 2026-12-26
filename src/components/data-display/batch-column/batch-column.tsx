'use client'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowUpRight, Asterisk, CircleAlert, CircleDashed, LoaderCircle, Pencil, Play, RotateCw, Sparkles, Square } from 'lucide-react'
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { duration } from '../../../design-system/tokens/tokens'
import { transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { cx } from '../../../utilities/cx'
import styles from './batch-column.module.css'

export type EnrichRow = {
  /** Stable row id. */
  id: string
  /** Company name. */
  name: string
  /** Domain shown beside the name. */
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
  /** Aborts when the run is stopped or the card unmounts. */
  signal: AbortSignal
  /** 1 for the first try, then higher for retries. */
  attempt: number
  /** Sets the shimmering label while the cell works. */
  setActivity: (text: string) => void
}

export type BatchColumnProps = {
  /** Table name in the top bar. */
  title?: string
  /** Rows to enrich. */
  rows?: EnrichRow[]
  /** The AI column's name and prompt on first render. */
  defaultColumn?: { name: string; prompt: string }
  /** Called when the person saves an edited column. Saving re-runs every row. */
  onColumnChange?: (column: { name: string; prompt: string }) => void
  /** Fills one cell. Reject to mark it failed with the error's message. Simulated when omitted. */
  enrich?: (row: EnrichRow, context: EnrichContext) => Promise<EnrichResult>
  /** How many cells run at once. */
  concurrency?: number
  /** Runs the column once when it first scrolls into view. */
  autoRun?: boolean
  /** The model shown in the footer. Pass null to hide it. */
  model?: { name: string; detail?: string } | null
  /** Shows the edit control on the AI column header. */
  editable?: boolean
  /** A short note after the row count. */
  note?: string
  /** Called whenever a cell changes state. */
  onCellChange?: (row: EnrichRow, cell: EnrichCell) => void
  /** Called when a run settles, with every cell. */
  onRunComplete?: (cells: Record<string, EnrichCell>) => void
  /** Class on the root. */
  className?: string
}

const sampleRows: EnrichRow[] = [
  { id: 'linear', name: 'Linear', domain: 'linear.app' },
  { id: 'vercel', name: 'Vercel', domain: 'vercel.com' },
  { id: 'notion', name: 'Notion', domain: 'notion.com' },
  { id: 'figma', name: 'Figma', domain: 'figma.com' },
  { id: 'retool', name: 'Retool', domain: 'retool.com' },
]

const sampleValues: Record<string, EnrichResult> = {
  Linear: { value: '180 people · Series C, $82M (Jun 2025)', source: { label: 'linear.app/now', href: 'https://linear.app/now' } },
  Vercel: { value: '820 people · Series F, $300M (Sep 2025)', source: { label: 'vercel.com/blog', href: 'https://vercel.com/blog' } },
  Notion: { value: '950 people · Series C, $270M (Oct 2021)', source: { label: 'notion.com/about', href: 'https://notion.com/about' } },
  Figma: { value: '1,300 people · Series E, $200M (Jun 2025)', source: { label: 'figma.com/blog', href: 'https://figma.com/blog' } },
  Retool: { value: '420 people · Series C, $141M (Jul 2022)', source: { label: 'retool.com/about', href: 'https://retool.com/about' } },
}
const hosts = ['crunchbase.com', 'sec.gov', 'techcrunch.com']

const hash = (s: string) => [...s].reduce((a, ch) => (Math.imul(a, 31) + ch.charCodeAt(0)) >>> 0, 7)

/** The built-in simulation. Retool fails on the first attempt so the retry path is visible. */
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
    timers.push(window.setTimeout(() => ctx.setActivity(`Reading ${hosts[h % hosts.length]}`), total * 0.45))
    timers.push(
      window.setTimeout(() => {
        ctx.signal.removeEventListener('abort', stop)
        if (row.name === 'Retool' && ctx.attempt === 1) return reject(new Error('No source found'))
        const known = sampleValues[row.name]
        const domain = row.domain ?? `${row.name.toLowerCase()}.example`
        resolve(known ?? { value: `${40 + (h % 900)} people · Seed, $${4 + (h % 30)}M`, source: { label: `${domain}/about`, href: `https://${domain}/about` } })
      }, total),
    )
  })
}

function Logo({ name }: { name: string }) {
  const tones = ['var(--tone-violet)', 'var(--foreground)', 'var(--tone-teal)', 'var(--tone-rose)', 'var(--tone-sky)', 'var(--tone-amber)']
  return (
    <span className={styles.logo} style={{ color: tones[hash(name) % tones.length] }} aria-hidden="true">
      {name.slice(0, 1)}
    </span>
  )
}

/** A table card with an AI column. One prompt runs down every row; each cell shimmers while it works, then settles into a value with its source or a failure you can retry. Simulated without `enrich`. */
export function BatchColumn({
  title = 'Accounts',
  rows = sampleRows,
  defaultColumn = { name: 'Headcount and funding', prompt: 'Find the headcount and latest funding round' },
  onColumnChange,
  enrich,
  concurrency = 2,
  autoRun = false,
  model = { name: 'Claude Haiku 5.5', detail: 'Web search' },
  editable = true,
  note = 'sample data',
  onCellChange,
  onRunComplete,
  className,
}: BatchColumnProps) {
  const reduced = useReducedMotion()
  const [column, setColumn] = useState(defaultColumn)
  const [draft, setDraft] = useState(defaultColumn)
  const [editing, setEditing] = useState(false)
  const [cells, setCells] = useState<Record<string, EnrichCell>>({})
  const [message, setMessage] = useState('')
  const [ranOnce, setRanOnce] = useState(false)
  const ctl = useRef<AbortController | null>(null)
  const timers = useRef<number[]>([])
  const attempts = useRef<Record<string, number>>({})
  const live = useRef({ rows, column, enrich, onCellChange, onRunComplete, concurrency })
  const root = useRef<HTMLElement>(null)
  const cellsRef = useRef<Record<string, EnrichCell>>({})
  const editBtn = useRef<HTMLButtonElement>(null)
  const nameId = useId()
  const promptId = useId()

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
    setMessage('Running the column. Simulated values, nothing was sent.')
    setRanOnce(true)
    const settle = () => {
      finished++
      active--
      if (finished >= all && !controller.signal.aborted) {
        timers.current.push(window.setTimeout(() => {
          const snap = cellsRef.current
          live.current.onRunComplete?.(snap)
          const n = Object.values(snap).filter((c) => c.status === 'done').length
          setMessage(`Finished. ${n} of ${live.current.rows.length} done.`)
        }, 0))
      }
      pump(0)
    }
    const start = (r: EnrichRow) => {
      attempts.current[r.id] = (attempts.current[r.id] ?? 0) + 1
      patch(r, { status: 'running', activity: 'Searching' })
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
    setMessage('Stopped.')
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
  const footer = running || done || failedCount ? `${done} of ${rows.length} done${!running && failedCount ? ` · ${failedCount} failed` : ''}` : 'Not run yet'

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

  const swap = reduced ? { initial: false as const } : { initial: { opacity: 0, y: 2 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0 }, transition: { duration: duration.fast } }

  const renderCell = (r: EnrichRow): ReactNode => {
    const c = cell(r.id)
    if (c.status === 'done') {
      return (
        <>
          <svg viewBox="0 0 16 16" width="16" height="16" className={styles.ok} aria-hidden="true"><motion.path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" initial={reduced ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: duration.considered }} /></svg>
          <span className={styles.value}>{c.value}</span>
          {c.source && (
            <a className={styles.source} href={c.source.href} target="_blank" rel="noreferrer" aria-label={`${c.source.label}, opens in a new tab`}>
              <span className={styles.sourceText}>{c.source.label}</span>
              <ArrowUpRight size={13} aria-hidden="true" />
            </a>
          )}
        </>
      )
    }
    if (c.status === 'running') return <><LoaderCircle size={16} className={styles.spin} aria-hidden="true" /><span className={cx(styles.muted, styles.pulse)}>{c.activity}</span></>
    if (c.status === 'queued') return <><CircleDashed size={16} className={styles.muted} aria-hidden="true" /><span className={styles.muted}>Queued</span></>
    if (c.status === 'failed') return <><CircleAlert size={16} className={styles.bad} aria-hidden="true" /><span className={styles.bad}>Failed<span className={styles.reason}>: {c.error}</span></span></>
    return <span className={styles.muted}>Not run</span>
  }

  return (
    <section ref={root} className={cx(styles.root, className)} aria-label={title}>
      <header className={styles.head}>
        <h3 className={styles.title}>{title}</h3>
        <span className={styles.meta}>{rows.length} rows{note ? ` · ${note}` : ''}</span>
        <button type="button" className={cx(styles.run, running && styles.stop)} onClick={running ? stop : runAll}>
          {running ? <Square size={11} fill="currentColor" aria-hidden="true" /> : <Play size={13} aria-hidden="true" />}
          {running ? 'Stop' : ranOnce && done ? 'Run again' : 'Run column'}
        </button>
      </header>
      <AnimatePresence initial={false}>
        {editing && (
          <motion.div className={styles.clip} initial={reduced ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={reduced ? { duration: 0 } : transitions.collapse}>
            <div className={styles.editor} onKeyDown={onEditKey}>
              <label htmlFor={nameId}>Column name</label>
              <input id={nameId} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} autoFocus />
              <label htmlFor={promptId}>Prompt</label>
              <input id={promptId} value={draft.prompt} onChange={(e) => setDraft({ ...draft, prompt: e.target.value })} />
              <div className={styles.editorActions}>
                <button type="button" className={styles.btn} onClick={cancelEdit}>Cancel</button>
                <button type="button" className={styles.save} onClick={save}>Save and run</button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <div className={styles.scroll}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col" className={styles.company}>Company</th>
              <th scope="col" className={styles.ai}>
                <div className={styles.colHead}>
                  <Sparkles size={15} aria-hidden="true" className={styles.spark} />
                  <div className={styles.colText}>
                    <span className={styles.colName}>{column.name}</span>
                    <span className={styles.colPrompt}>{column.prompt}</span>
                  </div>
                  {editable && (
                    <button ref={editBtn} type="button" className={styles.icon} aria-label="Edit column" aria-expanded={editing} onClick={() => { setDraft(column); setEditing(!editing) }}>
                      <Pencil size={14} aria-hidden="true" />
                    </button>
                  )}
                </div>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const c = cell(r.id)
              return (
                <tr key={r.id} className={cx(c.status === 'running' && styles.active)}>
                  <th scope="row" className={styles.company}>
                    <span className={styles.who}>
                      <Logo name={r.name} />
                      <span className={styles.rname}>{r.name}</span>
                      {r.domain && <span className={styles.domain}>{r.domain}</span>}
                    </span>
                  </th>
                  <td className={styles.ai} aria-busy={c.status === 'running'}>
                    <div className={styles.cellRow}>
                      <AnimatePresence mode="wait" initial={false}>
                        <motion.div key={c.status + (c.status === 'done' ? c.value : '')} className={styles.cellInner} {...swap}>{renderCell(r)}</motion.div>
                      </AnimatePresence>
                      {(c.status === 'failed' || c.status === 'done' || c.status === 'idle') && (
                        <button type="button" className={cx(styles.icon, styles.rowBtn, c.status === 'failed' && styles.show)} aria-label={`${c.status === 'failed' ? 'Retry' : c.status === 'done' ? 'Re-run' : 'Run'} ${r.name}`} onClick={() => runOne(r)}>
                          {c.status === 'failed' ? <RotateCw size={14} aria-hidden="true" /> : <Play size={13} aria-hidden="true" />}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <footer className={styles.foot}>
        {model ? (
          <span className={styles.model}>
            <Asterisk size={16} aria-hidden="true" className={styles.mark} />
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
