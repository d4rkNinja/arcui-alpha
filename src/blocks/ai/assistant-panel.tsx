'use client'
import { AnimatePresence, MotionConfig, motion } from 'motion/react'
import { ArrowUp, Check, CircleAlert, PanelRightClose, PanelRightOpen, RotateCcw, Sparkles, Square, Undo2, X } from 'lucide-react'
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { duration, easing } from '../../design-system/tokens/tokens'
import { collapse, transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useInterval } from '../../hooks/use-timers'
import s from './assistant-panel.module.css'

export type PanelBlock =
  | { id: string; kind: 'heading'; text: string }
  | { id: string; kind: 'paragraph'; label?: string; text: string }
  | { id: string; kind: 'table'; label?: string; columns: string[]; rows: string[][] }
export interface PanelPage {
  title: string
  meta?: string
  blocks: PanelBlock[]
}
export interface PanelSelection {
  blockId: string
  label: string
  text: string
}
export interface PanelRequest {
  prompt: string
  page: PanelPage
  selection?: PanelSelection
  signal: AbortSignal
}
export interface PanelChange {
  blockId: string
  after: PanelBlock
}
export interface PanelReply {
  /** A string is streamed in chunks. An async iterable of deltas comes straight from a model. */
  text: string | AsyncIterable<string>
  change?: PanelChange
}
export interface AppliedChange extends PanelChange {
  before: PanelBlock
}

const samplePage: PanelPage = {
  title: 'Team workspaces',
  meta: 'Product spec · Updated Sep 24',
  blocks: [
    { id: 'intro', kind: 'paragraph', label: 'Intro', text: 'With team workspaces, people can share files, manage projects and handle billing together without sending separate invites for every project.' },
    { id: 'goals-h', kind: 'heading', text: 'Goals' },
    { id: 'goals', kind: 'paragraph', label: 'Goals', text: 'Cut invite time from six minutes to one. Move 30% of paid solo accounts to team plans by March 2027.' },
    { id: 'pricing-h', kind: 'heading', text: 'Pricing' },
    { id: 'pricing', kind: 'paragraph', label: 'Pricing', text: 'Monthly, per seat. We prorate changes on the next invoice.' },
    { id: 'plans', kind: 'table', label: 'Plans', columns: ['Plan', 'Seats', 'Monthly'], rows: [['Starter', 'Up to 5', '$12'], ['Team', 'Up to 50', '$24'], ['Business', 'Unlimited', '$36']] },
  ],
}
const sampleSuggestions = ['Summarize this page', 'Tighten the intro', 'Add an annual price column']
const CHUNK_MS = 34

const flat = (b: PanelBlock) => (b.kind === 'table' ? [b.columns.join(' | '), ...b.rows.map((r) => r.join(' | '))].join(' / ') : b.text)
const labelOf = (b: PanelBlock) => (b.kind === 'heading' ? b.text : b.label ?? 'Block')

function diffWords(a: string, b: string) {
  const x = a.split(/\s+/).filter(Boolean)
  const y = b.split(/\s+/).filter(Boolean)
  const t: number[][] = Array.from({ length: x.length + 1 }, () => new Array<number>(y.length + 1).fill(0))
  for (let i = x.length - 1; i >= 0; i--) for (let j = y.length - 1; j >= 0; j--) t[i][j] = x[i] === y[j] ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1])
  const out: { k: 'same' | 'del' | 'ins'; w: string }[] = []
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

type CardState = 'pending' | 'applied' | 'discarded' | 'undone'
interface Message {
  id: string
  role: 'user' | 'assistant'
  text: string
  status: 'streaming' | 'done' | 'stopped' | 'error'
  prompt?: string
  context?: PanelSelection
  card?: { change: PanelChange; before: PanelBlock; state: CardState }
}

