'use client'
import { AnimatePresence, MotionConfig, motion } from 'motion/react'
import { Check, CircleAlert, Redo2, Sparkles, Square, Undo2, X } from 'lucide-react'
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useInterval, useTimeout } from '../../hooks/use-timers'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import s from './inline-ai-edit.module.css'

export interface EditorDocument {
  title: string
  paragraphs: string[]
}
export interface QuickAction {
  id: string
  label: string
  /** The instruction sent to the model. */
  instruction: string
}
export interface EditRequest {
  /** The selected text to rewrite. */
  text: string
  instruction: string
  /** Quick action id, when one was used. */
  action?: string
  /** Paragraph text before and after the selection. */
  before: string
  after: string
  paragraph: number
}
export interface CompletionRequest {
  text: string
  paragraph: number
  before: string
}

const sampleDocument: EditorDocument = {
  title: 'Offline mode launch plan',
  paragraphs: [
    'We are going to be launching offline mode for the Field app on October 14.',
    'Crews in rural areas has been asking for this for over a year. Today, a lost signal can erase an entire inspection.',
    'The rollout happens in three stages. Internal teams and 20 pilot customers get access on October 14. Business plans follow on October 28.',
    'Next week we will',
  ],
}
const sampleActions: QuickAction[] = [
  { id: 'shorten', label: 'Shorten', instruction: 'Make this shorter without losing facts.' },
  { id: 'clearer', label: 'Make clearer', instruction: 'Rewrite this so it is easier to understand.' },
  { id: 'friendly', label: 'Friendlier tone', instruction: 'Rewrite this in a warmer tone.' },
  { id: 'formal', label: 'More formal', instruction: 'Rewrite this in a formal tone.' },
  { id: 'grammar', label: 'Fix grammar', instruction: 'Fix grammar and spelling only.' },
]
const CHUNK_MS = 34

const lowerFirst = (t: string) => t.charAt(0).toLowerCase() + t.slice(1)
function scriptedRewrite(text: string, key: string): string {
  const swap = (t: string, rules: [RegExp, string][]) => rules.reduce((acc, [re, to]) => acc.replace(re, to), t)
  if (key === 'shorten') {
    const out = swap(text, [[/We are going to be launching/, 'We launch'], [/for over a year/, 'for a year'], [/an entire/, 'an'], [/\b(very|really|just|quite|actually|basically|simply)\s+/gi, ''], [/in order to/g, 'to'], [/Today, a lost/, 'A lost']])
    if (out !== text) return out
    const words = text.split(/\s+/)
    return words.length > 8 ? `${words.slice(0, Math.ceil(words.length * 0.7)).join(' ').replace(/[,;:]$/, '')}.` : text
  }
  if (key === 'friendly') return `Good news: ${lowerFirst(swap(text, [[/\bhas been\b/, 'have been']]))}`
  if (key === 'formal') return swap(text, [[/We are going to be launching/, 'We will launch'], [/\bget access\b/g, 'receive access'], [/don't/g, 'do not'], [/\bcan't\b/g, 'cannot'], [/Today, a lost/, 'At present, a lost']])
  if (key === 'grammar') return swap(text, [[/areas has been/, 'areas have been'], [/\s{2,}/g, ' '], [/\ba (?=[aeiou])/gi, 'an ']])
  return swap(text, [[/We are going to be launching/, 'We will launch'], [/areas has been/, 'areas have been'], [/\ba lot of\b/g, 'many'], [/\butilize\b/g, 'use'], [/for over a year/, 'for more than a year']])
}
async function scriptedEdit(req: EditRequest): Promise<string> {
  const i = req.instruction.toLowerCase()
  const key = req.action ?? (/short|concise|trim|tight/.test(i) ? 'shorten' : /friend|warm|casual/.test(i) ? 'friendly' : /formal|professional/.test(i) ? 'formal' : /grammar|spell|fix/.test(i) ? 'grammar' : 'clearer')
  return scriptedRewrite(req.text, key)
}
async function scriptedCompletion(req: CompletionRequest): Promise<string | null> {
  return /we will$/i.test(req.text.trim()) ? ' share an early access link with each pilot customer.' : null
}

