'use client'
import { AnimatePresence, motion } from 'motion/react'
import * as Dialog from '@radix-ui/react-dialog'
import { useCallback, useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { Check, CircleAlert, Copy, CornerDownLeft, FileText, GitPullRequest, KeyRound, LoaderCircle, Moon, Receipt, Rocket, Search, SquareTerminal, Ticket, UserPlus, Users, FilePlus2 } from 'lucide-react'
import { pop, scrim, transitions } from '../../../design-system/motion/presets'
import { ElasticIndicator, GlideHighlight } from '../../../design-system/motion/indicator'
import { iconSize, duration, easing } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { cx } from '../../../utilities/cx'
import { Button } from '../../actions/button/button'
import { Switch } from '../../inputs/switch/switch'
import { AssistantMark } from './ask-palette-art'
import s from './ask-palette.module.css'

export type AiCommandItem = {
  id: string
  label: string
  group?: string
  icon?: ReactNode
  meta?: string
  shortcut?: string
  keywords?: string
  suggested?: boolean
  onSelect?: () => void
}
export type AiCommandSource = { id: string; title: string; description?: string; mark?: ReactNode; href?: string }
export type AiCommandAction = {
  id: string
  label: string
  meta?: string
  mark?: ReactNode
  run?: (signal: AbortSignal) => Promise<string | void>
  runningLabel?: string
  doneLabel?: string
  errorLabel?: string
  doneMeta?: string
}
export type AiCommandAnswer = { text?: string; sources?: AiCommandSource[]; actions?: AiCommandAction[] }
export type AiCommandTools = { signal: AbortSignal; append: (delta: string) => void; setSources: (sources: AiCommandSource[]) => void }
export type AiCommandMode = 'search' | 'ask'

export type AiCommandProps = {
  /** Pages and actions to find. Rows marked suggested show while the query is empty. */
  items?: AiCommandItem[]
  /** Runs when a page or action is chosen with Enter or a click. */
  onSelect?: (item: AiCommandItem) => void
  /** Answers a question. Stream text with append, list footnotes early with setSources, and resolve with sources and actions. Throw to show the error state. */
  onAsk?: (question: string, tools: AiCommandTools) => Promise<AiCommandAnswer | void>
  /** Runs after a follow-up action finishes, with the label it ended on. */
  onAction?: (action: AiCommandAction, result: string) => void
  /** Runs when a footnote or its marker in the text is chosen. */
  onSourceSelect?: (source: AiCommandSource) => void
  /** Questions offered while the desk is open and the box is empty. */
  suggestedQuestions?: string[]
  /** The assistant that answers. */
  model?: { name: string; mark?: ReactNode }
  /** Mode on first render. */
  defaultMode?: AiCommandMode
  /** Text in the box on first render. */
  defaultQuery?: string
  /** Runs when the desk switches between finding and asking. */
  onModeChange?: (mode: AiCommandMode) => void
  /** Escape on an empty box. */
  onClose?: () => void
  /** Input placeholders per mode. */
  placeholder?: { search?: string; ask?: string }
  /** Status line while the assistant works, before any text arrives. */
  thinkingLabel?: string
  /** Plays a looping walkthrough while on screen. Stops on the first real pointer or key press inside. */
  autoPlay?: boolean
  /** Listens for Cmd+K or Ctrl+K on the page and focuses the input. */
  hotkey?: boolean
  /** Focus the input on mount. */
  autoFocus?: boolean
  /** Height of the results area in px. */
  height?: number
  /** Adds the floating shadow, for use inside a dialog. */
  elevated?: boolean
  /** Demo only: make the simulated answer and actions fail. */
  failures?: boolean
  /** Class on the root. */
  className?: string
  /** Inline styles on the root. */
  style?: CSSProperties
  /** Accessible name of the desk. */
  'aria-label'?: string
}

const icon = (Glyph: typeof Search) => <Glyph size={iconSize.md} aria-hidden="true" />
const sampleItems: AiCommandItem[] = [
  { id: 'invoices', label: 'Invoices', group: 'Pages', icon: icon(Receipt), suggested: true, shortcut: 'G I', keywords: 'billing payments' },
  { id: 'deploys', label: 'Deploys', group: 'Pages', icon: icon(Rocket), suggested: true, shortcut: 'G D', keywords: 'releases builds' },
  { id: 'members', label: 'Members', group: 'Pages', icon: icon(Users), shortcut: 'G M', keywords: 'team people access' },
  { id: 'keys', label: 'API keys', group: 'Pages', icon: icon(KeyRound), meta: 'Settings', keywords: 'tokens secrets' },
  { id: 'new-invoice', label: 'Create invoice', group: 'Actions', icon: icon(FilePlus2), suggested: true, shortcut: 'C', keywords: 'billing new' },
  { id: 'invite', label: 'Invite teammate', group: 'Actions', icon: icon(UserPlus), suggested: true, shortcut: 'I', keywords: 'member add people' },
  { id: 'rotate', label: 'Rotate API key', group: 'Actions', icon: icon(KeyRound), keywords: 'token secret revoke' },
  { id: 'theme', label: 'Switch theme', group: 'Actions', icon: icon(Moon), keywords: 'dark light appearance' },
]
const sampleQuestions = ['Why did the last production deploy fail?', 'Which invoices are overdue?', 'Who still has admin access?']
const SAMPLE_QUESTION = sampleQuestions[0]
const sampleSources: AiCommandSource[] = [
  { id: 's1', title: 'Build log 482', description: 'The type check stopped the build.', mark: icon(SquareTerminal) },
  { id: 's2', title: 'Pull request 214', description: 'Renames the billing client.', mark: icon(GitPullRequest) },
]
const sampleAnswer = 'Deploy 482 failed at the type check [1]. Pull request 214 renamed the billing client, and the invoices page still imports the old name [2]. The previous release is still serving traffic.'

const pause = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    if (signal.aborted) return reject(new DOMException('Aborted', 'AbortError'))
    const onAbort = () => { window.clearTimeout(id); reject(new DOMException('Aborted', 'AbortError')) }
    const id = window.setTimeout(() => { signal.removeEventListener('abort', onAbort); resolve() }, ms)
    signal.addEventListener('abort', onAbort, { once: true })
  })

