'use client'
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { AnimatePresence, LayoutGroup, motion } from 'motion/react'
import { Check, ChevronRight, FileCode2, MessageSquare, Plus } from 'lucide-react'
import { Button } from '../../components/actions/button/button'
import { InlineCounter } from '../../components/kit/kit'
import { transitions } from '../../design-system/motion/presets'
import { iconSize, duration } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useTimeout } from '../../hooks/use-timers'
import { cx } from '../../utilities/cx'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import { ElasticIndicator } from '../../design-system/motion/indicator'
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
  /** Title, number, branches and author shown in the header at the top. */
  pull?: PullRequest
  /** Changed files, listed in the tab strip in this order. */
  files?: ReviewFile[]
  /** Existing conversations, anchored under a line id. Settled threads start folded. */
  threads?: ReviewThread[]
  /** The person reviewing. New notes and replies are written as them. */
  viewer?: Person
  /** The file shown first. Defaults to the first file with an open conversation. */
  defaultFileId?: string
  /** Called when a line note is added. */
  onComment?: (thread: ReviewThread) => void
  /** Called when a reply is posted. */
  onReply?: (threadId: string, comment: ReviewComment) => void
  /** Called when a conversation is resolved or reopened. */
  onResolve?: (threadId: string, resolved: boolean) => void
  /** Called after a suggestion is applied, with the file's new diff lines. */
  onApplySuggestion?: (thread: ReviewThread, lines: DiffLine[]) => void
  /** Called when a file is marked viewed or not viewed. */
  onViewedChange?: (fileId: string, viewed: boolean) => void
  /** Sends the approval with its pending notes. A rejected promise shows Try again. */
  onSubmitReview?: (review: ReviewSubmission) => void | Promise<void>
  /** Class on the root element. */
  className?: string
}

const adds = (prefix: string, lines: string[]): DiffLine[] => lines.map((text, i) => ({ id: `${prefix}${i + 1}`, kind: 'add', text }))

const sampleFiles: ReviewFile[] = [
  {
    id: 'closure',
    path: 'tide/closure.ts',
    language: 'ts',
    status: 'added',
    lines: [
      { id: 'c-h', kind: 'hunk', oldStart: 0, newStart: 1 },
      ...adds('c', [
        'export const SAFETY_MARGIN_MIN = 15;',
        'const DAY_MIN = 1440;',
        '',
        'export interface Closure {',
        '  start: number;',
        '  end: number;',
        '}',
        '',
        '/**',
        ' * A sailing is skipped when its slot falls inside a closure,',
        ' * widened by a margin on both sides.',
        ' */',
        'export function overlaps(slot: number, closure: Closure) {',
        '  const from = closure.start - SAFETY_MARGIN_MIN;',
        '  const to = closure.end + SAFETY_MARGIN_MIN;',
        '  return slot >= from && slot <= to;',
        '}',
      ]),
    ],
  },
  {
    id: 'sailings',
    path: 'board/sailings.ts',
    language: 'ts',
    status: 'modified',
    lines: [
      { id: 's-h', kind: 'hunk', oldStart: 22, newStart: 22 },
      { id: 's1', kind: 'ctx', text: 'export function visibleSailings(all: Sailing[], closures: Closure[]) {' },
      { id: 's2', kind: 'ctx', text: '  return all.filter((sailing) => {' },
      { id: 's3', kind: 'del', text: '    return sailing.status !== "cancelled";' },
      { id: 's4', kind: 'add', text: '    if (sailing.status === "cancelled") return false;' },
      { id: 's5', kind: 'add', text: '    return !closures.some((c) => overlaps(sailing.slot, c));' },
      { id: 's6', kind: 'ctx', text: '  });' },
      { id: 's7', kind: 'ctx', text: '}' },
    ],
  },
  {
    id: 'closure-test',
    path: 'tide/closure.test.ts',
    language: 'ts',
    status: 'added',
    lines: [
      { id: 't-h', kind: 'hunk', oldStart: 0, newStart: 1 },
      ...adds('t', [
        "import { overlaps } from './closure';",
        '',
        "test('a closure is widened by the margin', () => {",
        '  expect(overlaps(585, { start: 600, end: 660 })).toBe(true);',
        '});',
      ]),
    ],
  },
  {
    id: 'config',
    path: 'board/config.ts',
    language: 'ts',
    status: 'modified',
    lines: [
      { id: 'g-h', kind: 'hunk', oldStart: 4, newStart: 4 },
      { id: 'g1', kind: 'ctx', text: 'export const boardConfig = {' },
      { id: 'g2', kind: 'del', text: '  showClosures: false,' },
      { id: 'g3', kind: 'add', text: '  showClosures: true,' },
      { id: 'g4', kind: 'ctx', text: '};' },
    ],
  },
  {
    id: 'notes',
    path: 'docs/closures.md',
    language: 'md',
    status: 'modified',
    lines: [
      { id: 'n-h', kind: 'hunk', oldStart: 9, newStart: 9 },
      { id: 'n1', kind: 'ctx', text: '## Tide closures' },
      { id: 'n2', kind: 'del', text: 'Sailings during a closure are shown as late.' },
      { id: 'n3', kind: 'add', text: 'Sailings inside a closure, or within fifteen minutes of one, are hidden.' },
    ],
  },
]