export interface AssistantPanelProps {
  /** The page the assistant reads and edits. Passing a new object resets the panel's copy. */
  page?: PanelPage
  /** Answers a prompt. Abort work when the signal fires. Throw to show the error state with Retry. */
  respond?: (request: PanelRequest) => PanelReply | Promise<PanelReply>
  /** Called after Apply with the change and the page after it. */
  onApply?: (change: AppliedChange, page: PanelPage) => void
  /** Called after Undo with the reverted change and the restored page. */
  onUndo?: (change: AppliedChange, page: PanelPage) => void
  /** Whether the panel starts open. */
  defaultOpen?: boolean
  /** Suggestion chips in the empty thread. Unused ones follow each finished answer. */
  suggestions?: string[]
  /** Identity shown in the panel header and the reopen button. */
  assistant?: { name?: string; model?: string; mark?: ReactNode }
  /** Extra class on the root. */
  className?: string
}

/** An assistant docked beside a page that reads the page and proposes reviewable edits. */
export function AssistantPanel({
  page: pageProp = samplePage,
  respond,
  onApply,
  onUndo,
  defaultOpen = true,
  suggestions = sampleSuggestions,
  assistant,
  className,
}: AssistantPanelProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const name = assistant?.name ?? 'Assistant'
  const model = assistant?.model ?? 'Claude Sonnet 5.5'
  const mark = assistant?.mark ?? <Sparkles size={14} aria-hidden="true" />
  const [src, setSrc] = useState(pageProp)
  const [page, setPage] = useState(pageProp)
  if (src !== pageProp) {
    setSrc(pageProp)
    setPage(pageProp)
  }
  const [open, setOpen] = useState(defaultOpen)
  const [messages, setMessages] = useState<Message[]>([])
  const [draft, setDraft] = useState('')
  const [context, setContext] = useState<PanelSelection | null>(null)
  const [pickedSel, setPickedSel] = useState<(PanelSelection & { top: number; left: number }) | null>(null)
  const [used, setUsed] = useState<string[]>([])
  const [undo, setUndo] = useState<{ applied: AppliedChange; messageId: string } | null>(null)
  const [sweep, setSweep] = useState<{ id: string; n: number } | null>(null)
  const [sheet, setSheet] = useState(false)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const pageRef = useRef<HTMLDivElement>(null)
  const thread = useRef<HTMLDivElement>(null)
  const composer = useRef<HTMLTextAreaElement>(null)
  const reopen = useRef<HTMLButtonElement>(null)
  const undoBtn = useRef<HTMLButtonElement>(null)
  const abort = useRef<AbortController | null>(null)
  const stream = useRef<{ id: string; pending: string; finished: boolean; change?: PanelChange } | null>(null)
  const failedOnce = useRef(false)
  const seq = useRef(0)
  const focusApply = useRef<string | null>(null)

  useLayoutEffect(() => {
    const node = root.current
    if (!node || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(([e]) => setSheet(e.contentRect.width < 640))
    ro.observe(node)
    return () => ro.disconnect()
  }, [])

  const scripted = (req: PanelRequest): PanelReply => {
    const p = req.prompt.toLowerCase()
    const blocks = req.page.blocks
    if (p.includes('summar')) return { text: 'Team workspaces let people share files, manage projects and handle billing together. The goals are to cut invite time from six minutes to one and to move 30% of paid solo accounts to team plans by March 2027. Pricing is monthly per seat across three plans, from $12 to $36.' }
    if (p.includes('tighten') || p.includes('intro')) {
      const b = blocks.find((x) => x.id === 'intro')
      if (b && b.kind === 'paragraph') return { text: 'I shortened the intro and kept every claim. Review the change before applying it.', change: { blockId: b.id, after: { ...b, text: 'Team workspaces let people share files, manage projects and handle billing together, with no separate invite for every project.' } } }
    }
    if (p.includes('annual') || p.includes('price column')) {
      const b = blocks.find((x) => x.kind === 'table')
      if (b && b.kind === 'table' && !b.columns.includes('Annual')) {
        const rows = b.rows.map((r) => [...r, `$${Number(r[2].replace(/\D/g, '')) * 10}`])
        return { text: 'I added an Annual column that bills ten months for twelve. Review the table before applying it.', change: { blockId: b.id, after: { ...b, columns: [...b.columns, 'Annual'], rows } } }
      }
      return { text: 'The table already has an annual column.' }
    }
    if (req.selection) return { text: `I read the selected text from ${req.selection.label}. Ask me to tighten it, summarize it or change a number.` }
    if (!failedOnce.current) {
      failedOnce.current = true
      throw new Error('The assistant did not respond.')
    }
    return { text: 'I can summarize the page, tighten the intro or add an annual price column. Try one of the suggestions.' }
  }

  const patchMsg = (id: string, change: Partial<Message> | ((m: Message) => Partial<Message>)) =>
    setMessages((cur) => cur.map((m) => (m.id === id ? { ...m, ...(typeof change === 'function' ? change(m) : change) } : m)))

  const finish = (id: string, change?: PanelChange) => {
    stream.current = null
    abort.current = null
    setBusy(false)
    const before = change ? page.blocks.find((b) => b.id === change.blockId) : undefined
    patchMsg(id, { status: 'done', card: change && before ? { change, before, state: 'pending' } : undefined })
    setNote(change && before ? `Answer ready. The change touches ${labelOf(before)}.` : 'Answer ready.')
  }

  useInterval(() => {
    const st = stream.current
    if (!st) return
    if (st.pending) {
      const words = st.pending.match(/\S+\s*/g) ?? []
      const take = Math.min(words.length, 3 + (st.id.length + st.pending.length) % 6)
      const chunk = words.slice(0, take).join('')
      st.pending = words.slice(take).join('')
      patchMsg(st.id, (m) => ({ text: m.text + chunk }))
    } else if (st.finished) finish(st.id, st.change)
  }, busy ? CHUNK_MS : null)

  const send = async (prompt: string, retryId?: string) => {
    const text = prompt.trim()
    if (!text || busy) return
    const ctx = retryId ? messages.find((m) => m.id === retryId)?.context : context ?? undefined
    const aid = `m${++seq.current}`
    const uidMsg: Message = { id: `u${seq.current}`, role: 'user', text, status: 'done', context: ctx }
    const assistantMsg: Message = { id: aid, role: 'assistant', text: '', status: 'streaming', prompt: text, context: ctx }
    setMessages((cur) => (retryId ? [...cur.filter((m) => m.id !== retryId), assistantMsg] : [...cur, uidMsg, assistantMsg]))
    setDraft('')
    setContext(null)
    setUsed((u) => (suggestions.includes(text) ? [...u, text] : u))
    setBusy(true)
    setNote('Reading the page.')
    const ctl = new AbortController()
    abort.current = ctl
    stream.current = { id: aid, pending: '', finished: false }
    try {
      const request: PanelRequest = { prompt: text, page, selection: ctx, signal: ctl.signal }
      await new Promise<void>((r) => window.setTimeout(r, CHUNK_MS * 8))
      if (ctl.signal.aborted) return
      const reply = await (respond ? respond(request) : scripted(request))
      if (ctl.signal.aborted) return
      const st = stream.current
      if (!st) return
      st.change = reply.change
      if (typeof reply.text === 'string') st.pending = reply.text
      else for await (const delta of reply.text) { if (ctl.signal.aborted) return; if (stream.current) stream.current.pending += delta }
      if (stream.current) stream.current.finished = true
    } catch {
      if (ctl.signal.aborted) return
      stream.current = null
      abort.current = null
      setBusy(false)
      patchMsg(aid, { status: 'error', text: '' })
      setNote(`${name} did not respond.`)
    }
  }

  const stop = () => {
    abort.current?.abort()
    const st = stream.current
    stream.current = null
    abort.current = null
    setBusy(false)
    if (st) patchMsg(st.id, { status: 'stopped' })
    setNote('Stopped.')
  }

  const apply = (m: Message) => {
    if (!m.card) return
    const { change, before } = m.card
    const applied: AppliedChange = { ...change, before }
    const next = { ...page, blocks: page.blocks.map((b) => (b.id === change.blockId ? change.after : b)) }
    setPage(next)
    patchMsg(m.id, { card: { ...m.card, state: 'applied' } })
    setUndo({ applied, messageId: m.id })
    setSweep({ id: change.blockId, n: Date.now() % 100000 })
    onApply?.(applied, next)
    setNote('Applied to the page. Undo is available.')
    window.requestAnimationFrame(() => undoBtn.current?.focus())
  }
  const doUndo = () => {
    if (!undo) return
    const { applied, messageId } = undo
    const next = { ...page, blocks: page.blocks.map((b) => (b.id === applied.blockId ? applied.before : b)) }
    setPage(next)
    setMessages((cur) => cur.map((m) => (m.id === messageId && m.card ? { ...m, card: { ...m.card, state: 'undone' as CardState } } : m)))
    setUndo(null)
    setSweep({ id: applied.blockId, n: Date.now() % 100000 })
    onUndo?.(applied, next)
    setNote('Undone.')
    focusApply.current = messageId
  }
  const discard = (m: Message) => {
    if (!m.card) return
    patchMsg(m.id, { card: { ...m.card, state: 'discarded' } })
    setNote('Discarded.')
    composer.current?.focus()
  }

  useEffect(() => {
    if (!focusApply.current) return
    const id = focusApply.current
    focusApply.current = null
    root.current?.querySelector<HTMLElement>(`[data-apply="${id}"]`)?.focus()
  })
  useEffect(() => {
    if (!sweep) return
    const t = window.setTimeout(() => setSweep(null), (duration.considered * 2 + 0.2) * 1000)
    return () => window.clearTimeout(t)
  }, [sweep])
  useEffect(() => {
    thread.current?.scrollTo({ top: thread.current.scrollHeight, behavior: reduced ? 'auto' : 'smooth' })
  }, [messages, reduced])
  useEffect(() => () => abort.current?.abort(), [])

  const readSelection = () => {
    const sel = window.getSelection()
    const host = pageRef.current
    if (!sel || sel.isCollapsed || !host || !sel.anchorNode || !host.contains(sel.anchorNode)) { setPickedSel(null); return }
    const text = sel.toString().trim()
    const el = (sel.anchorNode instanceof HTMLElement ? sel.anchorNode : sel.anchorNode.parentElement)?.closest<HTMLElement>('[data-block]')
    if (!text || !el) { setPickedSel(null); return }
    const r = sel.getRangeAt(0).getBoundingClientRect()
    const h = host.getBoundingClientRect()
    const block = page.blocks.find((b) => b.id === el.dataset.block)
    setPickedSel({ blockId: el.dataset.block ?? '', label: block ? labelOf(block) : 'Selection', text, top: r.bottom - h.top + host.scrollTop + 6, left: Math.max(0, r.left - h.left) })
  }
  const askSelection = () => {
    if (!pickedSel) return
    setContext({ blockId: pickedSel.blockId, label: pickedSel.label, text: pickedSel.text })
    setPickedSel(null)
    window.getSelection()?.removeAllRanges()
    setOpen(true)
    window.requestAnimationFrame(() => composer.current?.focus())
  }

  const close = () => {
    setOpen(false)
    window.requestAnimationFrame(() => reopen.current?.focus())
  }
  const onKey = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key === 'Escape' && open) { e.stopPropagation(); close() }
  }
  const onComposerKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(draft) }
  }

  const last = messages[messages.length - 1]
  const idle = !busy
  const offered = suggestions.filter((x) => !used.includes(x))
  const showSuggest = idle && offered.length > 0 && (!last || last.status !== 'error')
  const panelId = `${uid}-panel`

  const panel = (
    <div className={s.panelInner} onKeyDown={onKey}>
      <header className={s.panelHead}>
        <span className={s.mark} aria-hidden="true">{mark}</span>
        <span className={s.who}><span className={s.name}>{name}</span><span className={s.model}>{model}</span></span>
        <button type="button" className={s.iconBtn} aria-label="Close assistant" aria-expanded={open} aria-controls={panelId} onClick={close}>{sheet ? <X size={16} aria-hidden="true" /> : <PanelRightClose size={16} aria-hidden="true" />}</button>
      </header>
      <div ref={thread} className={s.thread} data-empty={!messages.length || undefined}>
        {!messages.length && (
          <div className={s.empty}>
            <p className={s.askTitle}>Ask about {page.title}</p>
            <p className={s.muted}>Simulated replies. Review edits before applying.</p>
          </div>
        )}
        {messages.map((m) => (
          <motion.div key={m.id} className={s.msg} data-role={m.role} initial={reduced ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={transitions.enter}>
            {m.role === 'user' ? (
              <div className={s.userBubble}>{m.context && <span className={s.ctxTag}>{m.context.label}</span>}{m.text}</div>
            ) : (
              <>
                {(m.text || m.status === 'streaming') && (
                  <p className={s.answer}>
                    {m.text}
                    {m.status === 'streaming' && !m.text && <span className={s.muted}>Reading the page<span className={s.dots} aria-hidden="true" /></span>}
                  </p>
                )}
                {m.status === 'stopped' && <p className={s.status}><Square size={12} aria-hidden="true" />Stopped</p>}
                {m.status === 'error' && (
                  <div className={s.errorRow} role="group" aria-label="Error">
                    <span className={s.status} data-tone="danger"><CircleAlert size={14} aria-hidden="true" />{name} did not respond</span>
                    <button type="button" className={s.chipBtn} onClick={() => void send(m.prompt ?? '', m.id)}><RotateCcw size={12} aria-hidden="true" />Retry</button>
                  </div>
                )}
                {m.card && <ChangeCard m={m} onApply={() => apply(m)} onDiscard={() => discard(m)} />}
              </>
            )}
          </motion.div>
        ))}
        {showSuggest && (
          <div className={s.chips} role="group" aria-label="Suggestions">
            {offered.map((x) => <button key={x} type="button" className={s.chipBtn} onClick={() => void send(x)}>{x}</button>)}
          </div>
        )}
      </div>
      <AnimatePresence>
        {undo && (
          <motion.div key="undo" className={s.undoRow} {...collapse}>
            <button ref={undoBtn} type="button" className={s.undoPill} onClick={doUndo}><Undo2 size={12} aria-hidden="true" />Undo change to {labelOf(undo.applied.after)}</button>
          </motion.div>
        )}
      </AnimatePresence>
      <form className={s.composer} onSubmit={(e) => { e.preventDefault(); void send(draft) }}>
        {context && (
          <span className={s.ctx} title={context.text}>
            <span className={s.ctxText}>{context.label}: {context.text}</span>
            <button type="button" className={s.ctxX} aria-label="Remove selection" onClick={() => setContext(null)}><X size={12} aria-hidden="true" /></button>
          </span>
        )}
        <div className={s.inputRow}>
          <textarea ref={composer} rows={1} className={s.input} aria-label="Ask about this page" placeholder="Ask about this page" value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={onComposerKey} />
          {busy ? (
            <button type="button" className={s.send} aria-label="Stop" onClick={stop}><Square size={12} aria-hidden="true" /></button>
          ) : (
            <button type="submit" className={s.send} aria-label="Send" disabled={!draft.trim()}><ArrowUp size={16} aria-hidden="true" /></button>
          )}
        </div>
      </form>
    </div>
  )

  return (
    <MotionConfig reducedMotion={reduced ? 'always' : 'never'}>
      <div ref={root} className={`${s.root} ${className ?? ''}`} data-sheet={sheet || undefined}>
        <div className={s.pageWrap} inert={sheet && open ? true : undefined}>
          <div ref={pageRef} className={s.page} onMouseUp={readSelection} onKeyUp={readSelection}>
            <div className={s.pageCol}>
              <div className={s.pageHead}>
                <div>
                  <h1 className={s.h1}>{page.title}</h1>
                  {page.meta && <p className={s.muted}>{page.meta}</p>}
                </div>
                <AnimatePresence initial={false}>
                  {!open && (
                    <motion.button ref={reopen} type="button" className={s.reopen} aria-expanded={false} aria-controls={panelId} aria-label={`Open ${name}`} onClick={() => setOpen(true)}
                      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={transitions.enter}>
                      <span className={s.mark} aria-hidden="true">{mark}</span><PanelRightOpen size={14} aria-hidden="true" />
                    </motion.button>
                  )}
                </AnimatePresence>
              </div>
              {page.blocks.map((b) => (
                <motion.div key={b.id} layout={reduced ? false : 'position'} className={s.block} data-block={b.id} transition={transitions.collapse}>
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.div key={flat(b)} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={transitions.instant}>
                      {b.kind === 'heading' && <h2 className={s.h2}>{b.text}</h2>}
                      {b.kind === 'paragraph' && <p className={s.p}>{b.text}</p>}
                      {b.kind === 'table' && (
                        <table className={s.table}>
                          <thead><tr>{b.columns.map((c, i) => <th key={c} scope="col" data-end={i === b.columns.length - 1 || undefined}>{c}</th>)}</tr></thead>
                          <tbody>{b.rows.map((r) => <tr key={r[0]}>{r.map((cell, i) => i === 0 ? <th key={i} scope="row">{cell}</th> : <td key={i} data-end={i === r.length - 1 || undefined}>{cell}</td>)}</tr>)}</tbody>
                        </table>
                      )}
                    </motion.div>
                  </AnimatePresence>
                  {sweep?.id === b.id && (
                    <motion.span key={sweep.n} className={s.sweep} aria-hidden="true"
                      initial={reduced ? { opacity: 0.8 } : { scaleX: 0, opacity: 0.8 }}
                      animate={reduced ? { opacity: 0 } : { scaleX: 1, opacity: 0 }}
                      transition={{ duration: duration.considered * 2, ease: easing.enter, opacity: { duration: duration.considered * 2, ease: easing.standard, delay: reduced ? 0 : duration.considered } }} />
                  )}
                </motion.div>
              ))}
            </div>
            {pickedSel && (
              <button type="button" className={s.askSel} style={{ top: pickedSel.top, left: pickedSel.left }} onMouseDown={(e) => e.preventDefault()} onClick={askSelection}><Sparkles size={12} aria-hidden="true" />Ask about selection</button>
            )}
          </div>
        </div>

        {sheet && (
          <AnimatePresence>
            {open && <motion.div key="scrim" className={s.scrim} onClick={close} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={transitions.enter} />}
          </AnimatePresence>
        )}
        <motion.aside
          id={panelId}
          className={s.dock}
          aria-label={`${name} panel`}
          aria-hidden={!open || undefined}
          inert={!open ? true : undefined}
          initial={false}
          animate={sheet ? { y: open ? 0 : '105%' } : { width: open ? '22.5rem' : 0 }}
          transition={transitions.collapse}
        >
          {panel}
        </motion.aside>
        <p className={s.srOnly} role="status" aria-live="polite">{note}</p>
      </div>
    </MotionConfig>
  )
}