type Item = { k: 'same' | 'del' | 'ins'; w: string }
function diffWords(a: string, b: string): Item[] {
  const x = a.split(/\s+/).filter(Boolean)
  const y = b.split(/\s+/).filter(Boolean)
  const t: number[][] = Array.from({ length: x.length + 1 }, () => new Array<number>(y.length + 1).fill(0))
  for (let i = x.length - 1; i >= 0; i--) for (let j = y.length - 1; j >= 0; j--) t[i][j] = x[i] === y[j] ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1])
  const out: Item[] = []
  let i = 0
  let j = 0
  while (i < x.length && j < y.length) {
    if (x[i] === y[j]) { out.push({ k: 'same', w: x[i] }); i++; j++ }
    else if (t[i + 1][j] >= t[i][j + 1]) out.push({ k: 'del', w: x[i++] })
    else out.push({ k: 'ins', w: y[j++] })
  }
  while (i < x.length) out.push({ k: 'del', w: x[i++] })
  while (j < y.length) out.push({ k: 'ins', w: y[j++] })
  return out
}
type Seg = { t: 'same'; text: string } | { t: 'pending'; text: string } | { t: 'hunk'; n: number; del: string; ins: string }
function buildSegments(items: Item[], streaming: boolean, stopped: boolean): Seg[] {
  let lastKeep = -1
  items.forEach((it, i) => { if (it.k !== 'del') lastKeep = i })
  const segs: Seg[] = []
  let same: string[] = []
  let del: string[] = []
  let ins: string[] = []
  let n = 0
  const flushSame = () => { if (same.length) segs.push({ t: 'same', text: same.join(' ') }); same = [] }
  const flushHunk = () => { if (del.length || ins.length) segs.push({ t: 'hunk', n: n++, del: del.join(' '), ins: ins.join(' ') }); del = []; ins = [] }
  items.forEach((it, i) => {
    const tail = i > lastKeep && it.k === 'del'
    if (tail && (streaming || stopped)) { flushHunk(); flushSame(); const prev = segs[segs.length - 1]; if (prev && prev.t === 'pending') prev.text += ` ${it.w}`; else segs.push({ t: 'pending', text: it.w }); return }
    if (it.k === 'same') { flushHunk(); same.push(it.w) } else { flushSame(); if (it.k === 'del') del.push(it.w); else ins.push(it.w) }
  })
  flushHunk()
  flushSame()
  return segs
}

interface Para { id: number; text: string }
interface Doc { title: string; paras: Para[] }
type Mode = 'prompt' | 'streaming' | 'review' | 'applied' | 'error'
interface Session {
  para: number
  start: number
  end: number
  orig: string
  mode: Mode
  top: number
  left: number
  action?: string
  instruction: string
  stopped: boolean
  applied: number
}

export interface InlineAiEditProps {
  /** Title and plain text paragraphs to start from. */
  defaultDocument?: EditorDocument
  /** Returns replacement text for the selection as streamed deltas or one string. Stop aborts the signal. */
  onRequestEdit?: (request: EditRequest, signal: AbortSignal) => AsyncIterable<string> | Promise<string>
  /** Returns ghost text to continue a paragraph from the caret, or null. */
  onSuggest?: (request: CompletionRequest, signal: AbortSignal) => Promise<string | null>
  /** Quick actions in the prompt. */
  actions?: QuickAction[]
  /** Called after typing settles, an edit is applied, a completion is accepted, or undo and redo move. */
  onChange?: (document: EditorDocument) => void
  /** The person shown in the header. */
  author?: { name: string; photo?: string }
  /** Extra class on the root. */
  className?: string
}

let nextId = 1
const toDoc = (d: EditorDocument): Doc => ({ title: d.title, paras: d.paragraphs.map((text) => ({ id: nextId++, text })) })
const fromDoc = (d: Doc): EditorDocument => ({ title: d.title, paragraphs: d.paras.map((p) => p.text) })

