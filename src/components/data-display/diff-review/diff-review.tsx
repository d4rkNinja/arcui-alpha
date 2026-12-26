'use client'
import { AnimatePresence, motion } from 'motion/react'
import { AlertCircle, Check, Eye, RotateCw } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval } from '../../../hooks/use-timers'
import { fade, transitions } from '../../../design-system/motion/presets'
import { cx } from '../../../utilities/cx'
import { Button } from '../../actions/button/button'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import styles from './diff-review.module.css'

export interface CodeSuggestionHunk {
  id: string
  /** 1-based line of the original code where the change starts. Pure insertions go before this line. */
  start: number
  /** How many original lines the change removes. */
  remove: number
  /** The lines that replace them. */
  insert: string[]
  /** A short reason shown beside Accept and Reject. */
  summary?: string
}
export type Hunk = CodeSuggestionHunk

export const sampleCode = [
  'import type { Invoice } from "./types";',
  '',
  'export async function fetchInvoice(id: string): Promise<Invoice> {',
  '  const res = await fetch(`/api/invoices/${id}`);',
  '  if (!res.ok) throw new Error(`Invoice ${id} failed: ${res.status}`);',
  '  return res.json();',
  '}',
].join('\n')

export const sampleHunks: CodeSuggestionHunk[] = [
  { id: 'a', start: 2, remove: 0, summary: 'Import sleep and add retry constants', insert: ['import { sleep } from "./sleep";', '', 'const MAX_ATTEMPTS = 4;', 'const BASE_DELAY_MS = 250;'] },
  {
    id: 'b',
    start: 4,
    remove: 1,
    summary: 'Retry rate limits and server errors',
    insert: [
      '  let res = await fetch(`/api/invoices/${id}`);',
      '  for (let attempt = 1; attempt < MAX_ATTEMPTS; attempt++) {',
      '    if (res.status !== 429 && res.status < 500) break;',
      '    await sleep(BASE_DELAY_MS * 2 ** (attempt - 1));',
      '    res = await fetch(`/api/invoices/${id}`);',
      '  }',
    ],
  },
  { id: 'c', start: 5, remove: 1, summary: 'Mention retries in the error', insert: ['  if (!res.ok) {', '    throw new Error(`Invoice ${id} failed after retries: ${res.status}`);', '  }'] },
]

/* A small TypeScript highlighter: enough for a code sample, no dependency. */
const token = /("[^"\n]*"|`[^`\n]*`|\b(?:import|type|from|const|export|async|function|let|for|if|await|throw|new|return|break|else)\b|\b\d[\d_]*\b|\b[A-Z][A-Za-z0-9]*\b|\b[a-z_$][\w$]*(?=\())/g
const keywords = new Set(['import', 'type', 'from', 'const', 'export', 'async', 'function', 'let', 'for', 'if', 'await', 'throw', 'new', 'return', 'break', 'else'])
function highlight(line: string): ReactNode {
  const out: ReactNode[] = []
  let last = 0
  let n = 0
  for (const m of line.matchAll(token)) {
    const at = m.index ?? 0
    if (at > last) out.push(line.slice(last, at))
    const t = m[0]
    const kind = t.startsWith('"') || t.startsWith('`') ? 'str' : keywords.has(t) ? 'kw' : /^\d/.test(t) ? 'numLit' : /^[A-Z]/.test(t) ? 'type' : 'fn'
    out.push(<span key={n++} className={styles[kind]}>{t}</span>)
    last = at + t.length
  }
  if (last < line.length) out.push(line.slice(last))
  return out.length ? out : '\u00a0'
}

type Row = { key: string; kind: 'ctx' | 'del' | 'add' | 'bar'; text: string; hunk?: string; settled?: boolean }

function Asterisk() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" style={{ color: 'var(--tone-amber)' }}>
      {[0, 45, 90, 135].map((a) => <line key={a} x1="8" y1="1.5" x2="8" y2="14.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" transform={`rotate(${a} 8 8)`} />)}
    </svg>
  )
}

