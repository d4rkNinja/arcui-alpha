'use client'
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { AnimatePresence, LayoutGroup, motion } from 'motion/react'
import { Check, ChevronRight, FileCode2, MessageSquare, Plus } from 'lucide-react'
import { Button } from '../../components/actions/button/button'
import { InlineCounter } from '../../components/kit/kit'
import { transitions } from '../../design-system/motion/presets'
import { duration } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useTimeout } from '../../hooks/use-timers'
import { cx } from '../../utilities/cx'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import s from './code-review.module.css'

export interface Person {
  name: string
}
export interface PullRequest {
  title: string
  number: number
  repository: string
  head: string
  base: string
  commits: number
  author: Person
  opened: string
}
export type DiffLine =
  | { id: string; kind: 'hunk'; oldStart: number; newStart: number }
  | { id: string; kind: 'ctx' | 'add' | 'del'; text: string }
export interface ReviewFile {
  id: string
  path: string
  language: 'ts' | 'md'
  status: 'added' | 'modified'
  lines: DiffLine[]
}
export interface ReviewComment {
  id: string
  author: Person
  body: string
  when: string
}
export interface ReviewSuggestion {
  /** Line ids the suggestion replaces. */
  replaces: string[]
  /** New text for those lines. */
  lines: string[]
  applied?: boolean
}
export interface ReviewThread {
  id: string
  lineId: string
  label: string
  comments: ReviewComment[]
  resolved: boolean
  suggestion?: ReviewSuggestion
  /** True until the review is submitted. */
  pending?: boolean
}
export interface ReviewSubmission {
  event: 'approve'
  body: string
  comments: ReviewThread[]
}

export interface CodeReviewProps {
  /** Title, number, branches and author shown in the header. */
  pull?: PullRequest
  /** Changed files, shown as tabs in this order. */
  files?: ReviewFile[]
  /** Existing conversations, anchored under a line id. Resolved threads start folded. */
  threads?: ReviewThread[]
  /** The person reviewing. New comments and replies are written as them. */
  viewer?: Person
  /** The file shown first. Defaults to the first file with an open conversation. */
  defaultFileId?: string
  /** Called when a line comment is added. */
  onComment?: (thread: ReviewThread) => void
  /** Called when a reply is posted. */
  onReply?: (threadId: string, comment: ReviewComment) => void
  /** Called when a conversation is resolved or reopened. */
  onResolve?: (threadId: string, resolved: boolean) => void
  /** Called after a suggestion is applied, with the file's new diff lines. */
  onApplySuggestion?: (thread: ReviewThread, lines: DiffLine[]) => void
  /** Called when a file is marked viewed or not viewed. */
  onViewedChange?: (fileId: string, viewed: boolean) => void
  /** Sends the approval with its pending comments. A rejected promise shows Try again. */
  onSubmitReview?: (review: ReviewSubmission) => void | Promise<void>
  /** Class on the root element. */
  className?: string
}

const text = (lines: string[]): { kind: 'ctx' | 'add' | 'del'; text: string }[] => lines.map((t) => ({ kind: 'add', text: t }))
const adds = (prefix: string, lines: string[]): DiffLine[] => text(lines).map((l, i) => ({ id: `${prefix}${i + 1}`, ...l }))