function Editable({ text, version, tag, label, ghost, onText, onKey, paraId }: {
  text: string; version: number; tag: 'h1' | 'p'; label: string; ghost?: string; onText: (t: string) => void; onKey?: (e: KeyboardEvent<HTMLElement>) => void; paraId: string
}) {
  const ref = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    if (ref.current) ref.current.textContent = text
    // Only reset the DOM when the version changes, so typing never moves the caret.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version])
  const Tag = tag
  return <Tag ref={ref as never} className={tag === 'h1' ? s.title : s.para} contentEditable suppressContentEditableWarning role="textbox" aria-multiline={tag === 'p'} aria-label={label} data-para={paraId} data-ghost={ghost || undefined} spellCheck onInput={(e) => onText(e.currentTarget.textContent ?? '')} onKeyDown={onKey} />
}

/** A document you edit with AI in place: select text, press Ctrl or Cmd K, review the streamed diff, and accept ghost text with Tab. */
export function InlineAiEdit({
  defaultDocument = sampleDocument,
  onRequestEdit,
  onSuggest,
  actions = sampleActions,
  onChange,
  author = { name: 'Chloe Nguyen' },
  className,
}: InlineAiEditProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const [doc, setDoc] = useState<Doc>(() => toDoc(defaultDocument))
  const [version, setVersion] = useState(0)
  const [past, setPast] = useState<Doc[]>([])
  const [future, setFuture] = useState<Doc[]>([])
  const [saved, setSaved] = useState(true)
  const [session, setSession] = useState<Session | null>(null)
  const [revealed, setRevealed] = useState('')
  const [decisions, setDecisions] = useState<Record<number, 'accepted' | 'rejected'>>({})
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const [bubble, setBubble] = useState<{ para: number; start: number; end: number; top: number; left: number } | null>(null)
  const [ghost, setGhost] = useState<{ para: number; text: string } | null>(null)
  const [note, setNote] = useState('')
  const [errorMsg, setErrorMsg] = useState('')
  const root = useRef<HTMLDivElement>(null)
  const page = useRef<HTMLDivElement>(null)
  const abort = useRef<AbortController | null>(null)
  const ghostAbort = useRef<AbortController | null>(null)
  const stream = useRef<{ pending: string; finished: boolean } | null>(null)
  const lastRange = useRef<{ para: number; start: number; end: number } | null>(null)
  const focusQueue = useRef<{ id: number; offset: number } | null>(null)
  const saveTimer = useTimeout()
  const ghostTimer = useTimeout()
  const receiptTimer = useTimeout()
  const docRef = useRef(doc)
  docRef.current = doc

  const emit = useCallback((d: Doc) => onChange?.(fromDoc(d)), [onChange])
  const commitDoc = (next: Doc, remember = true) => {
    if (remember) { setPast((p) => [...p, docRef.current]); setFuture([]) }
    setDoc(next)
    setVersion((v) => v + 1)
    emit(next)
  }

  const paraEl = (id: number) => page.current?.querySelector<HTMLElement>(`[data-para="p${id}"]`) ?? null
  const offsetsIn = (el: HTMLElement, range: Range) => {
    const pre = range.cloneRange()
    pre.selectNodeContents(el)
    pre.setEnd(range.startContainer, range.startOffset)
    const start = pre.toString().length
    return { start, end: start + range.toString().length }
  }
  const placeCaret = (id: number, offset: number) => {
    const el = paraEl(id)
    if (!el) return
    el.focus()
    const node = el.firstChild ?? el
    const r = document.createRange()
    r.setStart(node, Math.min(offset, node.textContent?.length ?? 0))
    r.collapse(true)
    const sel = window.getSelection()
    sel?.removeAllRanges()
    sel?.addRange(r)
  }
  const restoreSelection = () => {
    const l = lastRange.current
    const p = l ? docRef.current.paras[l.para] : undefined
    const el = p ? paraEl(p.id) : null
    const node = el?.firstChild
    if (!l || !el || !node) return
    el.focus()
    const r = document.createRange()
    const len = node.textContent?.length ?? 0
    r.setStart(node, Math.min(l.start, len))
    r.setEnd(node, Math.min(l.end, len))
    const sel = window.getSelection()
    sel?.removeAllRanges()
    sel?.addRange(r)
  }
  useLayoutEffect(() => {
    if (!focusQueue.current) return
    const q = focusQueue.current
    focusQueue.current = null
    placeCaret(q.id, q.offset)
  })

  const anchorFor = (rect: DOMRect) => {
    const host = page.current
    if (!host) return { top: 0, left: 0 }
    const h = host.getBoundingClientRect()
    return { top: rect.bottom - h.top + host.scrollTop + 8, left: Math.max(8, Math.min(rect.left - h.left, host.clientWidth - 336)) }
  }

  // Track selection and the caret for the Edit bubble and ghost text.
  useEffect(() => {
    const onSel = () => {
      const sel = window.getSelection()
      const host = page.current
      if (!sel || !host || !sel.rangeCount || !sel.anchorNode || !host.contains(sel.anchorNode)) { setBubble(null); return }
      const range = sel.getRangeAt(0)
      const el = (range.startContainer instanceof HTMLElement ? range.startContainer : range.startContainer.parentElement)?.closest<HTMLElement>('[data-para^="p"]')
      const idx = el ? docRef.current.paras.findIndex((p) => `p${p.id}` === el.dataset.para) : -1
      if (!el || idx < 0) { setBubble(null); return }
      const { start, end } = offsetsIn(el, range)
      lastRange.current = { para: idx, start, end }
      if (!range.collapsed) { setBubble({ para: idx, start, end, ...anchorFor(range.getBoundingClientRect()) }); return }
      setBubble(null)
      const text = docRef.current.paras[idx].text
      if (start === text.length && text.trim() && !sessionRef.current) {
        ghostAbort.current?.abort()
        ghostTimer(async () => {
          const ctl = new AbortController()
          ghostAbort.current = ctl
          try {
            const out = await (onSuggest ?? scriptedCompletion)({ text, paragraph: idx, before: docRef.current.paras.slice(0, idx).map((p) => p.text).join('\n') }, ctl.signal)
            if (!ctl.signal.aborted && out) setGhost({ para: idx, text: out })
          } catch { /* a failed suggestion is simply not shown */ }
        }, 700)
      } else { ghostAbort.current?.abort(); setGhost(null) }
    }
    document.addEventListener('selectionchange', onSel)
    return () => document.removeEventListener('selectionchange', onSel)
  })
  const sessionRef = useRef<Session | null>(null)
  sessionRef.current = session
  useEffect(() => () => { abort.current?.abort(); ghostAbort.current?.abort() }, [])

  const touch = () => {
    setSaved(false)
    saveTimer(() => { setSaved(true); emit(docRef.current) }, 800)
  }
  const setPara = (id: number, text: string) => {
    setDoc((d) => ({ ...d, paras: d.paras.map((p) => (p.id === id ? { ...p, text } : p)) }))
    setGhost(null)
    touch()
  }

  const openPrompt = () => {
    const host = page.current
    const sel = window.getSelection()
    const l = lastRange.current
    if (!host || !l || !sel) return
    const p = docRef.current.paras[l.para]
    if (!p) return
    let { start, end } = l
    const text = p.text
    if (start === end) {
      const before = text.slice(0, start)
      const s0 = Math.max(before.lastIndexOf('. '), before.lastIndexOf('! '), before.lastIndexOf('? '))
      start = s0 < 0 ? 0 : s0 + 2
      const rest = text.slice(end)
      const m = rest.search(/[.!?](\s|$)/)
      end = m < 0 ? text.length : end + m + 1
    }
    while (start > 0 && /\S/.test(text[start - 1])) start--
    while (end < text.length && /\S/.test(text[end])) end++
    const orig = text.slice(start, end).trim()
    if (!orig) return
    const el = paraEl(p.id)
    const node = el?.firstChild
    let anchor = { top: 0, left: 8 }
    if (el && node) {
      const r = document.createRange()
      r.setStart(node, Math.min(start, node.textContent?.length ?? 0))
      r.setEnd(node, Math.min(end, node.textContent?.length ?? 0))
      anchor = anchorFor(r.getBoundingClientRect())
    }
    lastRange.current = { para: l.para, start, end }
    setBubble(null)
    setGhost(null)
    setQuery('')
    setActive(0)
    setDecisions({})
    setRevealed('')
    setSession({ para: l.para, start, end, orig, mode: 'prompt', ...anchor, instruction: '', stopped: false, applied: 0 })
  }

  const closeSession = (restore = true) => {
    abort.current?.abort()
    stream.current = null
    setSession(null)
    setRevealed('')
    setDecisions({})
    if (restore) window.requestAnimationFrame(restoreSelection)
  }

  const run = async (instruction: string, action?: string) => {
    if (!session) return
    const p = doc.paras[session.para]
    const req: EditRequest = { text: session.orig, instruction, action, before: p.text.slice(0, session.start), after: p.text.slice(session.end), paragraph: session.para }
    setSession({ ...session, mode: 'streaming', instruction, action, stopped: false })
    setRevealed('')
    setDecisions({})
    setNote('Rewriting the selection.')
    const ctl = new AbortController()
    abort.current = ctl
    stream.current = { pending: '', finished: false }
    try {
      const reply = (onRequestEdit ?? scriptedEdit)(req, ctl.signal)
      if (typeof (reply as AsyncIterable<string>)[Symbol.asyncIterator] === 'function') {
        for await (const delta of reply as AsyncIterable<string>) { if (ctl.signal.aborted) return; if (stream.current) stream.current.pending += delta }
      } else {
        const out = await (reply as Promise<string>)
        if (ctl.signal.aborted) return
        if (stream.current) stream.current.pending = out
      }
      if (stream.current) stream.current.finished = true
    } catch {
      if (ctl.signal.aborted) return
      stream.current = null
      setErrorMsg('The edit failed.')
      setSession((cur) => (cur ? { ...cur, mode: 'error' } : cur))
    }
  }

  useInterval(() => {
    const st = stream.current
    if (!st) return
    if (st.pending) {
      const words = st.pending.match(/\S+\s*/g) ?? []
      const take = Math.min(words.length, 1 + (revealed.length % 3))
      st.pending = words.slice(take).join('')
      setRevealed((r) => r + words.slice(0, take).join(''))
    } else if (st.finished) {
      stream.current = null
      setSession((cur) => (cur ? { ...cur, mode: 'review' } : cur))
      setNote('Review the changes.')
    }
  }, session?.mode === 'streaming' ? CHUNK_MS : null)

  const stop = () => {
    abort.current?.abort()
    stream.current = null
    setSession((cur) => (cur ? { ...cur, mode: 'review', stopped: true } : cur))
    setNote('Stopped. Words already shown are reviewable.')
  }

  const segs = useMemo(() => (session && (session.mode === 'streaming' || session.mode === 'review') ? buildSegments(diffWords(session.orig, revealed), session.mode === 'streaming', session.stopped) : []), [session, revealed])
  const hunks = segs.filter((g): g is Extract<Seg, { t: 'hunk' }> => g.t === 'hunk')

  const finalize = (dec: Record<number, 'accepted' | 'rejected'>, fallback: 'accepted' | 'rejected') => {
    if (!session) return
    const p = doc.paras[session.para]
    const out = segs.map((g) => (g.t === 'hunk' ? ((dec[g.n] ?? fallback) === 'accepted' ? g.ins : g.del) : g.text)).filter(Boolean).join(' ')
    const text = p.text.slice(0, session.start) + out + p.text.slice(session.end)
    const accepted = hunks.filter((h) => (dec[h.n] ?? fallback) === 'accepted').length
    abort.current = null
    if (text !== p.text) commitDoc({ ...doc, paras: doc.paras.map((x, i) => (i === session.para ? { ...x, text } : x)) })
    setRevealed('')
    setDecisions({})
    if (accepted) {
      setSession({ ...session, mode: 'applied', applied: accepted })
      setNote(`Applied ${accepted} ${accepted === 1 ? 'change' : 'changes'}.`)
      receiptTimer(() => setSession((cur) => (cur && cur.mode === 'applied' ? null : cur)), 5000)
    } else {
      setSession(null)
      setNote('No changes applied.')
    }
  }

  const decide = (n: number, d: 'accepted' | 'rejected') => {
    const next = { ...decisions, [n]: d }
    setDecisions(next)
    if (hunks.every((h) => next[h.n])) finalize(next, 'rejected')
    else window.requestAnimationFrame(() => root.current?.querySelector<HTMLElement>('[data-hunk][data-state="pending"]')?.focus())
  }

  const undo = () => {
    const prev = past[past.length - 1]
    if (!prev) return
    setPast((p) => p.slice(0, -1))
    setFuture((f) => [...f, doc])
    setDoc(prev)
    setVersion((v) => v + 1)
    setSession(null)
    emit(prev)
    setNote('Undone.')
  }
  const redo = () => {
    const nxt = future[future.length - 1]
    if (!nxt) return
    setFuture((f) => f.slice(0, -1))
    setPast((p) => [...p, doc])
    setDoc(nxt)
    setVersion((v) => v + 1)
    emit(nxt)
    setNote('Redone.')
  }

  const acceptGhost = () => {
    if (!ghost) return
    const p = docRef.current.paras[ghost.para]
    const text = p.text + ghost.text
    focusQueue.current = { id: p.id, offset: text.length }
    commitDoc({ ...docRef.current, paras: docRef.current.paras.map((x) => (x.id === p.id ? { ...x, text } : x)) })
    setGhost(null)
    setNote('Suggestion accepted.')
  }

  const paraKey = (e: KeyboardEvent<HTMLElement>, idx: number) => {
    const el = e.currentTarget
    if (e.key === 'Tab' && !e.shiftKey && ghost && ghost.para === idx) { e.preventDefault(); acceptGhost(); return }
    if (e.key === 'Escape' && ghost) { e.preventDefault(); setGhost(null); return }
    const sel = window.getSelection()
    if (!sel || !sel.rangeCount) return
    const { start, end } = offsetsIn(el, sel.getRangeAt(0))
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      const d = docRef.current
      const cur = d.paras[idx]
      const fresh: Para = { id: nextId++, text: cur.text.slice(end) }
      focusQueue.current = { id: fresh.id, offset: 0 }
      commitDoc({ ...d, paras: [...d.paras.slice(0, idx), { ...cur, text: cur.text.slice(0, start) }, fresh, ...d.paras.slice(idx + 1)] }, false)
      touch()
    } else if (e.key === 'Backspace' && start === 0 && end === 0 && idx > 0) {
      e.preventDefault()
      const d = docRef.current
      const prev = d.paras[idx - 1]
      focusQueue.current = { id: prev.id, offset: prev.text.length }
      commitDoc({ ...d, paras: [...d.paras.slice(0, idx - 1), { ...prev, text: prev.text + d.paras[idx].text }, ...d.paras.slice(idx + 1)] }, false)
      touch()
    }
  }

  const options = useMemo(() => {
    const free = query.trim() ? [{ id: 'free', label: query.trim(), instruction: query.trim(), free: true }] : []
    const list = actions.filter((a) => !query.trim() || a.label.toLowerCase().includes(query.trim().toLowerCase())).map((a) => ({ ...a, free: false }))
    return [...free, ...list]
  }, [actions, query])
  const choose = (i: number) => {
    const o = options[i]
    if (o) void run(o.instruction, o.free ? undefined : o.id)
  }
  const promptKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => (a + 1) % Math.max(1, options.length)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => (a - 1 + options.length) % Math.max(1, options.length)) }
    else if (e.key === 'Enter') { e.preventDefault(); choose(active) }
  }

  const onRootKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const mod = e.metaKey || e.ctrlKey
    if (mod && e.key.toLowerCase() === 'k') {
      e.preventDefault()
      if (session?.mode === 'prompt') closeSession()
      else if (!session) openPrompt()
      return
    }
    if (session?.mode === 'review' && mod && e.key === 'Enter') { e.preventDefault(); finalize(decisions, 'accepted'); return }
    if (e.key === 'Escape' && session) {
      e.preventDefault()
      if (session.mode === 'streaming') stop()
      else if (session.mode === 'review') finalize(decisions, 'rejected')
      else closeSession()
      return
    }
    const target = e.target as HTMLElement
    if (mod && e.key.toLowerCase() === 'z' && !target.isContentEditable && !(target instanceof HTMLInputElement)) { e.preventDefault(); if (e.shiftKey) redo(); else undo() }
  }

  const hunkKey = (e: KeyboardEvent<HTMLElement>, n: number) => {
    if (e.key === 'Enter' && !(e.metaKey || e.ctrlKey)) { e.preventDefault(); e.stopPropagation(); decide(n, 'accepted') }
    else if (e.key === 'Backspace' || e.key === 'Delete') { e.preventDefault(); decide(n, 'rejected') }
  }

  const words = doc.paras.reduce((n, p) => n + (p.text.trim() ? p.text.trim().split(/\s+/).length : 0), 0)
  const layerKey = session?.mode ?? 'none'

  const renderEditing = (p: Para) => {
    const t = p.text
    return (
      <p className={s.para} data-editing aria-label="Paragraph being edited">
        {t.slice(0, session?.start ?? 0)}{' '}
        {session?.mode === 'prompt' ? <mark className={s.sel}>{session.orig}</mark> : segs.map((g, i) => {
          if (g.t === 'same') return <span key={i}>{g.text} </span>
          if (g.t === 'pending') return <span key={i} className={s.pending}>{g.text} </span>
          const d = decisions[g.n]
          return (
            <span key={i} className={s.hunk} role="group" tabIndex={session?.mode === 'review' && !d ? 0 : -1} data-hunk data-state={d ?? 'pending'}
              aria-label={`Change${g.del ? ` "${g.del}"` : ''}${g.ins ? ` to "${g.ins}"` : ' removed'}`} onKeyDown={(e) => hunkKey(e, g.n)}>
              {d === 'accepted' ? <ins className={s.ins}>{g.ins}</ins> : d === 'rejected' ? <span>{g.del}</span> : <>{g.del && <del className={s.del}>{g.del}</del>}{g.del && g.ins && ' '}{g.ins && <ins className={s.ins}>{g.ins}</ins>}</>}
              {session?.mode === 'review' && !d && (
                <span className={s.tools}>
                  <button type="button" tabIndex={-1} aria-label="Accept change" onClick={() => decide(g.n, 'accepted')}><Check size={12} aria-hidden="true" /></button>
                  <button type="button" tabIndex={-1} aria-label="Reject change" onClick={() => decide(g.n, 'rejected')}><X size={12} aria-hidden="true" /></button>
                </span>
              )}{' '}
            </span>
          )
        })}
        {t.slice(session?.end ?? 0)}
      </p>
    )
  }

  const undone = past.length === 0
  return (
    <MotionConfig reducedMotion={reduced ? 'always' : 'never'}>
      <div ref={root} className={`${s.root} ${className ?? ''}`} onKeyDown={onRootKey}>
        <header className={s.head}>
          <img className={s.avatar} src={author.photo ?? v2Avatar(author.name)} alt="" />
          <div className={s.who}><span className={s.name}>{author.name}</span><span className={s.saved}>{saved ? 'Saved' : 'Saving'}</span></div>
          <button type="button" className={s.iconBtn} aria-label="Undo" disabled={undone} onClick={undo}><Undo2 size={16} aria-hidden="true" /></button>
          <button type="button" className={s.iconBtn} aria-label="Redo" disabled={future.length === 0} onClick={redo}><Redo2 size={16} aria-hidden="true" /></button>
        </header>

        <div ref={page} className={s.page} role="region" aria-label="Document">
          <div className={s.col}>
            <Editable tag="h1" paraId="title" label="Title" text={doc.title} version={version} onText={(t) => { setDoc((d) => ({ ...d, title: t })); touch() }} />
            {doc.paras.map((p, idx) => (session && session.para === idx && session.mode !== 'error' && session.mode !== 'applied'
              ? <div key={p.id}>{renderEditing(p)}</div>
              : <Editable key={p.id} tag="p" paraId={`p${p.id}`} label={`Paragraph ${idx + 1}`} text={p.text} version={version} ghost={ghost?.para === idx ? ghost.text : undefined} onText={(t) => setPara(p.id, t)} onKey={(e) => paraKey(e, idx)} />))}
          </div>

          <AnimatePresence>
            {bubble && !session && (
              <motion.button key="bubble" type="button" className={s.bubble} style={{ top: bubble.top, left: bubble.left }} onMouseDown={(e) => e.preventDefault()} onClick={openPrompt}
                initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={transitions.press}>
                <Sparkles size={12} aria-hidden="true" />Edit
              </motion.button>
            )}
          </AnimatePresence>

          <AnimatePresence>
            {session && (
              <motion.div key="layer" layout={!reduced} className={s.layer} style={{ top: session.top, left: session.left }} role={session.mode === 'prompt' ? 'dialog' : 'group'} aria-label="Edit with AI"
                initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={transitions.layout}>
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.div key={layerKey} className={s.layerBody} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={transitions.instant}>
                    {session.mode === 'prompt' && (
                      <>
                        <input autoFocus className={s.promptInput} role="combobox" aria-expanded aria-controls={`${uid}-list`} aria-activedescendant={options[active] ? `${uid}-o${active}` : undefined} aria-label="Instruction" placeholder="Tell AI what to change"
                          value={query} onChange={(e) => { setQuery(e.target.value); setActive(0) }} onKeyDown={promptKey} />
                        <ul id={`${uid}-list`} role="listbox" aria-label="Quick actions" className={s.options}>
                          {options.map((o, i) => (
                            <li key={o.id} id={`${uid}-o${i}`} role="option" aria-selected={i === active} className={s.option} onMouseMove={() => setActive(i)} onMouseDown={(e) => e.preventDefault()} onClick={() => choose(i)}>
                              {i === active && <motion.span layoutId={`${uid}-hl`} className={s.optHl} transition={transitions.press} />}
                              <span className={s.optText}>{o.free ? <><Sparkles size={12} aria-hidden="true" /> {o.label}</> : o.label}</span>
                            </li>
                          ))}
                          {!options.length && <li className={s.muted}>No matching action</li>}
                        </ul>
                      </>
                    )}
                    {session.mode === 'streaming' && (
                      <div className={s.bar} role="status"><span className={s.spinner} aria-hidden="true" />Rewriting<button type="button" className={s.barBtn} onClick={stop}><Square size={12} aria-hidden="true" />Stop</button></div>
                    )}
                    {session.mode === 'review' && (
                      <div className={s.bar}>
                        <span role="status">{hunks.length ? `${hunks.filter((h) => !decisions[h.n]).length} of ${hunks.length} ${hunks.length === 1 ? 'change' : 'changes'}` : 'No changes'}</span>
                        <button type="button" className={s.barBtn} onClick={() => finalize(decisions, 'rejected')}>Reject all</button>
                        <button type="button" className={s.barPrimary} onClick={() => finalize(decisions, 'accepted')}>Accept all</button>
                      </div>
                    )}
                    {session.mode === 'applied' && (
                      <div className={s.bar} role="status"><Check size={14} aria-hidden="true" />Applied {session.applied} {session.applied === 1 ? 'change' : 'changes'}<button type="button" className={s.barBtn} onClick={() => { undo(); setSession(null) }}>Undo</button></div>
                    )}
                    {session.mode === 'error' && (
                      <div className={s.bar} role="alert"><CircleAlert size={14} aria-hidden="true" />{errorMsg}<button type="button" className={s.barBtn} onClick={() => void run(session.instruction, session.action)}>Try again</button><button type="button" className={s.iconBtn} aria-label="Close" onClick={() => closeSession()}><X size={14} aria-hidden="true" /></button></div>
                    )}
                  </motion.div>
                </AnimatePresence>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <footer className={s.foot}>
          <span>{ghost ? <>Press <kbd className={s.kbd}>Tab</kbd> to accept the suggestion, <kbd className={s.kbd}>Esc</kbd> to dismiss</> : <>Select text to edit with AI, or press <kbd className={s.kbd}>Ctrl K</kbd></>}</span>
          <span className={s.count}>{words} words</span>
        </footer>
        <p className={s.srOnly} role="status" aria-live="polite">{note}</p>
      </div>
    </MotionConfig>
  )
}
