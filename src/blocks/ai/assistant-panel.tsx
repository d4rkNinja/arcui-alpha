'use client'
import { AnimatePresence, MotionConfig, motion } from 'motion/react'
import { ArrowUp, Check, CircleAlert, CornerDownRight, RotateCcw, Square, Undo2, X } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { iconSize, duration } from '../../design-system/tokens/tokens'
import { collapse, transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useInterval } from '../../hooks/use-timers'
import { flameMark, kilnSketch } from './assistant-panel-art'
import { Button } from '../../components/actions/button/button'
import { GlideHighlight } from '../../design-system/motion/indicator'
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
  title: 'Kiln room rebuild',
  meta: 'Quote summary for the Ashgrove pottery studio, updated 3 March',
  blocks: [
    { id: 'brief', kind: 'paragraph', label: 'Brief', text: 'The Ashgrove studio is replacing its old electric kiln with a gas kiln and moving the firing room to the back of the building. The new room needs a vented hood, a concrete floor and a locked gas cabinet before the first firing can happen.' },
    { id: 'time-h', kind: 'heading', text: 'Timetable' },
    { id: 'time', kind: 'paragraph', label: 'Weeks', text: 'Demolition takes the first week of March. The floor is poured in week two and cures for ten days. The kiln arrives in week six, and a test firing is planned for the end of April.' },
    { id: 'equip-h', kind: 'heading', text: 'Equipment' },
    { id: 'equip', kind: 'table', label: 'Order list', columns: ['Item', 'Qty', 'Lead time', 'Cost'], rows: [['Gas kiln, 60 litre', '1', '9 weeks', '£4,200'], ['Shelf and prop set', '2', '2 weeks', '£310'], ['Extraction hood', '1', '5 weeks', '£1,150']] },
    { id: 'risk-h', kind: 'heading', text: 'Risks' },
    { id: 'risk', kind: 'paragraph', label: 'Watch', text: 'The gas safety inspection cannot be booked until the hood is fitted, so any delay to the hood moves the first firing.' },
  ],
}
const sampleSuggestions = ['Which order goes in first?', 'Make the brief shorter', 'Add a deposit column']
const CHUNK_MS = 34

const flat = (b: PanelBlock) => (b.kind === 'table' ? [b.columns.join(' | '), ...b.rows.map((r) => r.join(' | '))].join(' / ') : b.text)
const labelOf = (b: PanelBlock) => (b.kind === 'heading' ? b.text : b.label ?? 'Block')
const money = (n: number) => `£${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`

/** Columns whose every cell leads with a figure align to the end. The first column names the row. */
const isNumberColumn = (rows: string[][], i: number) => i > 0 && rows.every((r) => /^[^a-z]*\d/i.test(r[i] ?? ''))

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
  /** The page the assistant reads and edits. Passing a new object resets the assistant's copy. */
  page?: PanelPage
  /** Answers a prompt. Abort work when the signal fires. Throw to show the error state with Retry. */
  respond?: (request: PanelRequest) => PanelReply | Promise<PanelReply>
  /** Called after Apply with the change and the page after it. */
  onApply?: (change: AppliedChange, page: PanelPage) => void
  /** Called after Undo with the reverted change and the restored page. */
  onUndo?: (change: AppliedChange, page: PanelPage) => void
  /** Whether the floating assistant starts open. */
  defaultOpen?: boolean
  /** Suggested prompts in the empty thread. Unused ones return after each finished answer. */
  suggestions?: string[]
  /** Name and model shown in the assistant header, and the mark beside them. */
  assistant?: { name?: string; model?: string; mark?: ReactNode }
  /** Extra class on the root. */
  className?: string
}