const sampleFiles: ReviewFile[] = [
  {
    id: 'backoff',
    path: 'src/webhooks/backoff.ts',
    language: 'ts',
    status: 'added',
    lines: [
      { id: 'b-h', kind: 'hunk', oldStart: 0, newStart: 1 },
      ...adds('b', [
        'export const MAX_ATTEMPTS = 8;',
        'const BASE_DELAY_MS = 30_000;',
        '',
        '/**',
        ' * Exponential backoff with full jitter, so retries from many',
        ' * endpoints never land on the queue at the same moment.',
        ' */',
        'export function nextDelay(attempt: number, random = Math.random) {',
        '  const ceiling = BASE_DELAY_MS * 2 ** (attempt - 1);',
        '  return Math.round(random() * ceiling);',
        '}',
      ]),
    ],
  },
  {
    id: 'deliver',
    path: 'src/webhooks/deliver.ts',
    language: 'ts',
    status: 'modified',
    lines: [
      { id: 'd-h', kind: 'hunk', oldStart: 14, newStart: 14 },
      { id: 'd1', kind: 'ctx', text: 'export async function deliver(job: Job) {' },
      { id: 'd2', kind: 'ctx', text: '  const res = await post(job.url, job.body);' },
      { id: 'd3', kind: 'del', text: '  if (!res.ok) throw new Error("failed");' },
      { id: 'd4', kind: 'add', text: '  if (!res.ok) {' },
      { id: 'd5', kind: 'add', text: '    return queue.retry(job, nextDelay(job.attempt));' },
      { id: 'd6', kind: 'add', text: '  }' },
      { id: 'd7', kind: 'ctx', text: '  return res;' },
      { id: 'd8', kind: 'ctx', text: '}' },
    ],
  },
  {
    id: 'deliver-test',
    path: 'src/webhooks/deliver.test.ts',
    language: 'ts',
    status: 'added',
    lines: [
      { id: 't-h', kind: 'hunk', oldStart: 0, newStart: 1 },
      ...adds('t', [
        "import { nextDelay } from './backoff';",
        '',
        "test('delays double with each attempt', () => {",
        '  expect(nextDelay(2, () => 1)).toBe(60_000);',
        '});',
      ]),
    ],
  },
  {
    id: 'queues',
    path: 'src/webhooks/queues.ts',
    language: 'ts',
    status: 'modified',
    lines: [
      { id: 'q-h', kind: 'hunk', oldStart: 3, newStart: 3 },
      { id: 'q1', kind: 'ctx', text: 'export const queue = createQueue({' },
      { id: 'q2', kind: 'del', text: '  attempts: 3,' },
      { id: 'q3', kind: 'add', text: '  attempts: MAX_ATTEMPTS,' },
      { id: 'q4', kind: 'ctx', text: '});' },
    ],
  },
  {
    id: 'readme',
    path: 'docs/webhooks.md',
    language: 'md',
    status: 'modified',
    lines: [
      { id: 'r-h', kind: 'hunk', oldStart: 20, newStart: 20 },
      { id: 'r1', kind: 'ctx', text: '## Retries' },
      { id: 'r2', kind: 'del', text: 'Failed deliveries are retried three times.' },
      { id: 'r3', kind: 'add', text: 'Failed deliveries are retried up to eight times with jitter.' },
    ],
  },
]

const sampleThreads: ReviewThread[] = [
  {
    id: 'thread-docs',
    lineId: 'b7',
    label: 'Lines 4–7',
    resolved: true,
    comments: [
      { id: 'c1', author: { name: 'Hannah Walsh' }, body: 'Worth saying why we add jitter here.', when: '2 h ago' },
      { id: 'c2', author: { name: 'Daniel Kim' }, body: 'Added the doc comment.', when: '1 h ago' },
    ],
  },
  {
    id: 'thread-cap',
    lineId: 'b9',
    label: 'Line 9',
    resolved: false,
    comments: [{ id: 'c3', author: { name: 'Marcus Johnson' }, body: 'Can we cap retries at 15 minutes? The eighth waits over an hour.', when: '38 min ago' }],
    suggestion: { replaces: ['b9'], lines: ['  const ceiling = Math.min(BASE_DELAY_MS * 2 ** (attempt - 1), 15 * 60_000);'] },
  },
]

const samplePull: PullRequest = {
  title: 'Retry failed webhook deliveries with backoff',
  number: 2184,
  repository: 'acme/webhooks',
  head: 'daniel/webhook-backoff',
  base: 'main',
  commits: 4,
  author: { name: 'Daniel Kim' },
  opened: '2 hours ago',
}

/* Line numbers are derived, so edits renumber correctly. */
interface Numbered {
  line: DiffLine
  num: number | null
  header?: string
}
function number(lines: DiffLine[]): Numbered[] {
  let o = 0
  let n = 0
  return lines.map((line, i) => {
    if (line.kind === 'hunk') {
      o = line.oldStart
      n = line.newStart
      let oc = 0
      let nc = 0
      for (let j = i + 1; j < lines.length && lines[j].kind !== 'hunk'; j++) {
        const k = lines[j].kind
        if (k !== 'add') oc++
        if (k !== 'del') nc++
      }
      return { line, num: null, header: `@@ -${line.oldStart},${oc} +${line.newStart},${nc} @@` }
    }
    if (line.kind === 'del') return { line, num: o++ }
    const num = n++
    if (line.kind === 'ctx') o++
    return { line, num }
  })
}