export interface DiffReviewProps {
  /** The original file text. */
  code?: string
  /** The proposed changes. */
  hunks?: CodeSuggestionHunk[]
  /** File name on the tab. */
  fileName?: string
  /** Folder shown after the file name. */
  directory?: string
  /** What the model was asked to do, shown in the header. */
  instruction?: string
  /** The model that wrote the suggestion. */
  model?: { name: string; mark?: ReactNode }
  /** `empty` shows the code with no changes, `error` shows the failure. */
  status?: 'ready' | 'empty' | 'error'
  /** Detail shown in the error state. */
  error?: string
  /** Adds Retry to the error state. */
  onRetry?: () => void
  /** Called with the accepted hunk ids once every hunk has a decision. */
  onDone?: (accepted: string[]) => void
  /** Called with the resulting code once every hunk has a decision. */
  onResolve?: (result: { code: string; accepted: string[]; rejected: string[] }) => void
  /** Decisions already made: true accepted, false rejected. */
  defaultDecisions?: Record<string, boolean>
  /** Reviews itself and replays until someone touches it. */
  autoPlay?: boolean
  /** Class on the root element. */
  className?: string
}

/** An AI code edit as inline diff hunks: accept or reject each one, or all at once with Ctrl or Cmd plus Enter. */
export function DiffReview({
  code = sampleCode,
  hunks = sampleHunks,
  fileName = 'fetch-invoice.ts',
  directory = 'src/billing',
  instruction = 'Add retry with backoff',
  model = { name: 'Claude Sonnet 5.5', mark: <Asterisk /> },
  status = 'ready',
  error = 'The model did not return a valid edit.',
  onRetry,
  onDone,
  onResolve,
  defaultDecisions,
  autoPlay = false,
  className,
}: DiffReviewProps) {
  const reduced = useReducedMotion()
  const root = useRef<HTMLElement>(null)
  const [decided, setDecided] = useState<Record<string, boolean>>(defaultDecisions ?? {})
  const [streamed, setStreamed] = useState<number | null>(null)
  const [touched, setTouched] = useState(false)
  const [inView, setInView] = useState(true)
  const [announce, setAnnounce] = useState('')
  const original = useMemo(() => code.split('\n'), [code])

  const pending = hunks.filter((h) => decided[h.id] === undefined)
  const totalAdds = hunks.reduce((s, h) => s + h.insert.length, 0)
  const totalDels = hunks.reduce((s, h) => s + h.remove, 0)
  const streaming = streamed !== null
  const done = status === 'ready' && hunks.length > 0 && pending.length === 0 && !streaming
  const accepted = hunks.filter((h) => decided[h.id]).map((h) => h.id)
  const rejected = hunks.filter((h) => decided[h.id] === false).map((h) => h.id)

  useEffect(() => {
    const node = root.current
    if (!node || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([entry]) => entry && setInView(entry.isIntersecting))
    io.observe(node)
    return () => io.disconnect()
  }, [])

  // Rows for the current decisions.
  const { rows } = useMemo(() => {
    const list: Row[] = []
    const byStart = new Map<number, CodeSuggestionHunk[]>()
    hunks.forEach((h) => byStart.set(h.start, [...(byStart.get(h.start) ?? []), h]))
    const removedBy = new Map<number, CodeSuggestionHunk>()
    hunks.forEach((h) => { for (let k = 0; k < h.remove; k += 1) removedBy.set(h.start + k, h) })
    let revealed = streamed ?? Infinity
    const finalLines: string[] = []
    const emitHunk = (h: CodeSuggestionHunk) => {
      const d = decided[h.id]
      const adds = h.insert
      const shown = d === undefined ? Math.max(0, Math.min(adds.length, revealed)) : adds.length
      if (d === undefined) revealed -= adds.length
      if (d === true) adds.forEach((t, j) => { list.push({ key: `a-${h.id}-${j}`, kind: 'add', text: t, hunk: h.id, settled: true }); finalLines.push(t) })
      else if (d === undefined) {
        for (let j = 0; j < h.remove; j += 1) list.push({ key: `d-${h.id}-${j}`, kind: 'del', text: original[h.start - 1 + j] ?? '', hunk: h.id })
        for (let j = 0; j < shown; j += 1) list.push({ key: `a-${h.id}-${j}`, kind: 'add', text: adds[j], hunk: h.id })
        if (shown >= adds.length) list.push({ key: `bar-${h.id}`, kind: 'bar', text: h.summary ?? '', hunk: h.id })
      }
    }
    for (let i = 1; i <= original.length + 1; i += 1) {
      byStart.get(i)?.forEach((h) => emitHunk(h))
      if (i > original.length) break
      const owner = removedBy.get(i)
      if (!owner) {
        list.push({ key: `c-${i}`, kind: 'ctx', text: original[i - 1] })
        finalLines.push(original[i - 1])
      } else if (decided[owner.id] === false) {
        const j = i - owner.start
        list.push({ key: `d-${owner.id}-${j}`, kind: 'ctx', text: original[i - 1], hunk: owner.id })
        finalLines.push(original[i - 1])
      } else if (decided[owner.id] === undefined) finalLines.push(original[i - 1])
    }
    return { rows: list, finalCode: finalLines.join('\n') }
  }, [hunks, decided, original, streamed])

  const decide = (ids: string[], ok: boolean, label?: string) => {
    if (!ids.length) return
    const next = { ...decided }
    ids.forEach((id) => (next[id] = ok))
    setDecided(next)
    setAnnounce(label ?? `${ids.length} ${ids.length === 1 ? 'change' : 'changes'} ${ok ? 'accepted' : 'rejected'}`)
    if (hunks.every((h) => next[h.id] !== undefined)) {
      const yes = hunks.filter((h) => next[h.id]).map((h) => h.id)
      const no = hunks.filter((h) => !next[h.id]).map((h) => h.id)
      onDone?.(yes)
      // Build the result from the same rules the rows use.
      const lines: string[] = []
      for (let i = 1; i <= original.length + 1; i += 1) {
        hunks.filter((h) => h.start === i && next[h.id]).forEach((h) => lines.push(...h.insert))
        if (i > original.length) break
        const owner = hunks.find((h) => i >= h.start && i < h.start + h.remove)
        if (!owner || !next[owner.id]) lines.push(original[i - 1])
      }
      onResolve?.({ code: lines.join('\n'), accepted: yes, rejected: no })
    }
  }

  const regenerate = () => {
    setDecided({})
    setAnnounce('Generating a new suggestion')
    if (reduced) setStreamed(null)
    else setStreamed(0)
  }
  useInterval(() => {
    setStreamed((n) => {
      if (n === null) return null
      return n + 1 >= totalAdds ? null : n + 1
    })
  }, streaming ? 70 : null)

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && !streaming && pending.length) {
        e.preventDefault()
        decide(pending.map((h) => h.id), true)
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })

  // Reviews itself, then replays, until someone touches it.
  useEffect(() => {
    if (!autoPlay || touched || !inView || streaming || status !== 'ready') return
    const id = window.setTimeout(() => {
      if (pending.length) decide([pending[0].id], true)
      else regenerate()
    }, pending.length ? 2200 : 3400)
    return () => window.clearTimeout(id)
  })

  // Line numbers follow the view: removed lines under review have none.
  let n = 0
  const numbered = rows.map((r) => (r.kind === 'del' ? null : r.kind === 'bar' ? null : ++n))

  const footerState = (() => {
    if (status === 'error') return { icon: <AlertCircle size={16} aria-hidden="true" className={styles.bad} />, text: 'Could not generate a suggestion' }
    if (status === 'empty' || hunks.length === 0) return { icon: <Check size={16} aria-hidden="true" className={styles.ok} />, text: 'No changes suggested' }
    if (streaming) return { icon: <span className={styles.spin} aria-hidden="true" />, text: 'Writing the suggestion' }
    if (done) return { icon: <Check size={16} aria-hidden="true" className={styles.ok} />, text: accepted.length === 0 ? 'All changes rejected' : rejected.length === 0 ? 'All changes applied' : `${accepted.length} accepted, ${rejected.length} rejected` }
    return { icon: <Eye size={16} aria-hidden="true" />, text: `${pending.length} ${pending.length === 1 ? 'change' : 'changes'} to review` }
  })()

  return (
    <section ref={root} className={cx(styles.card, className)} aria-label="Code suggestion" onPointerDown={() => setTouched(true)} onKeyDown={() => setTouched(true)}>
      <header className={styles.head}>
        <span className={styles.mark}>{model.mark ?? <Asterisk />}</span>
        <div>
          <h3 className={styles.title}>{instruction}</h3>
          <p className={styles.model}>{model.name}</p>
        </div>
      </header>

      <div className={styles.panel}>
        <div className={styles.tab}>
          <span className={styles.lang} aria-hidden="true">TS</span>
          <span className={styles.file}>{fileName}</span>
          <span className={styles.dir}>{directory}</span>
          {status === 'ready' && hunks.length > 0 && (
            <span className={styles.counts} aria-label={`${totalAdds} lines added, ${totalDels} lines removed`}>
              <span className={styles.plus}>+{totalAdds}</span>
              <span className={styles.minus}>{'\u2212'}{totalDels}</span>
            </span>
          )}
        </div>
        {status === 'error' ? (
          <div className={styles.errorBox} role="alert">
            <p>{error}</p>
            {onRetry && <Button size="sm" variant="secondary" onClick={onRetry}>Retry</Button>}
          </div>
        ) : (
          <div className={styles.code} role="region" tabIndex={0} aria-label={`Proposed changes to ${fileName}`}>
            <AnimatePresence initial={false}>
              {(status === 'empty' ? original.map((t, i): Row => ({ key: `c-${i}`, kind: 'ctx', text: t })) : rows).map((r, i) => {
                const num = status === 'empty' ? i + 1 : numbered[i]
                if (r.kind === 'bar') {
                  const h = hunks.find((x) => x.id === r.hunk)
                  return (
                    <motion.div key={r.key} className={styles.bar} initial={reduced ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={transitions.collapse}>
                      <div className={styles.barInner}>
                        <span className={styles.summary}>{r.text}</span>
                        <Button size="sm" variant="ghost" aria-label={`Reject change: ${r.text}`} onClick={() => h && decide([h.id], false, `Rejected: ${r.text}`)}>Reject</Button>
                        <Button size="sm" aria-label={`Accept change: ${r.text}`} onClick={() => h && decide([h.id], true, `Accepted: ${r.text}`)}>Accept</Button>
                      </div>
                    </motion.div>
                  )
                }
                return (
                  <motion.div key={r.key} className={styles.row} data-kind={r.kind} data-settled={r.settled || undefined} initial={reduced ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={transitions.collapse}>
                    <div className={styles.line}>
                      <span className={styles.num} aria-hidden="true">{num ?? ''}</span>
                      <span className={styles.sign} aria-hidden="true">{r.kind === 'add' && !r.settled ? '+' : r.kind === 'del' ? '\u2212' : ''}</span>
                      <code className={styles.text}>
                        {r.kind === 'add' && !r.settled && <span className={styles.srOnly}>Added: </span>}
                        {r.kind === 'del' && <span className={styles.srOnly}>Removed: </span>}
                        {highlight(r.text)}
                      </code>
                    </div>
                  </motion.div>
                )
              })}
            </AnimatePresence>
          </div>
        )}
      </div>

      <footer className={styles.foot}>
        <span className={styles.state}>
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span key={footerState.text} className={styles.stateInner} {...(reduced ? {} : fade)}>{footerState.icon}{footerState.text}</motion.span>
          </AnimatePresence>
        </span>
        <span className={styles.actions}>
          {status === 'error' ? (
            onRetry && <Button variant="secondary" onClick={onRetry}>Retry</Button>
          ) : done || status === 'empty' || hunks.length === 0 ? (
            hunks.length > 0 && <Button variant="secondary" onClick={regenerate}><RotateCw size={14} aria-hidden="true" />Regenerate</Button>
          ) : (
            <>
              <Button variant="secondary" disabled={streaming || !pending.length} onClick={() => decide(pending.map((h) => h.id), false)}>Reject all</Button>
              <Button disabled={streaming || !pending.length} onClick={() => decide(pending.map((h) => h.id), true)}>
                Accept all<kbd className={styles.kbd}>Ctrl{'\u21b5'}</kbd>
              </Button>
            </>
          )}
        </span>
      </footer>
      <p className={styles.srOnly} role="status" aria-live="polite">{announce}</p>
    </section>
  )
}

type Scenario = 'suggestion' | 'empty' | 'error'

/** The preview: the suggestion reviewing itself, plus the no changes and error states. */
export function DiffReviewDemo() {
  const [scenario, setScenario] = useState<Scenario>('suggestion')
  const [run, setRun] = useState(0)
  return (
    <div className={styles.demo}>
      <SegmentedControl
        label="Scenario"
        value={scenario}
        onValueChange={(v) => setScenario(v as Scenario)}
        options={[{ value: 'suggestion', label: 'Suggestion' }, { value: 'empty', label: 'No changes' }, { value: 'error', label: 'Error' }]}
      />
      {scenario === 'suggestion' && <DiffReview key={`s${run}`} defaultDecisions={{ a: true, b: true }} autoPlay />}
      {scenario === 'empty' && <DiffReview key="e" status="empty" />}
      {scenario === 'error' && <DiffReview key="x" status="error" onRetry={() => { setRun(run + 1); setScenario('suggestion') }} />}
    </div>
  )
}