/** A quote summary page with a floating assistant in its corner. A launcher opens a small chat card over the page. Answers stream in, and proposed edits to the page wait for Apply, Discard or Undo. */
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
  const name = assistant?.name ?? 'Tern'
  const model = assistant?.model ?? 'Skerry 2 lite'
  const mark = assistant?.mark ?? <span className={s.art} aria-hidden="true" dangerouslySetInnerHTML={{ __html: flameMark }} />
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
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const pageRef = useRef<HTMLDivElement>(null)
  const thread = useRef<HTMLDivElement>(null)
  const composer = useRef<HTMLTextAreaElement>(null)
  const launcher = useRef<HTMLButtonElement>(null)
  const undoBtn = useRef<HTMLButtonElement>(null)
  const abort = useRef<AbortController | null>(null)
  const stream = useRef<{ id: string; pending: string; finished: boolean; change?: PanelChange } | null>(null)
  const failedOnce = useRef(false)
  const seq = useRef(0)
  const sweepSeq = useRef(0)
  const focusApply = useRef<string | null>(null)

  const scripted = (req: PanelRequest): PanelReply => {
    const p = req.prompt.toLowerCase()
    const blocks = req.page.blocks
    if (p.includes('deposit')) {
      const b = blocks.find((x) => x.kind === 'table')
      if (b && b.kind === 'table' && !b.columns.includes('Deposit')) {
        const rows = b.rows.map((r) => [...r, money(Math.round(Number(r[r.length - 1].replace(/\D/g, '')) * 0.3))])
        return { text: 'I added a Deposit column at thirty percent of each cost. Check the table before you apply it.', change: { blockId: b.id, after: { ...b, columns: [...b.columns, 'Deposit'], rows } } }
      }
      return { text: 'The order list already has a deposit column.' }
    }
    if (p.includes('short') || p.includes('brief')) {
      const b = blocks.find((x) => x.id === 'brief')
      if (b && b.kind === 'paragraph') return { text: 'I trimmed the brief and kept every requirement. Check the edit before you apply it.', change: { blockId: b.id, after: { ...b, text: 'The Ashgrove studio is swapping its electric kiln for a gas kiln in a new firing room at the back. The room needs a vented hood, a concrete floor and a locked gas cabinet before the first firing.' } } }
    }
    if (p.includes('first') || p.includes('order')) return { text: 'Order the kiln first, because it takes nine weeks. The extraction hood takes five weeks, and the gas inspection cannot be booked until it is fitted, so place that order the same day.' }
    if (req.selection) return { text: `I read the passage you picked from ${req.selection.label}. Ask me to shorten it, explain it or change a figure.` }
    if (!failedOnce.current) {
      failedOnce.current = true
      throw new Error('No answer came back.')
    }
    return { text: 'I can say which order goes in first, shorten the brief or add a deposit column. Pick one of the suggested prompts.' }
  }

  const patchMsg = (id: string, change: Partial<Message> | ((m: Message) => Partial<Message>)) =>
    setMessages((cur) => cur.map((m) => (m.id === id ? { ...m, ...(typeof change === 'function' ? change(m) : change) } : m)))

  const finish = (id: string, change?: PanelChange) => {
    stream.current = null
    abort.current = null
    setBusy(false)
    const before = change ? page.blocks.find((b) => b.id === change.blockId) : undefined
    patchMsg(id, { status: 'done', card: change && before ? { change, before, state: 'pending' } : undefined })
    setNote(change && before ? `Answer ready. It proposes an edit to ${labelOf(before)}.` : 'Answer ready.')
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
    setNote('Looking through the quote.')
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
      setNote(`${name} could not answer.`)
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
    setSweep({ id: change.blockId, n: ++sweepSeq.current })
    onApply?.(applied, next)
    setNote('Edit applied to the page. You can undo it.')
    window.requestAnimationFrame(() => undoBtn.current?.focus())
  }
  const doUndo = () => {
    if (!undo) return
    const { applied, messageId } = undo
    const next = { ...page, blocks: page.blocks.map((b) => (b.id === applied.blockId ? applied.before : b)) }
    setPage(next)
    setMessages((cur) => cur.map((m) => (m.id === messageId && m.card ? { ...m, card: { ...m.card, state: 'undone' as CardState } } : m)))
    setUndo(null)
    setSweep({ id: applied.blockId, n: ++sweepSeq.current })
    onUndo?.(applied, next)
    setNote('Edit undone.')
    focusApply.current = messageId
  }
  const discard = (m: Message) => {
    if (!m.card) return
    patchMsg(m.id, { card: { ...m.card, state: 'discarded' } })
    setNote('Edit discarded.')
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
  }, [messages, reduced, open])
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
    setPickedSel({ blockId: el.dataset.block ?? '', label: block ? labelOf(block) : 'Selection', text, top: r.bottom - h.top + host.scrollTop + 6, left: Math.max(0, Math.min(r.left - h.left, host.clientWidth - 160)) })
  }
  const askSelection = () => {
    if (!pickedSel) return
    setContext({ blockId: pickedSel.blockId, label: pickedSel.label, text: pickedSel.text })
    setPickedSel(null)
    window.getSelection()?.removeAllRanges()
    setOpen(true)
    window.requestAnimationFrame(() => composer.current?.focus())
  }

  const openCard = () => {
    setOpen(true)
    window.requestAnimationFrame(() => composer.current?.focus())
  }
  const close = () => {
    setOpen(false)
    window.requestAnimationFrame(() => launcher.current?.focus())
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
  const askLabel = `Message ${name}`

  const suggestList = showSuggest && (
    <ul className={s.prompts} aria-label="Suggested prompts">
      <GlideHighlight hover="[data-glide-row]" className={s.glide} />
      {offered.map((x) => (
        <li key={x}>
          {/* reuse-ok: the whole suggestion row is one hit area and long prompts wrap */}
          <button type="button" data-glide-row="" className={s.promptBtn} onClick={() => void send(x)}><CornerDownRight size={iconSize.sm} aria-hidden="true" />{x}</button>
        </li>
      ))}
    </ul>
  )

  return (
    <MotionConfig reducedMotion={reduced ? 'always' : 'never'}>
      <div ref={root} data-house="" className={`${s.root} ${className ?? ''}`}>
        <div className={s.pageWrap}>
          <header className={s.pageHead}>
            <div className={s.titles}>
              <h1 className={s.h1}>{page.title}</h1>
              {page.meta && <p className={s.muted}>{page.meta}</p>}
            </div>
            <AnimatePresence initial={false}>
              {undo && (
                <motion.div key="undo" className={s.undoWrap} {...collapse}>
                  <Button variant="ghost" size="sm" ref={undoBtn} type="button" className={s.textBtn} onClick={doUndo}><Undo2 size={iconSize.xs} aria-hidden="true" />Undo edit to {labelOf(undo.applied.after)}</Button>
                </motion.div>
              )}
            </AnimatePresence>
          </header>
          <div ref={pageRef} className={s.page} onMouseUp={readSelection} onKeyUp={readSelection}>
            <div className={s.pageCol}>
              {page.blocks.map((b) => (
                <motion.div key={b.id} layout={reduced ? false : 'position'} className={s.block} data-kind={b.kind} data-block={b.id} transition={transitions.collapse}>
                  {b.kind !== 'heading' && b.label && <span className={s.caption}>{b.label}</span>}
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.div key={flat(b)} className={s.blockBody} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={transitions.instant}>
                      {b.kind === 'heading' && <h2 className={s.h2}>{b.text}</h2>}
                      {b.kind === 'paragraph' && <p className={s.p}>{b.text}</p>}
                      {b.kind === 'table' && (
                        <div className={s.tableWrap}>
                          {/* reuse-ok: a static table inside a document page, with no sorting or row actions */}
                          <table className={s.table}>
                            <thead><tr>{b.columns.map((c, i) => <th key={c} scope="col" data-end={isNumberColumn(b.rows, i) || undefined}>{c}</th>)}</tr></thead>
                            <tbody>{b.rows.map((r) => <tr key={r[0]}>{r.map((cell, i) => i === 0 ? <th key={i} scope="row">{cell}</th> : <td key={i} data-end={isNumberColumn(b.rows, i) || undefined}>{cell}</td>)}</tr>)}</tbody>
                          </table>
                        </div>
                      )}
                    </motion.div>
                  </AnimatePresence>
                  {sweep?.id === b.id && (
                    <motion.span key={sweep.n} className={s.sweep} aria-hidden="true"
                      initial={reduced ? { opacity: 0.8 } : { scaleX: 0, opacity: 0.8 }}
                      animate={reduced ? { opacity: 0 } : { scaleX: 1, opacity: 0 }}
                      transition={reduced ? transitions.instant : transitions.page} />
                  )}
                </motion.div>
              ))}
            </div>
            {pickedSel && (
              <Button type="button" variant="secondary" size="sm" className={s.askSel} style={{ top: pickedSel.top, left: pickedSel.left }} onMouseDown={(e) => e.preventDefault()} onClick={askSelection}><span className={s.artSm} aria-hidden="true" dangerouslySetInnerHTML={{ __html: flameMark }} />Ask about this passage</Button>
            )}
          </div>
        </div>

        <AnimatePresence initial={false}>
          {!open && (
            <motion.div key="launcher" className={s.launcher}
              initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={transitions.enter}>
              <Button ref={launcher} type="button" variant="secondary" aria-expanded={false} aria-label={`Open ${name}`} onClick={openCard}>
                <span className={s.mark} aria-hidden="true">{mark}</span>{name}
              </Button>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence initial={false}>
          {open && (
            <motion.aside key="float" id={panelId} data-house="" className={s.float} aria-label={`${name} assistant`} onKeyDown={onKey}
              initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }} transition={transitions.enter}>
              <header className={s.panelHead}>
                <span className={s.mark} aria-hidden="true">{mark}</span>
                <span className={s.who}><span className={s.name}>{name}</span><span className={s.model}>{model}</span></span>
                <Button type="button" variant="ghost" size="sm" iconOnly className={s.iconBtn} aria-label="Close assistant" aria-expanded={open} aria-controls={panelId} onClick={close}><X size={iconSize.md} aria-hidden="true" /></Button>
              </header>
              <div ref={thread} className={s.thread} data-empty={!messages.length || undefined}>
                {!messages.length && (
                  <div className={s.empty}>
                    <span className={s.sketch} aria-hidden="true" dangerouslySetInnerHTML={{ __html: kilnSketch }} />
                    <p className={s.askTitle}>What do you need from {page.title}?</p>
                    <p className={s.muted}>Answers are simulated. Check every edit before you apply it.</p>
                  </div>
                )}
                {messages.map((m) => (
                  <motion.div key={m.id} className={s.msg} data-role={m.role} initial={reduced ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={transitions.enter}>
                    <span className={s.speaker}>{m.role === 'user' ? 'You' : name}</span>
                    <div className={s.msgBody}>
                      {m.role === 'user' ? (
                        <p className={s.said}>{m.context && <span className={s.ctxTag}>{m.context.label}</span>}{m.text}</p>
                      ) : (
                        <>
                          {(m.text || m.status === 'streaming') && (
                            <p className={s.answer}>
                              {m.text}
                              {m.status === 'streaming' && !m.text && <span className={s.muted}>Looking through the quote<span className={s.dots} aria-hidden="true" /></span>}
                            </p>
                          )}
                          {m.status === 'stopped' && <p className={s.status}><Square size={iconSize.xs} aria-hidden="true" />Stopped</p>}
                          {m.status === 'error' && (
                            <div className={s.errorRow} role="group" aria-label="Problem">
                              <span className={s.status} data-tone="danger"><CircleAlert size={iconSize.sm} aria-hidden="true" />{name} could not answer</span>
                              <Button type="button" variant="ghost" size="sm" className={s.textBtn} onClick={() => void send(m.prompt ?? '', m.id)}><RotateCcw size={iconSize.xs} aria-hidden="true" />Retry</Button>
                            </div>
                          )}
                          {m.card && <ChangeCard m={m} onApply={() => apply(m)} onDiscard={() => discard(m)} />}
                        </>
                      )}
                    </div>
                  </motion.div>
                ))}
                {suggestList}
              </div>
              <form className={s.composer} onSubmit={(e) => { e.preventDefault(); void send(draft) }}>
                {context && (
                  <span className={s.ctx} title={context.text}>
                    <span className={s.ctxText}>{context.label}: {context.text}</span>
                    <Button type="button" variant="ghost" size="xs" iconOnly className={s.ctxX} aria-label="Remove picked passage" onClick={() => setContext(null)}><X size={iconSize.xs} aria-hidden="true" /></Button>
                  </span>
                )}
                {/* reuse-ok: a chat composer with no visible label; Textarea always draws one above the field */}
                <textarea ref={composer} rows={2} className={s.input} aria-label={askLabel} placeholder={askLabel} value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={onComposerKey} />
                <div className={s.composerFoot}>
                  <span className={s.hint}>Enter sends. Shift and Enter starts a new line.</span>
                  {busy ? (
                    <Button type="button" variant="primary" size="sm" iconOnly className={s.send} aria-label="Stop" onClick={stop}><Square size={iconSize.xs} aria-hidden="true" /></Button>
                  ) : (
                    <Button variant="primary" size="sm" iconOnly type="submit" className={s.send} aria-label="Send" disabled={!draft.trim()}><ArrowUp size={iconSize.md} aria-hidden="true" /></Button>
                  )}
                </div>
              </form>
            </motion.aside>
          )}
        </AnimatePresence>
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
      <div className={s.changeHead}>
        <span className={s.changeLabel}>Proposed edit to {labelOf(card.before)}</span>
      </div>
      <p className={s.diff}>
        {diff.map((d, i) => d.k === 'del' ? <del key={i}>{d.w} </del> : d.k === 'ins' ? <ins key={i}>{d.w} </ins> : <span key={i}>{d.w} </span>)}
      </p>
      <div className={s.changeFoot}>
        {state === 'pending' ? (
          <>
            <Button type="button" variant="soft" size="sm" className={s.applyBtn} data-apply={m.id} onClick={onApply}>Apply</Button>
            <Button type="button" variant="ghost" size="sm" className={s.textBtn} onClick={onDiscard}>Discard</Button>
          </>
        ) : (
          <span className={s.status}>
            {state === 'applied' ? <Check size={iconSize.sm} aria-hidden="true" /> : state === 'undone' ? <Undo2 size={iconSize.sm} aria-hidden="true" /> : <X size={iconSize.sm} aria-hidden="true" />}
            {state === 'applied' ? 'Applied to the page' : state === 'undone' ? 'Undone' : 'Discarded'}
            {state === 'undone' && <Button type="button" variant="ghost" size="sm" className={s.textBtn} data-apply={m.id} onClick={onApply}>Apply</Button>}
          </span>
        )}
      </div>
    </div>
  )
}