function ChangeCard({ m, onApply, onDiscard }: { m: Message; onApply: () => void; onDiscard: () => void }) {
  const card = m.card
  const diff = useMemo(() => (card ? diffWords(flat(card.before), flat(card.change.after)) : []), [card])
  if (!card) return null
  const state = card.state
  return (
    <div className={s.change} data-state={state}>
      <p className={s.changeLabel}>{labelOf(card.before)}</p>
      <p className={s.diff}>
        {diff.map((d, i) => d.k === 'del' ? <del key={i}>{d.w} </del> : d.k === 'ins' ? <ins key={i}>{d.w} </ins> : <span key={i}>{d.w} </span>)}
      </p>
      <div className={s.changeFoot}>
        {state === 'pending' ? (
          <>
            <button type="button" className={s.applyBtn} data-apply={m.id} onClick={onApply}>Apply</button>
            <button type="button" className={s.ghostBtn} onClick={onDiscard}>Discard</button>
          </>
        ) : (
          <span className={s.status}>
            {state === 'applied' ? <Check size={14} aria-hidden="true" /> : state === 'undone' ? <Undo2 size={14} aria-hidden="true" /> : <X size={14} aria-hidden="true" />}
            {state === 'applied' ? 'Applied to the page' : state === 'undone' ? 'Undone' : 'Discarded'}
            {state === 'undone' && <button type="button" className={s.ghostBtn} data-apply={m.id} onClick={onApply}>Apply</button>}
          </span>
        )}
      </div>
    </div>
  )
}