const sampleActions = (fail: boolean): AiCommandAction[] => [
  {
    id: 'log', label: 'Open the build log', meta: 'Deploys', mark: icon(SquareTerminal),
    runningLabel: 'Opening the build log', errorLabel: 'The log did not open. Press Enter to try again', doneMeta: 'Simulated',
    run: async (signal) => { await pause(700, signal); if (fail) throw new Error('failed'); return 'Build log opened' },
  },
  {
    id: 'ticket', label: 'Draft a fix ticket', meta: 'Tickets', mark: icon(Ticket),
    runningLabel: 'Drafting the ticket', errorLabel: 'The ticket was not saved. Press Enter to try again', doneMeta: 'Simulated',
    run: async (signal) => { await pause(900, signal); if (fail) throw new Error('failed'); return 'Ticket 318 drafted' },
  },
]

type AskState = { q: string; status: 'idle' | 'thinking' | 'streaming' | 'done' | 'error'; text: string; sources: AiCommandSource[]; actions: AiCommandAction[]; error: string }
const emptyAsk: AskState = { q: '', status: 'idle', text: '', sources: [], actions: [], error: '' }
type ActState = { status: 'running' | 'done' | 'error'; label?: string }
type Row =
  | { key: string; kind: 'item'; item: AiCommandItem }
  | { key: string; kind: 'ask' }
  | { key: string; kind: 'question'; q: string }
  | { key: string; kind: 'action'; action: AiCommandAction }

