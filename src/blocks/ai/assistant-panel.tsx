'use client'
import { AnimatePresence, MotionConfig, motion } from 'motion/react'
import { ArrowUp, Check, CircleAlert, FileText, RotateCcw, Sparkles, Square, TextQuote, Undo2, X } from 'lucide-react'
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { iconSize, duration } from '../../design-system/tokens/tokens'
import { transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useInterval } from '../../hooks/use-timers'
import { ProviderMark } from './agent-approvals-marks'
import { Button } from '../../components/actions/button/button'
import { TextShimmer } from '../../components/typography/text-shimmer/text-shimmer'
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
  title: 'Onboarding redesign',
  meta: 'Project brief, updated 3 March',
  blocks: [
    { id: 'brief', kind: 'paragraph', label: 'Summary', text: 'New workspaces currently face a long setup before they see anything useful. This project replaces the seven step wizard with a short checklist, sample data and an invite prompt, so a team can try the product in its first session.' },
    { id: 'goal-h', kind: 'heading', text: 'Goals' },
    { id: 'goal', kind: 'paragraph', label: 'Goals', text: 'Cut median setup time from 11 minutes to 4. Raise the share of workspaces that invite a teammate in week one from 22 to 35 percent.' },
    { id: 'plan-h', kind: 'heading', text: 'Milestones' },
    { id: 'plan', kind: 'table', label: 'Milestones', columns: ['Milestone', 'Weeks', 'Budget'], rows: [['Checklist', '3', '$18,000'], ['Sample data', '2', '$9,500'], ['Invite prompt', '1', '$4,000']] },
    { id: 'risk-h', kind: 'heading', text: 'Risks' },
    { id: 'risk', kind: 'paragraph', label: 'Risks', text: 'Sample data must be easy to remove, or support will see confused customers. Invites depend on the new email service.' },
  ],
}
const sampleSuggestions = ['What ships first?', 'Shorten the summary', 'Add a contingency column']
const CHUNK_MS = 34

const flat = (b: PanelBlock) => (b.kind === 'table' ? [b.columns.join(' | '), ...b.rows.map((r) => r.join(' | '))].join(' / ') : b.text)
const labelOf = (b: PanelBlock) => (b.kind === 'heading' ? b.text : b.label ?? 'Block')
const money = (n: number) => '$' + String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',')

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
  /** Whether the assistant starts open. When unset it starts open beside the page, and closed where it would cover it. */
  defaultOpen?: boolean
  /** Suggested prompts in the empty thread. Unused ones return after each finished answer. */
  suggestions?: string[]
  /** Name and model shown in the assistant header, and the mark beside them. */
  assistant?: { name?: string; model?: string; mark?: ReactNode }
  /** Extra class on the root. */
  className?: string
}