const sampleThreads: ReviewThread[] = [
  {
    id: 'thread-margin',
    lineId: 'c11',
    label: 'Lines 10 to 11',
    resolved: true,
    comments: [
      { id: 'c1', author: { name: 'Odalys Wren' }, body: 'Say why a margin exists, nobody will guess it from the number.', when: '3 hours ago' },
      { id: 'c2', author: { name: 'Rhea Lindqvist' }, body: 'Reworded the comment to mention the margin.', when: '2 hours ago' },
    ],
  },
  {
    id: 'thread-midnight',
    lineId: 'c16',
    label: 'Line 16',
    resolved: false,
    comments: [{ id: 'c3', author: { name: 'Tobias Marchetti' }, body: 'Slots are minutes since midnight, so a closure that runs past midnight never matches. Can we compare around the clock instead?', when: '47 minutes ago' }],
    suggestion: { replaces: ['c16'], lines: ['  return (slot - from + DAY_MIN) % DAY_MIN <= (to - from + DAY_MIN) % DAY_MIN;'] },
  },
]

const samplePull: PullRequest = {
  title: 'Hide sailings that fall inside a tide closure',
  number: 204,
  repository: 'quaywell/ferry-board',
  head: 'rhea/tide-skip',
  base: 'main',
  commits: 4,
  author: { name: 'Rhea Lindqvist' },
  opened: '5 hours ago',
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
      return { line, num: null, header: `Old ${line.oldStart}, ${oc} lines. New ${line.newStart}, ${nc} lines.` }
    }
    if (line.kind === 'del') return { line, num: o++ }
    const num = n++
    if (line.kind === 'ctx') o++
    return { line, num }
  })
}

const KEYWORDS = /^(export|const|function|return|async|await|import|from|new|if|else|let|type|interface|test)$/
const TYPES = /^(number|string|boolean|void|Closure|Sailing|Math)$/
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
      exit={reduced ? { opacity: 0 } : { height: 0, opacity: 0 }}
      transition={reduced ? transitions.instant : transitions.collapse}
    >
      <div ref={inner}>{children}</div>
    </motion.div>
  )
}

function Avatar({ name, small = false }: { name: string; small?: boolean }) {
  return <img className={cx(s.avatar, small && s.avatarSm)} src={v2Avatar(name)} alt="" />
}