/** A command palette with an ask mode: find pages and actions, or press Tab to ask the assistant and run its suggested steps. */
export function AiCommand({
  items, onSelect, onAsk, onAction, onSourceSelect, suggestedQuestions = sampleQuestions, model = { name: 'Workspace assistant' }, defaultMode = 'search', defaultQuery, onModeChange, onClose,
  placeholder, thinkingLabel = 'Reading your workspace', autoPlay, hotkey = false, autoFocus = false, height = 320, elevated = false, failures = false, className, style, 'aria-label': ariaLabel = 'Command palette',
}: AiCommandProps) {
  const reduced = useReducedMotion()
  const isSample = !items && !onAsk
  const walk = (autoPlay ?? isSample) && !reduced
  const list = items ?? sampleItems
  const uid = useId()
  const [mode, setModeState] = useState<AiCommandMode>(defaultMode)
  const [query, setQuery] = useState(defaultQuery ?? (autoPlay ?? isSample ? SAMPLE_QUESTION : ''))
  const [active, setActive] = useState(0)
  const [ask, setAsk] = useState<AskState>(emptyAsk)
  const [acts, setActs] = useState<Record<string, ActState>>({})
  const [hoverSource, setHoverSource] = useState<string | null>(null)
  const [keyed, setKeyed] = useState(false)
  const [copied, setCopied] = useState(false)
  const [live, setLive] = useState('')
  const [playing, setPlaying] = useState(true)
  const [visible, setVisible] = useState(false)

  const rootRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const askCtl = useRef<AbortController | null>(null)
  const actCtl = useRef<AbortController | null>(null)
  const walkCtl = useRef<AbortController | null>(null)
  const cfg = useRef({ onAsk, onSelect, onAction, onModeChange, failures, isSample, onClose })
  useEffect(() => { cfg.current = { onAsk, onSelect, onAction, onModeChange, failures, isSample, onClose } })
  const stateRef = useRef({ ask, acts })
  useEffect(() => { stateRef.current = { ask, acts } })

  const say = useCallback((text: string) => setLive(cfg.current.isSample ? `${text}. Simulated, nothing was sent.` : text), [])
  const setMode = (m: AiCommandMode) => { setModeState(m); setActive(0); cfg.current.onModeChange?.(m) }

  /* Asking. */
  const startAsk = useCallback(async (question: string) => {
    const q = question.trim()
    if (!q) return
    askCtl.current?.abort()
    actCtl.current?.abort()
    const c = new AbortController()
    askCtl.current = c
    setModeState('ask'); setQuery(q); setActive(0); setActs({}); setCopied(false)
    setAsk({ ...emptyAsk, q, status: 'thinking' })
    cfg.current.onModeChange?.('ask')
    say(`Question sent: ${q}`)
    const tools: AiCommandTools = {
      signal: c.signal,
      append: (d) => setAsk((a) => ({ ...a, status: 'streaming', text: a.text + d })),
      setSources: (src) => setAsk((a) => ({ ...a, sources: src })),
    }
    try {
      const engine = cfg.current.onAsk
      let res: AiCommandAnswer | undefined
      if (engine) res = (await engine(q, tools)) as AiCommandAnswer | undefined
      else {
        await pause(800, c.signal)
        if (cfg.current.failures) throw new Error('The assistant did not reply.')
        tools.setSources(sampleSources)
        const text = q === SAMPLE_QUESTION ? sampleAnswer : `Two records in this sample workspace mention \u201c${q}\u201d [1]. The newest one has the detail [2].`
        for (const word of text.split(' ')) { tools.append(`${word} `); await pause(reduced ? 0 : 34, c.signal) }
        res = { actions: sampleActions(cfg.current.failures) }
      }
      if (c.signal.aborted) return
      setAsk((a) => ({ ...a, status: 'done', text: res?.text ?? a.text.trimEnd(), sources: res?.sources ?? a.sources, actions: res?.actions ?? a.actions }))
      say('Reply ready')
    } catch (err) {
      if (c.signal.aborted) return
      setAsk((a) => ({ ...a, status: 'error', error: err instanceof Error && err.message ? err.message : 'Something went wrong.' }))
      say('The reply failed. Press Enter to try again')
    }
  }, [reduced, say])

  const runAction = useCallback(async (a: AiCommandAction) => {
    if (stateRef.current.acts[a.id]?.status === 'running' || stateRef.current.acts[a.id]?.status === 'done') return
    actCtl.current ??= new AbortController()
    const signal = actCtl.current.signal
    setActs((m) => ({ ...m, [a.id]: { status: 'running' } }))
    say(a.runningLabel ?? `Running ${a.label}`)
    try {
      const res = a.run ? await a.run(signal) : await pause(600, signal)
      const label = typeof res === 'string' ? res : a.doneLabel ?? 'Done'
      if (signal.aborted) return
      setActs((m) => ({ ...m, [a.id]: { status: 'done', label } }))
      say(label)
      cfg.current.onAction?.(a, label)
    } catch {
      if (signal.aborted) return
      setActs((m) => ({ ...m, [a.id]: { status: 'error', label: a.errorLabel ?? 'Failed. Press Enter to try again' } }))
      say(a.errorLabel ?? 'The step failed')
    }
  }, [say])

  const backToSearch = () => {
    askCtl.current?.abort(); actCtl.current?.abort(); actCtl.current = null
    // A suggested question was never a search term, so the box starts empty again.
    if (suggestedQuestions.includes(ask.q)) setQuery('')
    setAsk(emptyAsk); setActs({})
    setMode('search')
  }

  /* Rows. */
  const q = query.trim().toLowerCase()
  const groups = useMemo(() => {
    const out: Array<{ label?: string; rows: Row[] }> = []
    if (mode === 'search') {
      let found = q ? list.filter((i) => `${i.label} ${i.keywords ?? ''} ${i.group ?? ''}`.toLowerCase().includes(q)) : list.filter((i) => i.suggested)
      if (!q && !found.length) found = list.slice(0, 6)
      const order: string[] = []
      const by = new Map<string, Row[]>()
      for (const item of found) {
        const g = item.group ?? (q ? 'Matches' : 'Suggested')
        if (!by.has(g)) { by.set(g, []); order.push(g) }
        by.get(g)?.push({ key: item.id, kind: 'item', item })
      }
      for (const g of order) out.push({ label: g, rows: by.get(g) ?? [] })
      if (q) out.push({ label: 'Ask AI', rows: [{ key: 'ask', kind: 'ask' }] })
    } else if (!ask.q) {
      out.push({ label: 'Questions to try', rows: suggestedQuestions.map((text) => ({ key: text, kind: 'question', q: text })) })
    } else if (ask.status === 'done' && ask.actions.length) {
      out.push({ label: 'Suggested actions', rows: ask.actions.map((action) => ({ key: action.id, kind: 'action', action })) })
    }
    return out
  }, [mode, q, list, ask, suggestedQuestions])
  const rows = useMemo(() => groups.flatMap((g) => g.rows), [groups])
  const index = Math.min(active, Math.max(rows.length - 1, 0))
  const optionId = (i: number) => `${uid}-opt-${i}`

  useEffect(() => { document.getElementById(`${uid}-opt-${index}`)?.scrollIntoView?.({ block: 'nearest' }) }, [uid, index, mode])

  const choose = (row: Row) => {
    if (row.kind === 'item') { cfg.current.onSelect?.(row.item); row.item.onSelect?.() }
    else if (row.kind === 'ask') void startAsk(query)
    else if (row.kind === 'question') void startAsk(row.q)
    else void runAction(row.action)
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    setKeyed(true)
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(Math.min(rows.length - 1, index + 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(Math.max(0, index - 1)) }
    else if (e.key === 'Tab' && !e.shiftKey) {
      e.preventDefault()
      if (mode === 'ask') backToSearch()
      else if (q) void startAsk(query)
      else setMode('ask')
    } else if (e.key === 'Enter') {
      e.preventDefault()
      if (mode === 'ask') {
        if (ask.status === 'error') void startAsk(ask.q)
        else if (query.trim() && query.trim() !== ask.q) void startAsk(query)
        else if (rows[index]) choose(rows[index])
      } else if (rows[index]) choose(rows[index])
    } else if (e.key === 'Escape') {
      if (mode === 'ask') { e.preventDefault(); e.stopPropagation(); backToSearch() }
      else if (query) { e.preventDefault(); e.stopPropagation(); setQuery('') }
      else cfg.current.onClose?.()
    }
  }

  /* Page hotkey. */
  useEffect(() => {
    if (!hotkey) return
    const key = (e: globalThis.KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); inputRef.current?.focus() } }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [hotkey])
  useEffect(() => { if (autoFocus) inputRef.current?.focus() }, [autoFocus])
  useEffect(() => () => { askCtl.current?.abort(); actCtl.current?.abort(); walkCtl.current?.abort() }, [])

  /* Walkthrough: types the question, presses Tab, reads the reply, runs a follow-up step, then loops. */
  useEffect(() => {
    const node = rootRef.current
    if (!node || typeof IntersectionObserver === 'undefined') { setVisible(true); return }
    const io = new IntersectionObserver(([en]) => setVisible(en.isIntersecting))
    io.observe(node)
    return () => io.disconnect()
  }, [])
  useEffect(() => {
    if (!walk || !playing || !visible) return
    const ctl = new AbortController()
    walkCtl.current = ctl
    const sig = ctl.signal
    const until = async (test: () => boolean, max: number) => { for (let t = 0; t < max && !test(); t += 100) await pause(100, sig) }
    void (async () => {
      try {
        let first = true
        for (;;) {
          if (!first) {
            askCtl.current?.abort(); actCtl.current?.abort(); actCtl.current = null
            setAsk(emptyAsk); setActs({}); setModeState('search'); setActive(0); setQuery('')
            await pause(900, sig)
            for (let i = 1; i <= SAMPLE_QUESTION.length; i += 1) { setQuery(SAMPLE_QUESTION.slice(0, i)); await pause(34, sig) }
          }
          first = false
          await pause(1600, sig)
          void startAsk(SAMPLE_QUESTION)
          await until(() => stateRef.current.ask.status === 'done' || stateRef.current.ask.status === 'error', 15000)
          await pause(1400, sig)
          const next = stateRef.current.ask.actions[0]
          if (next) { setActive(0); await pause(500, sig); void runAction(next) }
          await pause(3600, sig)
        }
      } catch { /* the walkthrough stopped */ }
    })()
    return () => ctl.abort()
  }, [walk, playing, visible, startAsk, runAction])
  const stopWalk = () => { if (playing) { setPlaying(false); walkCtl.current?.abort() } }

  const place = placeholder?.[mode] ?? (mode === 'ask' ? 'Ask about your workspace' : 'Search pages and actions')
  const dur = reduced ? 0 : duration.standard
  const answerParts = ask.text.split(/(\[\d+\])/g)
  const pickSource = (src: AiCommandSource) => { onSourceSelect?.(src); if (src.href) window.open(src.href, '_blank', 'noopener') }
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(ask.text.replace(/\s*\[\d+\]/g, ''))
      setCopied(true)
      say('Answer copied')
    } catch {
      say('Copying is not available here')
    }
  }
  const footnote = (n: number, src: AiCommandSource) => `Footnote ${n}: ${src.title}${src.description ? `. ${src.description}` : ''}`

  const renderRow = (row: Row, i: number) => {
    const act = row.kind === 'action' ? acts[row.action.id] : undefined
    const enter = i === index && <span className={s.enter} aria-hidden="true"><CornerDownLeft size={iconSize.sm} /></span>
    return (
      // Results change on every keystroke, so rows do not travel: a sliding row would cross headings that have already moved. Returning rows fade in.
      <motion.div key={row.key} id={optionId(i)} role="option" aria-selected={i === index} className={s.row} data-active={i === index} data-status={act?.status} onMouseMove={() => { if (i !== index) setActive(i) }} onMouseDown={(e) => e.preventDefault()} onClick={() => choose(row)}
        initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={transitions.instant}>
        {row.kind === 'item' && (
          <>
            <span className={s.rowIcon}>{row.item.icon}</span>
            <span className={s.rowLabel}>{row.item.label}</span>
            {row.item.meta && <span className={s.rowMeta}>{row.item.meta}</span>}
            {row.item.shortcut ? <span className={s.keys}>{row.item.shortcut.split(' ').map((k, n) => <kbd key={n} className={s.kbd}>{k}</kbd>)}</span> : enter}
          </>
        )}
        {row.kind === 'ask' && <><span className={s.rowIcon} data-mark="true"><AssistantMark /></span><span className={s.rowLabel}>Ask <em>{`\u201c${query.trim()}\u201d`}</em></span><kbd className={s.kbd}>Tab</kbd></>}
        {row.kind === 'question' && <><span className={s.rowIcon} data-mark="true"><AssistantMark /></span><span className={s.rowLabel} data-wrap="true">{row.q}</span>{enter}</>}
        {row.kind === 'action' && (
          <>
            <span className={s.rowIcon} data-state={act?.status}>
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span key={act?.status ?? 'idle'} className={s.glyph} initial={{ opacity: 0, scale: reduced ? 1 : 0.7 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={reduced ? { duration: 0 } : transitions.press}>
                  {act?.status === 'running' ? <LoaderCircle className={s.spin} size={iconSize.md} aria-hidden="true" />
                    : act?.status === 'done' ? <Check size={iconSize.md} aria-hidden="true" />
                      : act?.status === 'error' ? <CircleAlert size={iconSize.md} aria-hidden="true" />
                        : row.action.mark ?? <FileText size={iconSize.md} aria-hidden="true" />}
                </motion.span>
              </AnimatePresence>
            </span>
            <span className={s.rowLabel} data-wrap="true">{act?.status === 'running' ? `${row.action.runningLabel ?? row.action.label}\u2026` : act?.label ?? row.action.label}</span>
            {act?.status === 'done' && <span className={s.rowMeta}>{row.action.doneMeta ?? 'Done'}</span>}
            {!act && row.action.meta && <span className={s.rowMeta}>{row.action.meta}</span>}
            {!act && enter}
          </>
        )}
      </motion.div>
    )
  }

  const waiting = ask.status === 'thinking' || (ask.status === 'streaming' && !ask.text)
  let counter = 0
  return (
    <div ref={rootRef} data-house="" className={cx(s.root, className)} style={{ ...style, '--ac-height': `${height}px` } as CSSProperties} onPointerDownCapture={(e) => { stopWalk(); if (e.isTrusted) setKeyed(false) }} onKeyDownCapture={stopWalk}>
      <div className={s.card} role="search" aria-label={ariaLabel} data-elevated={elevated}>
        <div className={s.top}>
          <span className={s.lead} data-ask={mode === 'ask'}>{mode === 'ask' ? <AssistantMark size={iconSize.lg} /> : <Search size={iconSize.lg} aria-hidden="true" />}</span>
          <input
            ref={inputRef}
            className={s.input}
            role="combobox"
            aria-expanded="true"
            aria-controls={`${uid}-list`}
            aria-activedescendant={rows.length ? optionId(index) : undefined}
            aria-autocomplete="list"
            aria-label={mode === 'ask' ? 'Ask the assistant' : 'Find a command'}
            placeholder={place}
            value={query}
            onChange={(e) => { setQuery(e.target.value); setActive(0) }}
            onKeyDown={onKeyDown}
            autoComplete="off"
            spellCheck={false}
          />
          <div className={s.modes} role="group" aria-label="Palette mode">
            <ElasticIndicator selector='[aria-pressed="true"]' instant={keyed} className={s.modePill} />
            <button type="button" className={s.mode} aria-pressed={mode === 'search'} onClick={() => { if (mode !== 'search') backToSearch(); inputRef.current?.focus() }}>Search</button>
            <button type="button" className={s.mode} aria-pressed={mode === 'ask'} onClick={() => { if (mode !== 'ask') { if (q) void startAsk(query); else setMode('ask') } inputRef.current?.focus() }}>Ask AI</button>
          </div>
        </div>

        <div className={s.results}>
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.div key={`${mode}-${ask.q ? 'a' : 'q'}`} className={s.pane} initial={{ opacity: 0, x: reduced ? 0 : mode === 'ask' ? 12 : -12 }} animate={{ opacity: 1, x: 0, transition: { duration: dur, delay: reduced ? 0 : duration.instant, ease: [...easing.enter] } }} exit={{ opacity: 0, transition: { duration: reduced ? 0 : duration.instant } }}>
              <GlideHighlight selector='[role="option"][data-active="true"]' className={s.glide} />
              {mode === 'ask' && ask.q && (
                <div className={s.answer}>
                  <div className={s.answerHead}>
                    <span className={s.answerState}><span className={s.modelMark}><AssistantMark size={14} /></span>{ask.status === 'done' ? 'Answered' : ask.status === 'error' ? 'No answer' : 'Answering'}</span>
                    {ask.status === 'done' && (
                      <Button type="button" variant="ghost" size="sm" iconOnly aria-label={copied ? 'Answer copied' : 'Copy answer'} onMouseDown={(e) => e.preventDefault()} onClick={copy}>
                        {copied ? <Check size={iconSize.sm} aria-hidden="true" /> : <Copy size={iconSize.sm} aria-hidden="true" />}
                      </Button>
                    )}
                  </div>
                  {waiting && (
                    <div className={s.think}>
                      <span className={s.thinkLabel}><LoaderCircle className={s.spin} size={iconSize.sm} aria-hidden="true" />{thinkingLabel}</span>
                      <span className={s.bone} /><span className={s.bone} /><span className={s.bone} />
                    </div>
                  )}
                  {ask.status === 'error' && (
                    <div className={s.error}>
                      <CircleAlert size={iconSize.md} aria-hidden="true" />
                      <span>{ask.error}</span>
                      <Button type="button" variant="secondary" size="sm" onMouseDown={(e) => e.preventDefault()} onClick={() => void startAsk(ask.q)}>Try again</Button>
                    </div>
                  )}
                  {ask.text && (
                    <p className={s.text} aria-busy={ask.status === 'streaming'}>
                      {answerParts.map((piece, n) => {
                        const m = /^\[(\d+)\]$/.exec(piece)
                        const src = m ? ask.sources[Number(m[1]) - 1] : undefined
                        if (!m || !src) return <span key={n}>{piece}</span>
                        return <button key={n} type="button" className={s.cite} data-on={hoverSource === src.id} aria-label={footnote(Number(m[1]), src)} onMouseDown={(e) => e.preventDefault()} onMouseEnter={() => setHoverSource(src.id)} onMouseLeave={() => setHoverSource(null)} onClick={() => pickSource(src)}>{m[1]}</button>
                      })}
                    </p>
                  )}
                  {ask.sources.length > 0 && (
                    <ol className={s.notes} aria-label="Footnotes">
                      {ask.sources.map((src, n) => (
                        <li key={src.id}>
                          <button type="button" className={s.note} data-on={hoverSource === src.id} title={src.description} aria-label={footnote(n + 1, src)} onMouseDown={(e) => e.preventDefault()} onMouseEnter={() => setHoverSource(src.id)} onMouseLeave={() => setHoverSource(null)} onClick={() => pickSource(src)}>
                            <span className={s.noteNum}>{n + 1}</span>
                            <span className={s.noteMark}>{src.mark}</span>
                            <span className={s.noteTitle}>{src.title}</span>
                          </button>
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
              )}
              {!groups.length && mode === 'search' && <div className={s.empty}>No pages or actions match.</div>}
              {mode === 'search' && q && groups.length === 1 && <div className={s.empty}>{`No pages or actions match \u201c${query.trim()}\u201d.`}</div>}
              {groups.length > 0 && (
                <div id={`${uid}-list`} role="listbox" aria-label={mode === 'ask' ? 'Suggestions' : 'Matches'}>
                  {groups.map((g) => (
                    <div key={g.label} role="group" aria-label={g.label}>
                      {g.label && <div className={s.group} aria-hidden="true">{g.label}</div>}
                      {g.rows.map((row) => renderRow(row, counter++))}
                    </div>
                  ))}
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </div>

        <div className={s.foot}>
          <span className={s.model}><span className={s.modelMark}>{model.mark ?? <AssistantMark size={14} />}</span><span>{model.name}</span></span>
          <span className={s.hints} aria-hidden="true">
            <span className={s.hint}><kbd className={s.kbd}>Enter</kbd>{mode === 'ask' ? 'Run' : 'Open'}</span>
            <span className={s.hint}><kbd className={s.kbd}>{mode === 'ask' ? 'Esc' : 'Tab'}</kbd>{mode === 'ask' ? 'Back' : 'Ask AI'}</span>
          </span>
        </div>
      </div>
      <div className={s.sr} role="status" aria-live="polite">{live}</div>
    </div>
  )
}

/** The preview: the palette with sample workspace data and a switch that makes the simulated reply and steps fail. */
export function AskPaletteDemo(props: AiCommandProps) {
  const [fail, setFail] = useState(false)
  // Choosing a page or action has to show something: the sample says what was chosen.
  const [chosen, setChosen] = useState('')
  return (
    <div className={s.demo} data-house="">
      <AiCommand elevated autoPlay={false} {...props} failures={fail} onSelect={(item) => { setChosen(item.label); props.onSelect?.(item) }} />
      <div className={s.demoFoot}>
        <p className={s.demoNote} role="status">{chosen ? `Chose ${chosen}. Simulated, nothing changed.` : 'Sample data. Answers and actions are simulated.'}</p>
        <label className={s.appSwitch}><Switch checked={fail} onCheckedChange={setFail} aria-label="Simulate failure" />Simulate failure</label>
      </div>
    </div>
  )
}

const sample = ['Open deploys', 'Invite teammate', 'Create invoice', 'Switch theme', 'View billing']

/** A dialog trigger around the palette: Cmd or Ctrl+K opens it, Tab asks, and the chosen command is reported. */
export function AskPalette({ commands = sample, answer = (q: string) => `Sample reply for \u201c${q}\u201d: two records match. Check the latest deploy first, then the open invoices.`, onRun }: { /** Command names to find. */ commands?: string[]; /** Builds the simulated reply for a question. */ answer?: (question: string) => string; /** Called with the chosen command. */ onRun?: (command: string) => void }) {
  const [open, setOpen] = useState(false)
  const [ran, setRan] = useState('')
  // A shortcut opens the palette at once. A click lets it rise into place.
  const [byKey, setByKey] = useState(false)
  const items = useMemo<AiCommandItem[]>(() => commands.map((c) => ({ id: c, label: c, group: 'Commands', suggested: true })), [commands])
  const ask = useCallback(async (question: string, tools: AiCommandTools) => {
    const text = answer(question)
    for (const word of text.split(' ')) { tools.append(`${word} `); await pause(30, tools.signal) }
  }, [answer])
  useEffect(() => {
    const key = (e: globalThis.KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setByKey(true); setOpen((o) => !o) } }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])
  const run = (item: AiCommandItem) => { setRan(item.label); setOpen(false); onRun?.(item.label) }
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <div className={s.trigger} data-house="">
        <Dialog.Trigger asChild><Button variant="secondary" shortcut="Ctrl K" onClick={() => setByKey(false)}><Search size={iconSize.sm} aria-hidden="true" />Find or ask</Button></Dialog.Trigger>
        <span role="status" className={s.status}>{ran && `Ran: ${ran}`}</span>
      </div>
      <Dialog.Portal>
        <Dialog.Overlay asChild><motion.div data-house="" className={s.overlay} {...(byKey ? {} : scrim)} /></Dialog.Overlay>
        <Dialog.Content data-house="" aria-describedby={undefined} className={s.dialog}>
          <motion.div {...(byKey ? {} : { ...pop, transition: transitions.press })}>
            <Dialog.Title className={s.sr}>Command palette</Dialog.Title>
            <AiCommand items={items} onSelect={run} onAsk={ask} autoFocus elevated autoPlay={false} onClose={() => setOpen(false)} suggestedQuestions={['Which command should I use first?']} />
          </motion.div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