const KEYWORDS = /^(export|const|function|return|async|await|import|from|new|if|else|let|type|interface|test)$/
const TYPES = /^(number|string|boolean|void|Job|Math)$/
function highlight(src: string, language: 'ts' | 'md'): ReactNode {
  if (language === 'md') return src
  const trimmed = src.trimStart()
  if (/^(\/\*|\*|\/\/)/.test(trimmed)) return <span className={s.tComment}>{src}</span>
  const parts = src.split(/(\b[A-Za-z_][\w]*\b|\d[\d_]*|'[^']*'|"[^"]*"|`[^`]*`)/)
  return parts.map((p, i) => {
    if (!p) return null
    if (KEYWORDS.test(p)) return <span key={i} className={s.tKeyword}>{p}</span>
    if (TYPES.test(p)) return <span key={i} className={s.tType}>{p}</span>
    if (/^\d/.test(p)) return <span key={i} className={s.tNumber}>{p}</span>
    if (/^['"`]/.test(p)) return <span key={i} className={s.tString}>{p}</span>
    return p
  })
}

/** A band in the flow of the diff: height and opacity on the collapse spring. */
function Band({ children, track = false, enter = true, sticky = false, label }: { children: ReactNode; track?: boolean; enter?: boolean; sticky?: boolean; label?: string }) {
  const reduced = useReducedMotion()
  const inner = useRef<HTMLDivElement>(null)
  const [h, setH] = useState<number | null>(null)
  useEffect(() => {
    const node = inner.current
    if (!track || !node || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(([entry]) => setH(Math.round(entry.borderBoxSize?.[0]?.blockSize ?? entry.contentRect.height)))
    ro.observe(node)
    return () => ro.disconnect()
  }, [track])
  return (
    <motion.div
      className={cx(s.band, sticky && s.sticky)}
      role={label ? 'group' : undefined}
      aria-label={label}
      initial={enter && !reduced ? { height: 0, opacity: 0 } : false}
      animate={{ height: track && h !== null ? h : 'auto', opacity: 1 }}
      exit={reduced ? { opacity: 0, transition: { duration: 0 } } : { height: 0, opacity: 0 }}
      transition={reduced ? { duration: 0 } : transitions.collapse}
    >
      <div ref={inner}>{children}</div>
    </motion.div>
  )
}

function Avatar({ name, size = 28 }: { name: string; size?: number }) {
  return <img className={s.avatar} src={v2Avatar(name)} alt="" width={size} height={size} style={{ width: size, height: size }} />
}

const kindWord = { add: 'added ', del: 'removed ', ctx: '' } as const

interface BoxProps {
  num: number
  original: string
  canSuggest: boolean
  onPost: (body: string, suggestion: string | null) => void
  onClose: () => void
}
function CommentBox({ num, original, canSuggest, onPost, onClose }: BoxProps) {
  const [body, setBody] = useState('')
  const [suggest, setSuggest] = useState(false)
  const [code, setCode] = useState(original)
  const area = useRef<HTMLTextAreaElement>(null)
  useEffect(() => area.current?.focus(), [])
  const post = () => {
    if (body.trim()) onPost(body.trim(), suggest && code !== original ? code : null)
  }
  const keys = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.stopPropagation()
      onClose()
    } else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault()
      post()
    }
  }
  return (
    <div className={s.box} onKeyDown={keys}>
      <textarea ref={area} className={s.field} rows={2} aria-label={`Comment on line ${num}`} placeholder="Leave a comment" value={body} onChange={(e) => setBody(e.target.value)} />
      {suggest && <textarea className={cx(s.field, s.mono)} rows={2} aria-label="Suggested replacement" value={code} onChange={(e) => setCode(e.target.value)} spellCheck={false} />}
      <div className={s.actions}>
        {canSuggest && (
          <button type="button" className={s.chip} aria-pressed={suggest} onClick={() => setSuggest(!suggest)}>
            Suggest a change
          </button>
        )}
        <span className={s.grow} />
        <button type="button" className={s.textButton} onClick={onClose}>Cancel</button>
        <Button size="sm" disabled={!body.trim()} onClick={post}>Comment</Button>
      </div>
    </div>
  )
}

interface ThreadProps {
  thread: ReviewThread
  expanded: boolean
  suggestionRows: { sign: '+' | '-'; text: string }[]
  onToggle: () => void
  onApply: () => void
  onResolve: () => void
  onReply: (body: string) => void
}
function ThreadView({ thread, expanded, suggestionRows, onToggle, onApply, onResolve, onReply }: ThreadProps) {
  const [replying, setReplying] = useState(false)
  const [draft, setDraft] = useState('')
  const reduced = useReducedMotion()
  const replyRef = useRef<HTMLTextAreaElement>(null)
  const replyButton = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (replying) replyRef.current?.focus()
  }, [replying])
  const fold = thread.resolved && !expanded
  const people = [...new Set(thread.comments.map((c) => c.author.name))]
  const sendReply = () => {
    if (!draft.trim()) return
    onReply(draft.trim())
    setDraft('')
    setReplying(false)
  }
  const swap = reduced ? { duration: 0 } : transitions.enter
  return (
    <AnimatePresence mode="popLayout" initial={false}>
      {fold ? (
        <motion.button key="fold" type="button" className={s.folded} aria-expanded={false} onClick={onToggle} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0 } }} transition={swap}>
          <Check size={14} aria-hidden className={s.okIcon} />
          <span>Resolved · {thread.label}</span>
          <span className={s.faces}>
            {people.map((p) => <Avatar key={p} name={p} size={24} />)}
          </span>
          <ChevronRight size={14} aria-hidden className={s.chev} />
        </motion.button>
      ) : (
        <motion.div key="open" className={s.thread} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0 } }} transition={swap}>
          <div className={s.threadHead}>
            <span className={s.muted}>{thread.label}</span>
            {thread.resolved && (
              <button type="button" className={s.textButton} aria-expanded onClick={onToggle}>
                Fold
              </button>
            )}
          </div>
          {thread.comments.map((c) => (
            <div key={c.id} className={s.comment}>
              <Avatar name={c.author.name} />
              <div>
                <div className={s.who}>
                  <span className={s.name}>{c.author.name}</span> <span className={s.muted}>{c.when}</span>
                </div>
                <p className={s.body}>{c.body}</p>
              </div>
            </div>
          ))}
          {thread.suggestion && (
            <div className={s.suggestion}>
              <div className={s.suggestionHead}>Suggested change</div>
              {suggestionRows.map((r, i) => (
                <div key={i} className={cx(s.sRow, r.sign === '+' ? s.sAdd : s.sDel)}>
                  <span aria-hidden className={s.sSign}>{r.sign === '+' ? '+' : '−'}</span>
                  <span className={s.sr}>{r.sign === '+' ? 'Added: ' : 'Removed: '}</span>
                  <code>{r.text}</code>
                </div>
              ))}
            </div>
          )}
          <div className={s.actions}>
            {thread.suggestion && !thread.resolved && (
              <Button size="sm" disabled={thread.suggestion.applied} onClick={onApply}>
                {thread.suggestion.applied ? <><Check size={14} aria-hidden /> Applied</> : 'Apply suggestion'}
              </Button>
            )}
            {thread.suggestion && thread.resolved && thread.suggestion.applied && <span className={s.appliedNote}><Check size={14} aria-hidden /> Applied</span>}
            <button ref={replyButton} type="button" className={s.textButton} aria-expanded={replying} onClick={() => setReplying(!replying)}>
              Reply
            </button>
            <button type="button" className={s.textButton} onClick={onResolve}>
              {thread.resolved ? 'Reopen' : 'Resolve'}
            </button>
          </div>
          {replying && (
            <div
              className={s.reply}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.stopPropagation()
                  setReplying(false)
                  replyButton.current?.focus()
                } else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                  e.preventDefault()
                  sendReply()
                }
              }}
            >
              <textarea ref={replyRef} className={s.field} rows={2} aria-label="Reply" placeholder="Reply" value={draft} onChange={(e) => setDraft(e.target.value)} />
              <div className={s.actions}>
                <span className={s.grow} />
                <button type="button" className={s.textButton} onClick={() => setReplying(false)}>Cancel</button>
                <Button size="sm" disabled={!draft.trim()} onClick={sendReply}>Reply</Button>
              </div>
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  )
}