const kindWord = { add: 'new ', del: 'dropped ', ctx: '' } as const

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
      <textarea ref={area} className={s.field} rows={2} aria-label={`Note on line ${num}`} placeholder="What should change on this line?" value={body} onChange={(e) => setBody(e.target.value)} />
      {suggest && <textarea className={cx(s.field, s.mono)} rows={2} aria-label="Edited version of this line" value={code} onChange={(e) => setCode(e.target.value)} spellCheck={false} />}
      <div className={s.actions}>
        {canSuggest && (
          <button type="button" className={s.chip} aria-pressed={suggest} onClick={() => setSuggest(!suggest)}>
            Suggest an edit
          </button>
        )}
        <span className={s.grow} />
        <Button type="button" variant="ghost" size="xs" className={s.textButton} onClick={onClose}>Cancel</Button>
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
  const swap = reduced ? transitions.instant : transitions.enter
  return (
    <AnimatePresence mode="popLayout" initial={false}>
      {fold ? (
        <motion.button key="fold" type="button" className={s.folded} aria-expanded={false} onClick={onToggle} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: transitions.instant }} transition={swap}>
          <Check size={iconSize.sm} aria-hidden className={s.okIcon} />
          <span>Settled, {thread.label}</span>
          <span className={s.faces}>
            {people.map((p) => <Avatar key={p} name={p} small />)}
          </span>
          <ChevronRight size={iconSize.sm} aria-hidden className={s.chev} />
        </motion.button>
      ) : (
        <motion.div key="open" className={s.thread} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: transitions.instant }} transition={swap}>
          <div className={s.threadHead}>
            <span className={s.muted}>{thread.label}</span>
            {thread.resolved && (
              <Button type="button" variant="ghost" size="xs" className={s.textButton} aria-expanded onClick={onToggle}>
                Fold
              </Button>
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
              <div className={s.suggestionHead}>Edit offered</div>
              {suggestionRows.map((r, i) => (
                <div key={i} className={cx(s.sRow, r.sign === '+' ? s.sAdd : s.sDel)}>
                  <span aria-hidden className={s.sSign}>{r.sign === '+' ? '+' : '−'}</span>
                  <span className={s.sr}>{r.sign === '+' ? 'New line: ' : 'Dropped line: '}</span>
                  <code>{r.text}</code>
                </div>
              ))}
            </div>
          )}
          <div className={s.actions}>
            {thread.suggestion && !thread.resolved && (
              <Button size="sm" disabled={thread.suggestion.applied} onClick={onApply}>
                {thread.suggestion.applied ? <><Check size={iconSize.sm} aria-hidden /> Applied</> : 'Take this edit'}
              </Button>
            )}
            {thread.suggestion && thread.resolved && thread.suggestion.applied && <span className={s.appliedNote}><Check size={iconSize.sm} aria-hidden /> Applied</span>}
            <Button variant="ghost" size="xs" ref={replyButton} type="button" className={s.textButton} aria-expanded={replying} onClick={() => setReplying(!replying)}>
              Answer
            </Button>
            <Button type="button" variant="ghost" size="xs" className={s.textButton} onClick={onResolve}>
              {thread.resolved ? 'Reopen' : 'Settle'}
            </Button>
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
              <textarea ref={replyRef} className={s.field} rows={2} aria-label="Answer" placeholder="Write an answer" value={draft} onChange={(e) => setDraft(e.target.value)} />
              <div className={s.actions}>
                <span className={s.grow} />
                <Button type="button" variant="ghost" size="xs" className={s.textButton} onClick={() => setReplying(false)}>Cancel</Button>
                <Button size="sm" disabled={!draft.trim()} onClick={sendReply}>Post answer</Button>
              </div>
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  )
}