/** A project page with an assistant docked beside it, or as a bottom sheet when narrow. Answers stream in, and proposed edits to the page wait for Apply, Discard or Undo. */
export function AssistantPanel({
  page: pageProp = samplePage,
  respond,
  onApply,
  onUndo,
  defaultOpen,
  suggestions = sampleSuggestions,
  assistant,
  className,
}: AssistantPanelProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const name = assistant?.name ?? 'Assistant'
  const model = assistant?.model ?? 'Atlas Large'
  const mark = assistant?.mark ?? <ProviderMark provider="anthropic" size="sm" />
  const [narrow, setNarrow] = useState(false)
  const [src, setSrc] = useState(pageProp)
  const [page, setPage] = useState(pageProp)
  if (src !== pageProp) {
    setSrc(pageProp)
    setPage(pageProp)
  }
  const [open, setOpen] = useState(defaultOpen ?? true)
  const [measured, setMeasured] = useState(false)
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
    if (p.includes('contingency')) {
      const b = blocks.find((x) => x.kind === 'table')
      if (b && b.kind === 'table' && !b.columns.includes('Contingency')) {
        const rows = b.rows.map((r) => [...r, money(Math.round(Number(r[r.length - 1].replace(/\D/g, '')) * 0.1))])
        return { text: 'I added a contingency column at 10 percent of each budget. Check it before you apply.', change: { blockId: b.id, after: { ...b, columns: [...b.columns, 'Contingency'], rows } } }
      }
      return { text: 'The milestones already have a contingency column.' }
    }
    if (p.includes('short') || p.includes('summary')) {
      const b = blocks.find((x) => x.id === 'brief')
      if (b && b.kind === 'paragraph') return { text: 'I cut the summary to two sentences and kept the three changes.', change: { blockId: b.id, after: { ...b, text: 'New workspaces face a long setup before they see anything useful. We will replace the seven step wizard with a short checklist, sample data and an invite prompt.' } } }
    }
    if (p.includes('first') || p.includes('ship')) return { text: 'The checklist ships first. It takes three weeks, and the sample data and invite prompt both hang off it.' }
    if (req.selection) return { text: `I read the passage you picked from ${req.selection.label}. Ask me to shorten it, explain it or change a figure.` }
    if (!failedOnce.current) {
      failedOnce.current = true
      throw new Error('No answer came back.')
    }
    return { text: 'I can say what ships first, shorten the summary or add a contingency column.' }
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
    setNote('Reading the page.')
    const ctl = new AbortController()
    abort.current = ctl
    stream.current = { id: aid, pending: '', finished: false }
    try {
      const request: PanelRequest = { prompt: text, page, selection: ctx, signal: ctl.signal }
      // The pause is cleared with the request, so Stop or unmount leaves no timer behind.
      await new Promise<void>((r) => {
        const wait = window.setTimeout(r, CHUNK_MS * 8)
        ctl.signal.addEventListener('abort', () => { window.clearTimeout(wait); r() }, { once: true })
      })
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
  // Measured before the first paint: on a narrow frame the sheet covers the page, so nobody gets it unasked.
  useLayoutEffect(() => {
    const width = root.current?.offsetWidth ?? 0
    if (!width || width >= 640) return
    setNarrow(true)
    setMeasured(true)
    if (defaultOpen === undefined) setOpen(false)
  }, [defaultOpen])
  useEffect(() => {
    const el = root.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const watch = new ResizeObserver(([e]) => setNarrow(e.contentRect.width < 640))
    watch.observe(el)
    return () => watch.disconnect()
  }, [])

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

  const enter = reduced ? { duration: 0 } : transitions.collapse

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
                <motion.div key="undo" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={transitions.enter}>
                  <Button variant="secondary" size="sm" ref={undoBtn} type="button" aria-label={`Undo edit to ${labelOf(undo.applied.after)}`} onClick={doUndo}><Undo2 size={iconSize.sm} aria-hidden="true" />Undo edit</Button>
                </motion.div>
              )}
            </AnimatePresence>
          </header>
          <div ref={pageRef} className={s.page} tabIndex={0} role="region" aria-label="Page content" onMouseUp={readSelection} onKeyUp={readSelection}>
            {page.blocks.map((b) => (
              <motion.div key={b.id} layout={reduced ? false : 'position'} className={s.block} data-kind={b.kind} data-block={b.id} transition={transitions.collapse}>
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div key={flat(b)} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={transitions.instant}>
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
            {pickedSel && (
              <Button type="button" variant="secondary" size="sm" className={s.askSel} style={{ top: pickedSel.top, left: pickedSel.left }} onMouseDown={(e) => e.preventDefault()} onClick={askSelection}><Sparkles size={iconSize.sm} aria-hidden="true" />Ask about this</Button>
            )}
          </div>
          <AnimatePresence initial={false}>
            {!open && (
              <motion.div key="launcher" className={s.launcher} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={transitions.enter}>
                <Button ref={launcher} type="button" variant="secondary" aria-expanded={false} aria-label={`Open ${name}`} onClick={openCard}>
                  <span aria-hidden="true">{mark}</span>Ask {name.toLowerCase()}
                </Button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* The key drops the unpainted sheet outright, so it never animates away on load. */}
        <AnimatePresence initial={false} key={measured ? 'narrow' : 'first'}>
          {open && (
            <motion.aside key={narrow ? 'sheet' : 'dock'} id={panelId} data-house="" className={s.panel} data-narrow={narrow || undefined} aria-label={`${name} panel`} onKeyDown={onKey}
              initial={narrow ? { opacity: 0, y: 24 } : { width: 0 }} animate={narrow ? { opacity: 1, y: 0 } : { width: 'auto' }} exit={narrow ? { opacity: 0, y: 24 } : { width: 0 }} transition={enter}>
              <div className={s.panelInner}>
                <header className={s.panelHead}>
                  <span aria-hidden="true">{mark}</span>
                  <span className={s.name}>{name}</span>
                  <span className={s.model}>{model}</span>
                  <Button type="button" variant="ghost" size="sm" iconOnly className={s.close} aria-label="Close assistant" aria-expanded={open} aria-controls={panelId} onClick={close}><X size={iconSize.md} aria-hidden="true" /></Button>
                </header>
                <div ref={thread} className={s.thread} tabIndex={0} role="region" aria-label="Conversation">
                  {!messages.length && (
                    <div className={s.empty}>
                      <p className={s.askTitle}>Ask about {page.title}</p>
                      <p className={s.muted}>Simulated replies. Review edits before applying.</p>
                    </div>
                  )}
                  {messages.map((m) => (
                    <motion.div key={m.id} className={s.msg} data-role={m.role} initial={reduced ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={transitions.enter}>
                      {m.role === 'user' ? (
                        <p className={s.said}>{m.context && <span className={s.ctxTag}>{m.context.label}</span>}{m.text}</p>
                      ) : (
                        <>
                          {m.status === 'streaming' && !m.text && <TextShimmer>Reading the page</TextShimmer>}
                          {m.text && <p className={s.answer}>{m.text}</p>}
                          {m.status === 'stopped' && <p className={s.status}><Square size={iconSize.xs} aria-hidden="true" />Stopped</p>}
                          {m.status === 'error' && (
                            <div className={s.errorRow} role="group" aria-label="Problem">
                              <span className={s.status} data-tone="danger"><CircleAlert size={iconSize.sm} aria-hidden="true" />{name} could not answer</span>
                              <Button type="button" variant="secondary" size="sm" onClick={() => void send(m.prompt ?? '', m.id)}><RotateCcw size={iconSize.sm} aria-hidden="true" />Retry</Button>
                            </div>
                          )}
                          {m.card && <ChangeCard m={m} onApply={() => apply(m)} onDiscard={() => discard(m)} />}
                          {idle && m === last && (m.status === 'stopped' || (m.status === 'done' && m.card?.state !== 'applied')) && (
                            <Button type="button" variant="ghost" size="sm" className={s.again} onClick={() => { composer.current?.focus(); void send(m.prompt ?? '', m.id) }}><RotateCcw size={iconSize.sm} aria-hidden="true" />Regenerate</Button>
                          )}
                        </>
                      )}
                    </motion.div>
                  ))}
                  {showSuggest && (
                    <ul className={s.prompts} aria-label="Suggested prompts">
                      {offered.map((x) => (
                        <li key={x}><Button type="button" variant="secondary" size="sm" onClick={(e) => { if (e.detail === 0) composer.current?.focus(); void send(x) }}>{x}</Button></li>
                      ))}
                    </ul>
                  )}
                </div>
                <form className={s.composer} onSubmit={(e) => { e.preventDefault(); void send(draft) }}>
                  <span className={s.ctx} title={context?.text}>
                    {context ? <TextQuote size={iconSize.sm} aria-hidden="true" /> : <FileText size={iconSize.sm} aria-hidden="true" />}
                    <span className={s.ctxText}>{context ? `${context.label}: ${context.text}` : 'This page'}</span>
                    {context && <Button type="button" variant="ghost" size="xs" iconOnly aria-label="Remove picked passage" onClick={() => setContext(null)}><X size={iconSize.xs} aria-hidden="true" /></Button>}
                  </span>
                  <div className={s.field}>
                    {/* reuse-ok: a chat composer with no visible label; Textarea always draws one above the field */}
                    <textarea ref={composer} rows={1} className={s.input} aria-label={askLabel} placeholder="Ask about this page" value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={onComposerKey} />
                    {busy ? (
                      <Button type="button" variant="primary" size="sm" iconOnly className={s.send} aria-label="Stop" onClick={stop}><Square size={iconSize.xs} fill="currentColor" aria-hidden="true" /></Button>
                    ) : (
                      <Button variant="primary" size="sm" iconOnly type="submit" className={s.send} aria-label="Send" disabled={!draft.trim()}><ArrowUp size={iconSize.md} aria-hidden="true" /></Button>
                    )}
                  </div>
                </form>
              </div>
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
  const { state, before } = card
  const after = card.change.after
  const added = before.kind === 'table' && after.kind === 'table' && after.columns.length > before.columns.length ? after : null
  return (
    <div className={s.change} data-state={state}>
      <span className={s.changeLabel}>Edit to {labelOf(before)}</span>
      {added ? (
        <dl className={s.added} aria-label={`Adds column ${added.columns[added.columns.length - 1]}`}>
          {added.rows.map((r) => <div key={r[0]}><dt>{r[0]}</dt><dd><ins>{r[r.length - 1]}</ins></dd></div>)}
        </dl>
      ) : (
        <p className={s.diff}>
          {diff.map((d, i) => d.k === 'del' ? <del key={i}>{d.w} </del> : d.k === 'ins' ? <ins key={i}>{d.w} </ins> : <span key={i}>{d.w} </span>)}
        </p>
      )}
      <div className={s.changeFoot}>
        {state === 'pending' ? (
          <>
            <Button type="button" variant="ghost" size="sm" onClick={onDiscard}>Discard</Button>
            <Button type="button" variant="soft" size="sm" data-apply={m.id} onClick={onApply}>Apply</Button>
          </>
        ) : (
          <span className={s.status}>
            {state === 'applied' ? <Check size={iconSize.sm} aria-hidden="true" /> : state === 'undone' ? <Undo2 size={iconSize.sm} aria-hidden="true" /> : <X size={iconSize.sm} aria-hidden="true" />}
            {state === 'applied' ? 'Applied to the page' : state === 'undone' ? 'Undone' : 'Discarded'}
            {state === 'undone' && <Button type="button" variant="ghost" size="sm" data-apply={m.id} onClick={onApply}>Apply</Button>}
          </span>
        )}
      </div>
    </div>
  )
}