/** A pull request review in one card: file tabs with viewed progress, a tinted diff with line comments, suggestions that rewrite the diff, and an approve button that morphs to Approved. */
export function CodeReview({
  pull = samplePull,
  files: filesProp = sampleFiles,
  threads: threadsProp = sampleThreads,
  viewer = { name: 'Olivia Bennett' },
  defaultFileId,
  onComment,
  onReply,
  onResolve,
  onApplySuggestion,
  onViewedChange,
  onSubmitReview,
  className,
}: CodeReviewProps) {
  const uid = useId()
  const reduced = useReducedMotion()
  const later = useTimeout()
  const [files, setFiles] = useState(filesProp)
  const [threads, setThreads] = useState(threadsProp)
  const [fileId, setFileId] = useState(() => defaultFileId ?? filesProp.find((f) => threadsProp.some((t) => !t.resolved && f.lines.some((l) => l.id === t.lineId)))?.id ?? filesProp[0]?.id ?? '')
  const [dir, setDir] = useState(1)
  const [viewed, setViewed] = useState<string[]>([])
  const [box, setBox] = useState<string | null>(null)
  const [expanded, setExpanded] = useState<string[]>([])
  const [fresh, setFresh] = useState<string[]>([])
  const [focusLine, setFocusLine] = useState<string | null>(null)
  const [phase, setPhase] = useState<'idle' | 'pending' | 'done' | 'error'>('idle')
  const [note, setNote] = useState('')
  const [sent, setSent] = useState(0)
  const counter = useRef(0)
  const alive = useRef(true)
  const gutters = useRef(new Map<string, HTMLButtonElement>())
  const tabs = useRef(new Map<string, HTMLButtonElement>())
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  const file = files.find((f) => f.id === fileId) ?? files[0]
  const rows = useMemo(() => (file ? number(file.lines) : []), [file])
  const info = useMemo(() => {
    const map = new Map<string, { num: number; kind: 'ctx' | 'add' | 'del'; text: string }>()
    for (const f of files) for (const r of number(f.lines)) if (r.line.kind !== 'hunk' && r.num !== null) map.set(r.line.id, { num: r.num, kind: r.line.kind, text: r.line.text })
    return map
  }, [files])
  const commentable = rows.filter((r) => r.line.kind !== 'hunk').map((r) => r.line.id)
  const currentFocus = focusLine && commentable.includes(focusLine) ? focusLine : commentable[0]
  const openCount = (f: ReviewFile) => threads.filter((t) => !t.resolved && f.lines.some((l) => l.id === t.lineId)).length

  const announce = (m: string) => setNote(m)
  const select = (id: string) => {
    if (id === fileId) return
    setDir(files.findIndex((f) => f.id === id) >= files.findIndex((f) => f.id === fileId) ? 1 : -1)
    setFileId(id)
    setBox(null)
    setFresh([])
    setFocusLine(null)
  }
  const tabKeys = (e: KeyboardEvent, i: number) => {
    const last = files.length - 1
    const next = e.key === 'ArrowRight' ? (i + 1) % files.length : e.key === 'ArrowLeft' ? (i - 1 + files.length) % files.length : e.key === 'Home' ? 0 : e.key === 'End' ? last : -1
    if (next < 0) return
    e.preventDefault()
    select(files[next].id)
    tabs.current.get(files[next].id)?.focus()
  }
  const isViewed = file ? viewed.includes(file.id) : false
  const toggleViewed = () => {
    if (!file) return
    const v = !isViewed
    setViewed(v ? [...viewed, file.id] : viewed.filter((x) => x !== file.id))
    onViewedChange?.(file.id, v)
    announce(`${file.path} marked ${v ? 'viewed' : 'not viewed'}. ${viewed.length + (v ? 1 : -1)} of ${files.length} viewed.`)
  }

  const gutterKeys = (e: KeyboardEvent, id: string) => {
    const i = commentable.indexOf(id)
    const next = e.key === 'ArrowDown' ? i + 1 : e.key === 'ArrowUp' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? commentable.length - 1 : null
    if (next === null || next < 0 || next >= commentable.length) return
    e.preventDefault()
    setFocusLine(commentable[next])
    gutters.current.get(commentable[next])?.focus()
  }
  const closeBox = (id: string) => {
    setBox(null)
    gutters.current.get(id)?.focus()
  }
  const postComment = (lineId: string, body: string, suggestion: string | null) => {
    const meta = info.get(lineId)
    if (!meta) return
    const id = `new-${++counter.current}`
    const thread: ReviewThread = {
      id,
      lineId,
      label: `Line ${meta.num}`,
      resolved: false,
      pending: true,
      comments: [{ id: `${id}-c`, author: viewer, body, when: 'Just now' }],
      suggestion: suggestion !== null ? { replaces: [lineId], lines: [suggestion] } : undefined,
    }
    setThreads([...threads, thread])
    setBox(null)
    onComment?.(thread)
    announce(`Comment added on line ${meta.num}.`)
  }
  const patch = (id: string, fn: (t: ReviewThread) => ReviewThread) => setThreads((all) => all.map((t) => (t.id === id ? fn(t) : t)))
  const resolve = (t: ReviewThread) => {
    const next = !t.resolved
    patch(t.id, (x) => ({ ...x, resolved: next }))
    setExpanded((e) => e.filter((x) => x !== t.id))
    onResolve?.(t.id, next)
    announce(next ? `Conversation on ${t.label.toLowerCase()} resolved.` : `Conversation on ${t.label.toLowerCase()} reopened.`)
  }
  const reply = (t: ReviewThread, body: string) => {
    const c: ReviewComment = { id: `${t.id}-r${++counter.current}`, author: viewer, body, when: 'Just now' }
    patch(t.id, (x) => ({ ...x, comments: [...x.comments, c], pending: true }))
    onReply?.(t.id, c)
    announce('Reply posted.')
  }
  const apply = (t: ReviewThread) => {
    const sug = t.suggestion
    if (!sug || sug.applied) return
    const target = files.find((f) => f.lines.some((l) => l.id === sug.replaces[0]))
    if (!target) return
    const created: DiffLine[] = sug.lines.map((tx, i) => ({ id: `${t.id}-n${i + 1}`, kind: 'add', text: tx }))
    const lastId = sug.replaces[sug.replaces.length - 1]
    const nextLines: DiffLine[] = []
    for (const l of target.lines) {
      if (!sug.replaces.includes(l.id)) nextLines.push(l)
      else {
        if (l.kind === 'ctx') nextLines.push({ ...l, kind: 'del' })
        if (l.id === lastId) nextLines.push(...created)
      }
    }
    const anchor = created[created.length - 1]?.id ?? t.lineId
    setFiles(files.map((f) => (f.id === target.id ? { ...f, lines: nextLines } : f)))
    setFresh(created.map((c) => c.id))
    setThreads((all) => all.map((x) => (x.id === t.id ? { ...x, lineId: anchor, suggestion: { ...sug, applied: true } } : sug.replaces.includes(x.lineId) ? { ...x, lineId: anchor } : x)))
    onApplySuggestion?.({ ...t, lineId: anchor, suggestion: { ...sug, applied: true } }, nextLines)
    announce('Suggestion applied to the diff.')
    later(() => {
      setThreads((all) => all.map((x) => (x.id === t.id ? { ...x, resolved: true } : x)))
      onResolve?.(t.id, true)
    }, duration.considered * 1000 * 2)
  }
  const suggestionRows = (t: ReviewThread) => {
    const sug = t.suggestion
    if (!sug) return []
    const old = sug.applied ? [] : sug.replaces.map((id) => info.get(id)?.text).filter((x): x is string => x !== undefined)
    const original = sug.applied ? [] : old.map((tx) => ({ sign: '-' as const, text: tx }))
    return [...original, ...sug.lines.map((tx) => ({ sign: '+' as const, text: tx }))]
  }

  const approve = async () => {
    setPhase('pending')
    const comments = threads.filter((t) => t.pending)
    try {
      if (onSubmitReview) await onSubmitReview({ event: 'approve', body: '', comments })
      else await new Promise<void>((resolveWait) => later(resolveWait, duration.considered * 1000 * 3))
      if (!alive.current) return
      setThreads((all) => all.map((t) => ({ ...t, pending: false })))
      setSent(comments.length)
      setPhase('done')
      announce(`Review approved with ${comments.length} ${comments.length === 1 ? 'comment' : 'comments'}.`)
    } catch {
      if (alive.current) {
        setPhase('error')
        announce('Could not submit the review.')
      }
    }
  }

  const stat = useMemo(() => {
    let a = 0
    let d = 0
    for (const l of file?.lines ?? []) {
      if (l.kind === 'add') a++
      if (l.kind === 'del') d++
    }
    return { a, d }
  }, [file])
  const slash = file ? file.path.lastIndexOf('/') + 1 : 0

  if (!file) return null
  const panelId = `${uid}-panel`
  const pct = files.length ? viewed.length / files.length : 0
  const slide = reduced ? 0 : 14 * dir

  const items: ReactNode[] = []
  rows.forEach(({ line, num, header }) => {
    if (line.kind === 'hunk') {
      items.push(
        <Band key={line.id} enter={false}>
          <div className={s.hunk}>{header}</div>
        </Band>,
      )
      return
    }
    const isFresh = fresh.includes(line.id)
    const label = `Comment on ${kindWord[line.kind]}line ${num}`
    const open = box === line.id
    items.push(
      <Band key={line.id} enter={isFresh}>
        <div className={cx(s.row, s[line.kind], isFresh && s.fresh)}>
          <button
            type="button"
            ref={(n) => {
              if (n) gutters.current.set(line.id, n)
              else gutters.current.delete(line.id)
            }}
            className={s.gutter}
            aria-label={label}
            aria-expanded={open}
            tabIndex={currentFocus === line.id ? 0 : -1}
            onFocus={() => setFocusLine(line.id)}
            onKeyDown={(e) => gutterKeys(e, line.id)}
            onClick={() => setBox(open ? null : line.id)}
          >
            <span className={s.mark} aria-hidden><Plus size={12} /></span>
            <span className={s.num}>{num}</span>
          </button>
          <code className={s.code}>
            <span className={s.sr}>{line.kind === 'add' ? 'Added: ' : line.kind === 'del' ? 'Removed: ' : ''}</span>
            <span aria-hidden className={s.sign}>{line.kind === 'add' ? '+' : line.kind === 'del' ? '−' : ' '}</span>
            {highlight(line.text, file.language)}
          </code>
        </div>
      </Band>,
    )
    for (const t of threads.filter((x) => x.lineId === line.id)) {
      items.push(
        <Band key={`t-${t.id}`} track sticky label={t.resolved ? `Resolved conversation, ${t.label}` : `Conversation, ${t.label}`}>
          <ThreadView
            thread={t}
            expanded={expanded.includes(t.id)}
            suggestionRows={suggestionRows(t)}
            onToggle={() => setExpanded(expanded.includes(t.id) ? expanded.filter((x) => x !== t.id) : [...expanded, t.id])}
            onApply={() => apply(t)}
            onResolve={() => resolve(t)}
            onReply={(b) => reply(t, b)}
          />
        </Band>,
      )
    }
    if (open && num !== null) {
      items.push(
        <Band key={`box-${line.id}`} track sticky>
          <CommentBox num={num} original={line.kind === 'del' ? '' : line.text} canSuggest={line.kind !== 'del'} onPost={(b, sg) => postComment(line.id, b, sg)} onClose={() => closeBox(line.id)} />
        </Band>,
      )
    }
  })

  return (
    <section className={cx(s.card, className)} aria-label={`Review of ${pull.title}`}>
      <header className={s.header}>
        <div className={s.titleBlock}>
          <h2 className={s.title}>
            {pull.title} <span className={s.number}>#{pull.number}</span>
          </h2>
          <p className={s.meta}>
            <Avatar name={pull.author.name} size={24} />
            <span title={`Opened ${pull.opened} in ${pull.repository}`}>
              <span className={s.name}>{pull.author.name}</span> wants to merge {pull.commits} commits into
            </span>
            <code className={s.ref}>{pull.base}</code>
            <span>from</span>
            <code className={s.ref}>{pull.head}</code>
          </p>
        </div>
        <Button className={s.approve} disabled={phase === 'done'} loading={phase === 'pending'} onClick={approve}>
          {phase === 'done' ? <><Check size={16} aria-hidden /> Approved</> : phase === 'error' ? 'Try again' : 'Approve'}
        </Button>
      </header>

      <AnimatePresence initial={false}>
        {phase === 'done' && (
          <Band key="approved" track>
            <p className={s.approved}>
              <Check size={14} aria-hidden /> Approved by {viewer.name} with {sent} {sent === 1 ? 'comment' : 'comments'}.
            </p>
          </Band>
        )}
      </AnimatePresence>

      <div className={s.tabsRow}>
        <LayoutGroup id={uid}>
          <div className={s.tabs} role="tablist" aria-label="Changed files">
            {files.map((f, i) => {
              const active = f.id === file.id
              const open = openCount(f)
              const done = viewed.includes(f.id)
              const name = f.path.slice(f.path.lastIndexOf('/') + 1)
              return (
                <button
                  key={f.id}
                  ref={(n) => {
                    if (n) tabs.current.set(f.id, n)
                    else tabs.current.delete(f.id)
                  }}
                  type="button"
                  role="tab"
                  id={`${uid}-tab-${f.id}`}
                  aria-selected={active}
                  aria-controls={panelId}
                  aria-label={`${f.path}${done ? ', viewed' : ''}${open ? `, ${open} open ${open === 1 ? 'conversation' : 'conversations'}` : ''}`}
                  tabIndex={active ? 0 : -1}
                  className={cx(s.tab, active && s.tabActive)}
                  onClick={() => select(f.id)}
                  onKeyDown={(e) => tabKeys(e, i)}
                >
                  {active && <motion.span layoutId="tab-pill" className={s.pill} transition={reduced ? { duration: 0 } : transitions.morph} />}
                  <span className={s.tabInner} aria-hidden>
                    {done ? <Check size={14} /> : <FileCode2 size={14} />}
                    <span>{name}</span>
                    {open > 0 && (
                      <span className={s.count}>
                        <MessageSquare size={12} /> {open}
                      </span>
                    )}
                  </span>
                </button>
              )
            })}
          </div>
        </LayoutGroup>
        <div className={s.progress}>
          <span className={s.progressText}>
            <strong className={s.strong}><InlineCounter value={viewed.length} /></strong>
            <span className={s.strong}>/{files.length}</span> viewed
          </span>
          <span className={s.track} role="progressbar" aria-label="Files viewed" aria-valuemin={0} aria-valuemax={files.length} aria-valuenow={viewed.length}>
            <motion.span className={s.fill} initial={false} animate={{ scaleX: pct }} transition={reduced ? { duration: 0 } : transitions.spring} />
          </span>
        </div>
      </div>

      <div className={s.fileBar}>
        <span className={s.path}>
          {file.path.slice(0, slash)}
          <span className={s.fileName}>{file.path.slice(slash)}</span>
        </span>
        {file.status === 'added' && <span className={s.badge}>New</span>}
        <span className={s.statAdd}>+{stat.a}</span>
        <span className={s.statDel}>−{stat.d}</span>
        <button type="button" role="checkbox" aria-checked={isViewed} className={s.viewed} onClick={toggleViewed}>
          <span className={cx(s.box2, isViewed && s.box2On)} aria-hidden>{isViewed && <Check size={12} />}</span>
          Viewed
        </button>
      </div>

      <div className={s.scroller} id={panelId} role="tabpanel" aria-labelledby={`${uid}-tab-${file.id}`}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={file.id}
            className={s.lines}
            initial={{ opacity: 0, x: slide }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, transition: { duration: reduced ? 0 : duration.instant } }}
            transition={reduced ? { duration: 0 } : transitions.enter}
          >
            <AnimatePresence initial={false}>{items}</AnimatePresence>
          </motion.div>
        </AnimatePresence>
      </div>
      <p className={s.sr} role="status" aria-live="polite">{note}</p>
    </section>
  )
}

export default CodeReview