/** A change review in three bands. A header holds the change facts and the Approve button, a strip of file tabs follows with review progress, and the diff fills the width below. Line notes, replies and edits you can take rewrite the diff in place, and the approval button morphs to Approved. */
export function CodeReview({
  pull = samplePull,
  files: filesProp = sampleFiles,
  threads: threadsProp = sampleThreads,
  viewer = { name: 'Corin Ashdown' },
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
    const forward = e.key === 'ArrowDown' || e.key === 'ArrowRight'
    const back = e.key === 'ArrowUp' || e.key === 'ArrowLeft'
    const next = forward ? (i + 1) % files.length : back ? (i - 1 + files.length) % files.length : e.key === 'Home' ? 0 : e.key === 'End' ? last : -1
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
    announce(`${file.path} marked ${v ? 'as reviewed' : 'as not reviewed'}. ${viewed.length + (v ? 1 : -1)} of ${files.length} reviewed.`)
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
    announce(`Note added on line ${meta.num}.`)
  }
  const patch = (id: string, fn: (t: ReviewThread) => ReviewThread) => setThreads((all) => all.map((t) => (t.id === id ? fn(t) : t)))
  const resolve = (t: ReviewThread) => {
    const next = !t.resolved
    patch(t.id, (x) => ({ ...x, resolved: next }))
    setExpanded((e) => e.filter((x) => x !== t.id))
    onResolve?.(t.id, next)
    announce(next ? `Conversation on ${t.label.toLowerCase()} settled.` : `Conversation on ${t.label.toLowerCase()} reopened.`)
  }
  const reply = (t: ReviewThread, body: string) => {
    const c: ReviewComment = { id: `${t.id}-r${++counter.current}`, author: viewer, body, when: 'Just now' }
    patch(t.id, (x) => ({ ...x, comments: [...x.comments, c], pending: true }))
    onReply?.(t.id, c)
    announce('Answer posted.')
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
      announce(`Review approved with ${comments.length} ${comments.length === 1 ? 'note' : 'notes'} sent.`)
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
  const slide = reduced ? 0 : dir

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
    const label = `Note on ${kindWord[line.kind]}line ${num}`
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
            <span className={s.mark} aria-hidden><Plus size={iconSize.xs} /></span>
            <span className={s.num}>{num}</span>
          </button>
          <code className={s.code}>
            <span className={s.sr}>{line.kind === 'add' ? 'New line: ' : line.kind === 'del' ? 'Dropped line: ' : ''}</span>
            <span aria-hidden className={s.sign}>{line.kind === 'add' ? '+' : line.kind === 'del' ? '−' : ' '}</span>
            {highlight(line.text, file.language)}
          </code>
        </div>
      </Band>,
    )
    for (const t of threads.filter((x) => x.lineId === line.id)) {
      items.push(
        <Band key={`t-${t.id}`} track sticky label={t.resolved ? `Settled conversation, ${t.label}` : `Conversation, ${t.label}`}>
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
    <section data-house="" className={cx(s.card, className)} aria-label={`Review of ${pull.title}`}>
      <header className={s.header}>
        <div className={s.headMain}>
          <h2 className={s.title}>
            {pull.title} <span className={s.number}>#{pull.number}</span>
          </h2>
          <p className={s.facts}>
            <Avatar name={pull.author.name} small />
            <span><span className={s.name}>{pull.author.name}</span> opened this {pull.opened} in {pull.repository}.</span>
            <span>{pull.commits} commits from <code className={s.ref}>{pull.head}</code> into <code className={s.ref}>{pull.base}</code>.</span>
          </p>
        </div>
        <div className={s.decision}>
          <AnimatePresence initial={false}>
            {phase === 'done' && (
              <Band key="approved" track>
                <p className={s.approved}>
                  <Check size={iconSize.sm} aria-hidden /> Approved by {viewer.name}, {sent} {sent === 1 ? 'note' : 'notes'} sent.
                </p>
              </Band>
            )}
          </AnimatePresence>
          <p className={s.decisionHint}>{phase === 'error' ? 'The review did not go through.' : phase === 'done' ? 'Nothing more to send.' : 'Your notes are sent with the approval.'}</p>
          <Button className={s.approve} disabled={phase === 'done'} loading={phase === 'pending'} onClick={approve}>
            {phase === 'done' ? <><Check size={iconSize.md} aria-hidden /> Approved</> : phase === 'error' ? 'Try again' : 'Approve'}
          </Button>
        </div>
      </header>

      <div className={s.strip}>
        <LayoutGroup id={uid}>
          <div className={s.tabs} role="tablist" aria-orientation="horizontal" aria-label="Changed files">
            <ElasticIndicator selector='[aria-selected="true"]' className={s.edge} />
            {files.map((f, i) => {
              const active = f.id === file.id
              const open = openCount(f)
              const done = viewed.includes(f.id)
              const cut = f.path.lastIndexOf('/') + 1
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
                  aria-label={`${f.path}${done ? ', reviewed' : ''}${open ? `, ${open} open ${open === 1 ? 'conversation' : 'conversations'}` : ''}`}
                  tabIndex={active ? 0 : -1}
                  className={cx(s.tab, active && s.tabActive)}
                  onClick={() => select(f.id)}
                  onKeyDown={(e) => tabKeys(e, i)}
                >
                  <span className={s.tabInner} aria-hidden>
                    {done ? <Check size={iconSize.sm} /> : <FileCode2 size={iconSize.sm} />}
                    <span className={s.tabName}>{f.path.slice(cut)}</span>
                    {open > 0 && (
                      <span className={s.count}>
                        <MessageSquare size={iconSize.xs} /> {open}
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
            <span className={s.strong}>/{files.length}</span> reviewed
          </span>
          <span className={s.track} role="progressbar" aria-label="Files reviewed" aria-valuemin={0} aria-valuemax={files.length} aria-valuenow={viewed.length}>
            <motion.span className={s.fill} initial={false} animate={{ scaleX: pct }} transition={reduced ? transitions.instant : transitions.spring} />
          </span>
        </div>
      </div>

      <div className={s.split}>
        <div className={s.main}>
          <div className={s.fileBar}>
            <span className={s.path}>
              {file.path.slice(0, slash)}
              <span className={s.fileName}>{file.path.slice(slash)}</span>
            </span>
            {file.status === 'added' && <span className={s.badge}>New file</span>}
            <span className={s.statAdd}>+{stat.a}</span>
            <span className={s.statDel}>−{stat.d}</span>
            <button type="button" role="checkbox" aria-checked={isViewed} className={s.viewed} onClick={toggleViewed}>
              <span className={cx(s.box2, isViewed && s.box2On)} aria-hidden>{isViewed && <Check size={iconSize.xs} />}</span>
              Reviewed
            </button>
          </div>

          <div className={s.scroller} id={panelId} role="tabpanel" aria-labelledby={`${uid}-tab-${file.id}`}>
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={file.id}
                className={s.lines}
                initial={{ opacity: 0, x: slide * 14 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, transition: { duration: duration.instant } }}
                transition={reduced ? transitions.instant : transitions.enter}
              >
                <AnimatePresence initial={false}>{items}</AnimatePresence>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </div>
      <p className={s.sr} role="status" aria-live="polite">{note}</p>
    </section>
  )
}

export default CodeReview
