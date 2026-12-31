'use client'
import { duration, iconSize } from "../../../design-system/tokens/tokens";
import { AnimatePresence, motion } from 'motion/react'
import { AlertCircle, Check, FileCode2, RotateCw, Sparkles, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval } from '../../../hooks/use-timers'
import { collapse, fade, transitions } from '../../../design-system/motion/presets'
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
  /** A short reason shown above the change. */
  summary?: string
}
export type Hunk = CodeSuggestionHunk

export const sampleCode = [
  'import type { Invoice } from "./types";',
  '',
  'export async function fetchInvoice(id: string): Promise<Invoice> {',
  '  const res = await fetch(`/api/invoices/${id}`);',
  '  if (!res.ok) throw new Error("Invoice failed");',
  '  return res.json();',
  '}',
].join('\n')

export const sampleHunks: CodeSuggestionHunk[] = [
  { id: 'a', start: 2, remove: 0, summary: 'Set a limit on attempts', insert: ['import { sleep } from "./sleep";', '', 'const MAX_ATTEMPTS = 4;'] },
  {
    id: 'b',
    start: 4,
    remove: 1,
    summary: 'Retry rate limited requests with backoff',
    insert: [
      '  let res = await fetch(`/api/invoices/${id}`);',
      '  for (let n = 1; n < MAX_ATTEMPTS && res.status === 429; n++) {',
      '    await sleep(250 * 2 ** n);',
      '    res = await fetch(`/api/invoices/${id}`);',
      '  }',
    ],
  },
  { id: 'c', start: 5, remove: 1, summary: 'Say which invoice failed', insert: ['  if (!res.ok) throw new Error(`Invoice ${id}: ${res.status}`);'] },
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

/** One line of the merged view. `add` and `del` are still waiting for a decision. */
type Line = { key: string; kind: 'ctx' | 'add' | 'del'; text: string } | { key: string; kind: 'bar'; hunk: CodeSuggestionHunk }
export interface DiffReviewProps {
  /** The original file text. */
  code?: string
  /** The proposed changes. */
  hunks?: CodeSuggestionHunk[]
  /** File name in the panel header. */
  fileName?: string
  /** Folder shown before the file name. */
  directory?: string
  /** What the assistant was asked to do, shown as the title. */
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

/** An assistant's code edit as inline diff hunks in one editor panel: accept or reject each, or all at once with Ctrl or Cmd plus Enter. Decided hunks fold into the file. */
export function DiffReview({
  code = sampleCode,
  hunks = sampleHunks,
  fileName = 'fetch-invoice.ts',
  directory = 'src/billing',
  instruction = 'Retry invoice requests with backoff',
  model = { name: 'Assistant' },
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

  // The merged file for the current decisions. A waiting change shows the old lines above the new ones.
  const lines = useMemo(() => {
    const list: Line[] = []
    let revealed = streamed ?? Infinity
    const owned = new Set<number>()
    hunks.forEach((h) => { for (let k = 0; k < h.remove; k += 1) owned.add(h.start + k) })
    for (let i = 1; i <= original.length + 1; i += 1) {
      hunks.filter((h) => h.start === i).forEach((h) => {
        const d = decided[h.id]
        const removed = original.slice(h.start - 1, h.start - 1 + h.remove)
        const shown = d === undefined ? Math.max(0, Math.min(h.insert.length, revealed)) : h.insert.length
        if (d === undefined) revealed -= h.insert.length
        const drafted = d !== undefined || streamed === null || shown > 0
        if (d === undefined && drafted) list.push({ key: `bar-${h.id}`, kind: 'bar', hunk: h })
        if (d !== true) removed.forEach((text, j) => list.push({ key: `h-${h.id}-del-${j}`, kind: d === undefined && drafted ? 'del' : 'ctx', text }))
        if (d !== false) h.insert.slice(0, shown).forEach((text, j) => list.push({ key: `h-${h.id}-add-${j}`, kind: d === undefined ? 'add' : 'ctx', text }))
      })
      if (i <= original.length && !owned.has(i)) list.push({ key: `c-${i}`, kind: 'ctx', text: original[i - 1] })
    }
    return list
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

  // Keep focus in the panel when the button that had it folds away.
  const decideOne = (h: CodeSuggestionHunk, ok: boolean, label: string) => {
    decide([h.id], ok, `${ok ? 'Accepted' : 'Rejected'}: ${label}`)
    const next = pending.find((x) => x.id !== h.id)
    window.requestAnimationFrame(() => root.current?.querySelector<HTMLElement>(next ? `[data-accept="${CSS.escape(next.id)}"]` : '[data-again]')?.focus({ preventScroll: true }))
  }

  const shown: Line[] = status === 'empty' ? original.map((text, i): Line => ({ key: `c-${i + 1}`, kind: 'ctx', text })) : lines
  let number = 0
  const numbers = shown.map((l) => (l.kind === 'ctx' || l.kind === 'add' ? ++number : null))
  const reviewing = status === 'ready' && hunks.length > 0

  const summary = status === 'error' ? 'No suggestion'
    : !reviewing ? 'Nothing to change'
      : streaming ? 'Writing the suggestion'
        : done ? (accepted.length === 0 ? 'Every change rejected' : rejected.length === 0 ? 'Every change accepted' : `${accepted.length} accepted, ${rejected.length} rejected`)
          : `${pending.length} ${pending.length === 1 ? 'change' : 'changes'} to review`
  const motionProps = reduced ? { initial: false as const, exit: { opacity: 0, transition: transitions.instant } } : collapse

  return (
    <section ref={root} data-house="" className={cx(styles.card, className)} aria-label="Proposed edit" onPointerDown={() => setTouched(true)} onKeyDown={() => setTouched(true)}>
      <header className={styles.head}>
        <span className={styles.mark} aria-hidden="true">{model.mark ?? <Sparkles size={iconSize.md} />}</span>
        <div className={styles.titles}>
          <h3 className={styles.title}>{instruction}</h3>
          <p className={styles.model}>Suggested by {model.name}</p>
        </div>
      </header>

      <div className={styles.editor}>
        <div className={styles.fileBar}>
          <FileCode2 size={iconSize.md} aria-hidden="true" />
          <span className={styles.path}><span className={styles.dir}>{directory}/</span>{fileName}</span>
          {reviewing && (
            <span className={styles.counts}>
              <span className={styles.plus}>+{totalAdds}<span className={styles.srOnly}> lines added</span></span>
              <span className={styles.minus}>{'\u2212'}{totalDels}<span className={styles.srOnly}> lines removed</span></span>
            </span>
          )}
        </div>

        {status === 'error' ? (
          <div className={styles.errorBox} role="alert">
            <AlertCircle size={iconSize.md} aria-hidden="true" />
            <p>{error}</p>
          </div>
        ) : (
          <div className={styles.code} role="region" tabIndex={0} aria-label={`Proposed changes to ${fileName}`}>
            <AnimatePresence initial={false}>
              {shown.map((l, i) => (
                <motion.div key={l.key} className={styles.clip} {...motionProps}>
                  {l.kind === 'bar' ? (
                    <div className={styles.bar}>
                      <span className={styles.why}>{l.hunk.summary ?? 'Change'}</span>
                      <span className={styles.choice}>
                        <Button size="sm" variant="ghost" disabled={streaming} aria-label={`Reject change: ${l.hunk.summary ?? l.hunk.id}`} onClick={() => decideOne(l.hunk, false, l.hunk.summary ?? 'change')}><X size={iconSize.sm} aria-hidden="true" />Reject</Button>
                        <Button size="sm" variant="secondary" disabled={streaming} data-accept={l.hunk.id} aria-label={`Accept change: ${l.hunk.summary ?? l.hunk.id}`} onClick={() => decideOne(l.hunk, true, l.hunk.summary ?? 'change')}><Check size={iconSize.sm} aria-hidden="true" />Accept</Button>
                      </span>
                    </div>
                  ) : (
                    <div className={styles.line} data-kind={l.kind}>
                      <span className={styles.num} aria-hidden="true">{numbers[i] ?? ''}</span>
                      <span className={styles.sign} aria-hidden="true">{l.kind === 'add' ? '+' : l.kind === 'del' ? '\u2212' : ''}</span>
                      <code className={styles.text}>
                        {l.kind !== 'ctx' && <span className={styles.srOnly}>{l.kind === 'add' ? 'New line: ' : 'Removed line: '}</span>}
                        {highlight(l.text)}
                      </code>
                    </div>
                  )}
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        )}
      </div>

      <footer className={styles.foot}>
        <span className={styles.state}>
          {streaming ? <span className={styles.spin} aria-hidden="true" /> : status === 'error' ? <AlertCircle size={iconSize.md} aria-hidden="true" className={styles.bad} /> : done || !reviewing ? <Check size={iconSize.md} aria-hidden="true" className={styles.ok} /> : null}
          <AnimatePresence mode="popLayout" initial={false}>
            {/* The old sentence leaves before the new one appears, so the two are never read on top of each other. */}
            <motion.span key={summary} {...(reduced ? {} : { ...fade, exit: { opacity: 0, transition: transitions.instant }, transition: { ...transitions.enter, delay: duration.instant } })}>{summary}</motion.span>
          </AnimatePresence>
        </span>
        <span className={styles.actions}>
          {status === 'error' ? (
            onRetry && <Button key="retry" variant="secondary" onClick={onRetry}><RotateCw size={iconSize.sm} aria-hidden="true" />Retry</Button>
          ) : !reviewing || done ? (
            hunks.length > 0 && <Button key="again" variant="secondary" data-again="" onClick={regenerate}><RotateCw size={iconSize.sm} aria-hidden="true" />Suggest again</Button>
          ) : (
            <>
              <Button key="reject" variant="ghost" disabled={streaming} onClick={() => decide(pending.map((h) => h.id), false)}>Reject all</Button>
              <Button key="accept" disabled={streaming} aria-keyshortcuts="Control+Enter Meta+Enter" onClick={() => decide(pending.map((h) => h.id), true)}>Accept all<kbd className={styles.kbd} aria-hidden="true">Ctrl {'\u21b5'}</kbd></Button>
            </>
          )}
        </span>
      </footer>
      <p className={styles.srOnly} role="status" aria-live="polite">{announce}</p>
    </section>
  )
}

type Scenario = 'suggestion' | 'empty' | 'error'

/** The preview: the suggestion reviewing itself until touched, plus the no changes and error states. */
export function DiffReviewDemo() {
  const [scenario, setScenario] = useState<Scenario>('suggestion')
  const [run, setRun] = useState(0)
  return (
    <div className={styles.demo}>
      {scenario === 'suggestion' && <DiffReview key={`s${run}`} autoPlay />}
      {scenario === 'empty' && <DiffReview key="e" status="empty" />}
      {scenario === 'error' && <DiffReview key="x" status="error" onRetry={() => { setRun(run + 1); setScenario('suggestion') }} />}
      <SegmentedControl
        label="Scenario"
        value={scenario}
        onValueChange={(v) => setScenario(v as Scenario)}
        options={[{ value: 'suggestion', label: 'Suggestion' }, { value: 'empty', label: 'No changes' }, { value: 'error', label: 'Error' }]}
      />
      <p className={styles.note}>Sample suggestion. Nothing is saved.</p>
    </div>
  )
}
