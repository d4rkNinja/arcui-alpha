'use client'
import { iconSize } from "../../../design-system/tokens/tokens";
import { AnimatePresence, motion } from 'motion/react'
import { AlertCircle, Check, Eye, RotateCw } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval } from '../../../hooks/use-timers'
import { fade, transitions } from '../../../design-system/motion/presets'
import { cx } from '../../../utilities/cx'
import { Button } from '../../actions/button/button'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { kilnMarkPaths } from './diff-review-art'
import styles from './diff-review.module.css'

export interface CodeSuggestionHunk {
  id: string
  /** 1-based line of the original code where the change starts. Pure insertions go before this line. */
  start: number
  /** How many original lines the change removes. */
  remove: number
  /** The lines that replace them. */
  insert: string[]
  /** A short reason shown beside the change in the side list. */
  summary?: string
}
export type Hunk = CodeSuggestionHunk

export const sampleCode = [
  'import type { Firing } from "./types";',
  '',
  'export function slotsLeft(firing: Firing): number {',
  '  const used = firing.pieces.length;',
  '  return firing.shelves - used;',
  '}',
].join('\n')

export const sampleHunks: CodeSuggestionHunk[] = [
  { id: 'a', start: 2, remove: 0, summary: 'Name the load limit and the weight of a bulky piece', insert: ['', 'const MAX_PIECES = 18;', 'const BULKY_WEIGHT = 3;'] },
  {
    id: 'b',
    start: 4,
    remove: 1,
    summary: 'Skip withdrawn pieces and weigh bulky ones as three',
    insert: [
      '  const live = firing.pieces.filter((p) => !p.withdrawn);',
      '  const used = live.reduce((sum, p) => sum + (p.bulky ? BULKY_WEIGHT : 1), 0);',
    ],
  },
  { id: 'c', start: 5, remove: 1, summary: 'Stop at the load limit and never go below zero', insert: ['  const room = Math.min(firing.shelves, MAX_PIECES);', '  return Math.max(0, room - used);'] },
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

/** One aligned row of the comparison: the original line on the left, the line it becomes on the right. */
type Row = {
  key: string
  state: 'ctx' | 'pending' | 'kept' | 'dropped'
  left?: string
  leftNum?: number
  right?: string
  hunk?: string
}

function KilnMark() {
  return (
    <svg className={styles.kiln} viewBox="0 0 16 16" aria-hidden="true">
      {kilnMarkPaths.map((d) => <path key={d} d={d} />)}
    </svg>
  )
}

export interface DiffReviewProps {
  /** The original file text. */
  code?: string
  /** The proposed changes. */
  hunks?: CodeSuggestionHunk[]
  /** File name in the path line. */
  fileName?: string
  /** Folder shown before the file name. */
  directory?: string
  /** What the assistant was asked to do, shown in the header band. */
  instruction?: string
  /** The assistant that wrote the suggestion. */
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

/** An assistant's code edit as a before and after comparison with a list of changes beside it: keep or discard one, or all at once with Ctrl or Cmd plus Enter. */
export function DiffReview({
  code = sampleCode,
  hunks = sampleHunks,
  fileName = 'kiln-slots.ts',
  directory = 'src/studio',
  instruction = 'Cap the kiln load and release withdrawn pieces',
  model = { name: 'Tamper 3', mark: <KilnMark /> },
  status = 'ready',
  error = 'The assistant did not return a valid edit.',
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
  const [active, setActive] = useState<string | null>(null)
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

  // Aligned rows for the current decisions. A change that is still waiting shows the proposed lines on the right.
  const rows = useMemo(() => {
    const list: Row[] = []
    const byStart = new Map<number, CodeSuggestionHunk[]>()
    hunks.forEach((h) => byStart.set(h.start, [...(byStart.get(h.start) ?? []), h]))
    const owned = new Set<number>()
    hunks.forEach((h) => { for (let k = 0; k < h.remove; k += 1) owned.add(h.start + k) })
    let revealed = streamed ?? Infinity
    const emitHunk = (h: CodeSuggestionHunk) => {
      const d = decided[h.id]
      const removed = original.slice(h.start - 1, h.start - 1 + h.remove)
      const shown = d === undefined ? Math.max(0, Math.min(h.insert.length, revealed)) : h.insert.length
      if (d === undefined) revealed -= h.insert.length
      const drafted = d !== undefined || streamed === null || shown > 0 || h.insert.length === 0
      if (!drafted) {
        removed.forEach((t, j) => list.push({ key: `c-${h.start + j}`, state: 'ctx', left: t, leftNum: h.start + j, right: t }))
        return
      }
      const right = d === false ? removed : d === true ? h.insert : h.insert.slice(0, shown)
      const state = d === undefined ? 'pending' : d ? 'kept' : 'dropped'
      const count = Math.max(removed.length, right.length)
      for (let j = 0; j < count; j += 1) {
        list.push({
          key: `h-${h.id}-${j}`,
          state,
          hunk: h.id,
          left: j < removed.length ? removed[j] : undefined,
          leftNum: j < removed.length ? h.start + j : undefined,
          right: j < right.length ? right[j] : undefined,
        })
      }
    }
    for (let i = 1; i <= original.length + 1; i += 1) {
      byStart.get(i)?.forEach((h) => emitHunk(h))
      if (i > original.length) break
      if (!owned.has(i)) list.push({ key: `c-${i}`, state: 'ctx', left: original[i - 1], leftNum: i, right: original[i - 1] })
    }
    return list
  }, [hunks, decided, original, streamed])

  const decide = (ids: string[], ok: boolean, label?: string) => {
    if (!ids.length) return
    const next = { ...decided }
    ids.forEach((id) => (next[id] = ok))
    setDecided(next)
    setAnnounce(label ?? `${ids.length} ${ids.length === 1 ? 'change' : 'changes'} ${ok ? 'kept' : 'discarded'}`)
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
    setAnnounce('Drafting a new suggestion')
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

  const shownRows: Row[] = status === 'empty' ? original.map((t, i): Row => ({ key: `c-${i}`, state: 'ctx', left: t, leftNum: i + 1, right: t })) : rows
  // Right hand numbers follow the lines the file will have.
  let rightCount = 0
  const rightNums = shownRows.map((r) => (r.right === undefined ? null : ++rightCount))

  const stateLine = (() => {
    if (status === 'error') return { icon: <AlertCircle size={iconSize.md} aria-hidden="true" className={styles.bad} />, text: 'Could not draft a suggestion' }
    if (status === 'empty' || hunks.length === 0) return { icon: <Check size={iconSize.md} aria-hidden="true" className={styles.ok} />, text: 'Nothing to change' }
    if (streaming) return { icon: <span className={styles.spin} aria-hidden="true" />, text: 'Drafting the suggestion' }
    if (done) return { icon: <Check size={iconSize.md} aria-hidden="true" className={styles.ok} />, text: accepted.length === 0 ? 'Every change discarded' : rejected.length === 0 ? 'Every change kept' : `${accepted.length} kept, ${rejected.length} discarded` }
    return { icon: <Eye size={iconSize.md} aria-hidden="true" />, text: `${pending.length} ${pending.length === 1 ? 'change' : 'changes'} waiting for you` }
  })()

  const showRail = status === 'ready' && hunks.length > 0

  return (
    <section ref={root} data-house="" className={cx(styles.card, className)} aria-label="Proposed edit" onPointerDown={() => setTouched(true)} onKeyDown={() => setTouched(true)}>
      <header className={styles.head}>
        <div className={styles.headText}>
          <span className={styles.mark}>{model.mark ?? <KilnMark />}</span>
          <div className={styles.titles}>
            <h3 className={styles.title}>{instruction}</h3>
            <p className={styles.model}>
              {model.name}
              <span className={styles.path}>
                <span className={styles.dir}>{directory}/</span>
                <span className={styles.file}>{fileName}</span>
              </span>
            </p>
          </div>
        </div>
        <span className={styles.actions}>
          {status === 'error' ? (
            onRetry && <Button variant="secondary" onClick={onRetry}>Retry</Button>
          ) : (done || status === 'empty' || hunks.length === 0) ? (
            hunks.length > 0 && <Button variant="secondary" onClick={regenerate}><RotateCw size={iconSize.sm} aria-hidden="true" />Draft again</Button>
          ) : null}
        </span>
      </header>

      <div className={styles.body} data-rail={showRail || undefined}>
        {showRail && (
          <aside className={styles.rail} aria-label="Changes">
            <div className={styles.railHead}>
              <div className={styles.railTitle}>
                <h4 className={styles.railHeading}>Changes</h4>
                <span className={styles.counts} aria-label={`${totalAdds} lines added, ${totalDels} lines removed`}>
                  <span className={styles.plus}>+{totalAdds}</span>
                  <span className={styles.minus}>{'\u2212'}{totalDels}</span>
                </span>
              </div>
              <span className={styles.state}>
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.span key={stateLine.text} className={styles.stateInner} {...(reduced ? {} : fade)}>{stateLine.icon}{stateLine.text}</motion.span>
                </AnimatePresence>
              </span>
              {!done && (
                <span className={styles.bulk}>
                  <Button size="sm" variant="secondary" disabled={streaming || !pending.length} onClick={() => decide(pending.map((h) => h.id), false)}>Discard all</Button>
                  <Button size="sm" disabled={streaming || !pending.length} onClick={() => decide(pending.map((h) => h.id), true)}>
                    Keep all<kbd className={styles.kbd}>Ctrl{'\u21b5'}</kbd>
                  </Button>
                </span>
              )}
            </div>
            <ol className={styles.list}>
              {hunks.map((h, index) => {
                const d = decided[h.id]
                const label = h.summary ?? `Change ${index + 1}`
                return (
                  <li key={h.id} className={styles.item} data-decision={d === undefined ? 'waiting' : d ? 'kept' : 'discarded'} data-active={active === h.id || undefined}>
                    <button type="button" className={styles.itemTitle} aria-pressed={active === h.id} onClick={() => setActive(active === h.id ? null : h.id)}>
                      <span className={styles.step}>{index + 1}</span>
                      <span className={styles.summary}>{label}</span>
                    </button>
                    <span className={styles.itemMeta}>
                      <span className={styles.itemCounts}>
                        <span className={styles.plus}>+{h.insert.length}</span>
                        <span className={styles.minus}>{'\u2212'}{h.remove}</span>
                      </span>
                      {d === undefined ? (
                        <span className={styles.choice}>
                          <Button size="sm" variant="ghost" disabled={streaming} aria-label={`Discard change: ${label}`} onClick={() => decide([h.id], false, `Discarded: ${label}`)}>Discard</Button>
                          <Button size="sm" disabled={streaming} aria-label={`Keep change: ${label}`} onClick={() => decide([h.id], true, `Kept: ${label}`)}>Keep</Button>
                        </span>
                      ) : (
                        <span className={styles.chip} data-decision={d ? 'kept' : 'discarded'}>{d ? 'Kept' : 'Discarded'}</span>
                      )}
                    </span>
                  </li>
                )
              })}
            </ol>
            <p className={styles.hint}>Sample suggestion. Nothing is saved.</p>
          </aside>
        )}

        {status === 'error' ? (
          <div className={styles.errorBox} role="alert">
            <p>{error}</p>
            {onRetry && <Button size="sm" variant="secondary" onClick={onRetry}>Retry</Button>}
          </div>
        ) : (
          <div className={styles.compare} role="region" tabIndex={0} aria-label={`Proposed changes to ${fileName}`}>
            <div className={styles.sheet}>
              <div className={styles.columns} aria-hidden="true">
                <span className={styles.columnName}>Before</span>
                <span className={styles.columnName}>After</span>
              </div>
              <AnimatePresence initial={false}>
                {shownRows.map((r, i) => {
                  const edited = r.state === 'pending' || r.state === 'kept'
                  return (
                    <motion.div key={r.key} className={styles.row} data-state={r.state} data-active={(r.hunk && r.hunk === active) || undefined} initial={reduced ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={transitions.collapse}>
                      <div className={styles.cell} data-side="before" data-empty={r.left === undefined || undefined}>
                        <span className={styles.num} aria-hidden="true">{r.leftNum ?? ''}</span>
                        <span className={styles.sign} aria-hidden="true">{edited && r.left !== undefined ? '\u2212' : ''}</span>
                        <code className={styles.text}>
                          {edited && r.left !== undefined && <span className={styles.srOnly}>Deleted line: </span>}
                          {r.left !== undefined ? highlight(r.left) : ''}
                        </code>
                      </div>
                      <div className={styles.cell} data-side="after" data-empty={r.right === undefined || undefined}>
                        <span className={styles.num} aria-hidden="true">{rightNums[i] ?? ''}</span>
                        <span className={styles.sign} aria-hidden="true">{edited && r.right !== undefined ? '+' : ''}</span>
                        <code className={styles.text}>
                          {r.state === 'pending' && r.right !== undefined && <span className={styles.srOnly}>New line: </span>}
                          {r.right !== undefined ? highlight(r.right) : ''}
                        </code>
                      </div>
                    </motion.div>
                  )
                })}
              </AnimatePresence>
            </div>
          </div>
        )}
      </div>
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
        options={[{ value: 'suggestion', label: 'Proposal' }, { value: 'empty', label: 'Already clean' }, { value: 'error', label: 'Error' }]}
      />
      {scenario === 'suggestion' && <DiffReview key={`s${run}`} defaultDecisions={{ a: true, b: true }} autoPlay />}
      {scenario === 'empty' && <DiffReview key="e" status="empty" />}
      {scenario === 'error' && <DiffReview key="x" status="error" onRetry={() => { setRun(run + 1); setScenario('suggestion') }} />}
    </div>
  )
}
