'use client'
import { AnimatePresence, motion } from 'motion/react'
import * as Dialog from '@radix-ui/react-dialog'
import { useCallback, useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, Check, CircleAlert, CircleDashed, FileText, FilePlus2, KeyRound, LayoutDashboard, Moon, Receipt, Search, UserPlus, Users } from 'lucide-react'
import { pop, scrim, transitions } from '../../../design-system/motion/presets'
import { duration, easing } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { cx } from '../../../utilities/cx'
import { Button } from '../../actions/button/button'
import { Switch } from '../../inputs/switch/switch'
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
  /** Pages and actions to search. Rows marked suggested show while the query is empty. */
  items?: AiCommandItem[]
  /** Runs when a page or action is chosen with Enter or a click. */
  onSelect?: (item: AiCommandItem) => void
  /** Answers a question. Stream text with append, show sources early with setSources, and resolve with sources and actions. Throw to show the error state. */
  onAsk?: (question: string, tools: AiCommandTools) => Promise<AiCommandAnswer | void>
  /** Runs after a suggested action finishes, with the label it ended on. */
  onAction?: (action: AiCommandAction, result: string) => void
  /** Runs when a source chip or citation is chosen. */
  onSourceSelect?: (source: AiCommandSource) => void
  /** Questions offered while Ask AI is open and empty. */
  suggestedQuestions?: string[]
  /** The model that answers. */
  model?: { name: string; mark?: ReactNode }
  /** Mode on first render. */
  defaultMode?: AiCommandMode
  /** Query on first render. */
  defaultQuery?: string
  /** Runs when the palette switches between Search and Ask AI. */
  onModeChange?: (mode: AiCommandMode) => void
  /** Escape on an empty search. */
  onClose?: () => void
  /** Input placeholders per mode. */
  placeholder?: { search?: string; ask?: string }
  /** Status while the model works, before any text arrives. */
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
  /** Accessible name of the palette. */
  'aria-label'?: string
}

/** The model mark: eight round-capped rays. */
function Rays({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
      {Array.from({ length: 8 }, (_, i) => <line key={i} x1="12" y1="3" x2="12" y2="8.6" transform={`rotate(${i * 45} 12 12)`} />)}
    </svg>
  )
}

const sampleItems: AiCommandItem[] = [
  { id: 'dashboard', label: 'Dashboard', group: 'Pages', icon: <LayoutDashboard size={16} aria-hidden="true" />, suggested: true },
  { id: 'invoices', label: 'Invoices', group: 'Pages', icon: <Receipt size={16} aria-hidden="true" />, suggested: true, meta: 'Billing' },
  { id: 'customers', label: 'Customers', group: 'Pages', icon: <Users size={16} aria-hidden="true" /> },
  { id: 'keys', label: 'API keys', group: 'Pages', icon: <KeyRound size={16} aria-hidden="true" />, keywords: 'tokens secrets' },
  { id: 'new-invoice', label: 'Create invoice', group: 'Actions', icon: <FilePlus2 size={16} aria-hidden="true" />, suggested: true, shortcut: 'C' },
  { id: 'invite', label: 'Invite a teammate', group: 'Actions', icon: <UserPlus size={16} aria-hidden="true" />, keywords: 'member people' },
  { id: 'dark', label: 'Toggle dark mode', group: 'Actions', icon: <Moon size={16} aria-hidden="true" />, keywords: 'theme appearance' },
]
const sampleQuestions = ['Why did EU invoices fail last night?', 'Which customers upgraded this week?', 'What changed in the billing API?']
const SAMPLE_QUESTION = sampleQuestions[0]
const sampleSources: AiCommandSource[] = [
  { id: 's1', title: 'billing-api #1893', description: 'The tax service rejects v2 invoice payloads.', mark: <CircleDashed size={14} aria-hidden="true" /> },
  { id: 's2', title: 'Incident review, Nov 9', description: 'Timeline and customer impact of the EU invoice failures.', mark: <FileText size={14} aria-hidden="true" /> },
]
const sampleAnswer = 'EU invoices failed because the tax service rejected requests after its 02:10 UTC schema change [1]. 41 invoices were affected and none were charged twice [2]. Retrying after the fix at 03:25 UTC cleared the queue [1].'

const pause = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    if (signal.aborted) return reject(new DOMException('Aborted', 'AbortError'))
    const onAbort = () => { window.clearTimeout(id); reject(new DOMException('Aborted', 'AbortError')) }
    const id = window.setTimeout(() => { signal.removeEventListener('abort', onAbort); resolve() }, ms)
    signal.addEventListener('abort', onAbort, { once: true })
  })

const sampleActions = (fail: boolean): AiCommandAction[] => [
  {
    id: 'linear', label: 'Create issue in Linear', meta: 'Billing', mark: <CircleDashed size={16} aria-hidden="true" />,
    runningLabel: 'Creating issue', errorLabel: 'Couldn\u2019t create the issue. Press Enter to retry', doneMeta: 'Simulated, nothing was sent',
    run: async (signal) => { await pause(900, signal); if (fail) throw new Error('failed'); return 'Created ENG-2481' },
  },
  {
    id: 'notion', label: 'Open incident review in Notion', meta: 'Docs', mark: <FileText size={16} aria-hidden="true" />,
    runningLabel: 'Opening doc', errorLabel: 'Couldn\u2019t open the doc. Press Enter to retry', doneMeta: 'Simulated, nothing was sent',
    run: async (signal) => { await pause(700, signal); if (fail) throw new Error('failed'); return 'Opened in Notion' },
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

/** A fixed-size command palette with an AI mode: search pages and actions, or press Tab to ask and run the suggested next steps. */
export function AiCommand({
  items, onSelect, onAsk, onAction, onSourceSelect, suggestedQuestions = sampleQuestions, model = { name: 'Claude Sonnet 5.5' }, defaultMode = 'search', defaultQuery, onModeChange, onClose,
  placeholder, thinkingLabel = 'Searching your workspace', autoPlay, hotkey = false, autoFocus = false, height = 300, elevated = false, failures = false, className, style, 'aria-label': ariaLabel = 'Command palette',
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
    setModeState('ask'); setQuery(q); setActive(0); setActs({})
    setAsk({ ...emptyAsk, q, status: 'thinking' })
    cfg.current.onModeChange?.('ask')
    say(`Asking: ${q}`)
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
        if (cfg.current.failures) throw new Error('The model did not respond.')
        tools.setSources(sampleSources)
        const text = /EU invoices/i.test(q) ? sampleAnswer : `Here is what I found for \u201c${q}\u201d. Two workspace items match [1] and the most recent one has the details [2].`
        for (const word of text.split(' ')) { tools.append(`${word} `); await pause(reduced ? 0 : 34, c.signal) }
        res = { actions: sampleActions(cfg.current.failures) }
      }
      if (c.signal.aborted) return
      setAsk((a) => ({ ...a, status: 'done', text: res?.text ?? a.text.trimEnd(), sources: res?.sources ?? a.sources, actions: res?.actions ?? a.actions }))
      say('Answer ready')
    } catch (err) {
      if (c.signal.aborted) return
      setAsk((a) => ({ ...a, status: 'error', error: err instanceof Error && err.message ? err.message : 'Something went wrong.' }))
      say('The answer failed. Press Enter to retry')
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
      setActs((m) => ({ ...m, [a.id]: { status: 'error', label: a.errorLabel ?? 'Failed. Press Enter to retry' } }))
      say(a.errorLabel ?? 'The action failed')
    }
  }, [say])

  const backToSearch = () => {
    askCtl.current?.abort(); actCtl.current?.abort(); actCtl.current = null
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
        const g = item.group ?? (q ? 'Results' : 'Suggested')
        if (!by.has(g)) { by.set(g, []); order.push(g) }
        by.get(g)?.push({ key: item.id, kind: 'item', item })
      }
      for (const g of order) out.push({ label: g, rows: by.get(g) ?? [] })
      if (q) out.push({ label: 'Ask AI', rows: [{ key: 'ask', kind: 'ask' }] })
    } else if (!ask.q) {
      out.push({ label: 'Suggested questions', rows: suggestedQuestions.map((text) => ({ key: text, kind: 'question', q: text })) })
    } else if (ask.status === 'done' && ask.actions.length) {
      out.push({ label: 'Next steps', rows: ask.actions.map((action) => ({ key: action.id, kind: 'action', action })) })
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

  /* Walkthrough: types the question, presses Tab, reads the answer, runs a next step, then loops. */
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

  const place = placeholder?.[mode] ?? (mode === 'ask' ? 'Ask anything about your workspace' : 'Search pages and actions')
  const dur = reduced ? 0 : duration.standard
  const answerParts = ask.text.split(/(\[\d+\])/g)

  const renderRow = (row: Row, i: number) => {
    const act = row.kind === 'action' ? acts[row.action.id] : undefined
    return (
      <div key={row.key} id={optionId(i)} role="option" aria-selected={i === index} className={s.row} data-active={i === index} onMouseMove={() => { if (i !== index) setActive(i) }} onMouseDown={(e) => e.preventDefault()} onClick={() => choose(row)}>
        {row.kind === 'item' && <><span className={s.rowIcon}>{row.item.icon}</span><span className={s.rowLabel}>{row.item.label}</span>{row.item.meta && <span className={s.rowMeta}>{row.item.meta}</span>}{row.item.shortcut && <span className={s.kbd}>{row.item.shortcut}</span>}</>}
        {row.kind === 'ask' && <><span className={s.rowIcon} data-claude="true"><Rays /></span><span className={s.rowLabel}>Ask <em>{`\u201c${query.trim()}\u201d`}</em></span><span className={s.kbd}>Tab</span></>}
        {row.kind === 'question' && <><span className={s.rowIcon} data-claude="true"><Rays /></span><span className={s.rowLabel}>{row.q}</span><span className={s.kbd}>Enter</span></>}
        {row.kind === 'action' && (
          <>
            <span className={s.rowIcon}>{row.action.mark}</span>
            <span className={s.rowLabel}>{act?.status === 'running' ? `${row.action.runningLabel ?? row.action.label}\u2026` : act?.status === 'done' ? act.label : row.action.label}</span>
            <span className={s.rowState} data-s={act?.status}>
              {act?.status === 'running' && <span className={s.pulse}>Working</span>}
              {act?.status === 'done' && <><Check size={14} aria-hidden="true" />{row.action.doneMeta ?? 'Done'}</>}
              {act?.status === 'error' && <><CircleAlert size={14} aria-hidden="true" />{act.label}</>}
              {!act && row.action.meta && <span className={s.rowMeta}>{row.action.meta}</span>}
            </span>
          </>
        )}
      </div>
    )
  }

  let counter = 0
  return (
    <div ref={rootRef} className={cx(s.root, className)} style={{ ...style, '--ac-height': `${height}px` } as CSSProperties} onPointerDownCapture={stopWalk} onKeyDownCapture={stopWalk}>
      <div className={s.card} role="search" aria-label={ariaLabel} data-elevated={elevated}>
        <div className={s.top}>
          <span className={s.lead} data-ask={mode === 'ask'}>{mode === 'ask' ? <Rays /> : <Search size={16} aria-hidden="true" />}</span>
          <input
            ref={inputRef}
            className={s.input}
            role="combobox"
            aria-expanded="true"
            aria-controls={`${uid}-list`}
            aria-activedescendant={rows.length ? optionId(index) : undefined}
            aria-autocomplete="list"
            aria-label={mode === 'ask' ? 'Ask AI' : 'Search commands'}
            placeholder={place}
            value={query}
            onChange={(e) => { setQuery(e.target.value); setActive(0) }}
            onKeyDown={onKeyDown}
            autoComplete="off"
            spellCheck={false}
          />
          <div className={s.tabs} role="group" aria-label="Mode">
            <button type="button" className={s.tab} aria-pressed={mode === 'search'} onClick={() => { if (mode !== 'search') backToSearch(); inputRef.current?.focus() }}>Search</button>
            <button type="button" className={s.tab} aria-pressed={mode === 'ask'} onClick={() => { if (mode !== 'ask') { if (q) void startAsk(query); else setMode('ask') } inputRef.current?.focus() }}>Ask AI</button>
          </div>
        </div>

        <div className={s.results}>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={`${mode}-${ask.q ? 'a' : 'q'}`} className={s.pane} initial={{ opacity: 0, y: reduced ? 0 : 2 }} animate={{ opacity: 1, y: 0, transition: { duration: dur, ease: [...easing.enter] } }} exit={{ opacity: 0, transition: { duration: reduced ? 0 : duration.exit } }}>
              {mode === 'ask' && ask.q && (
                <div className={s.answer}>
                  <div className={s.who}><span className={s.modelMark} style={{ color: 'var(--claude)' }}><Rays size={14} /></span>{model.name}</div>
                  <p className={s.question}>{ask.q}</p>
                  {(ask.status === 'thinking' || (ask.status === 'streaming' && !ask.text)) && <span className={s.think}><span className={s.shimmer}>{thinkingLabel}</span></span>}
                  {ask.status === 'error' && <div className={s.error}><CircleAlert size={14} aria-hidden="true" />{ask.error} Press Enter to retry.</div>}
                  {ask.text && (
                    <p className={s.text} aria-busy={ask.status === 'streaming'}>
                      {answerParts.map((part, n) => {
                        const m = /^\[(\d+)\]$/.exec(part)
                        if (!m) return <span key={n}>{part}</span>
                        const src = ask.sources[Number(m[1]) - 1]
                        if (!src) return <span key={n}>{part}</span>
                        return <button key={n} type="button" className={s.cite} data-on={hoverSource === src.id} aria-label={`Source ${m[1]}: ${src.title}${src.description ? `. ${src.description}` : ''}`} onMouseDown={(e) => e.preventDefault()} onMouseEnter={() => setHoverSource(src.id)} onMouseLeave={() => setHoverSource(null)} onClick={() => { onSourceSelect?.(src); if (src.href) window.open(src.href, '_blank', 'noopener') }}>{m[1]}</button>
                      })}
                    </p>
                  )}
                  {ask.sources.length > 0 && (
                    <div className={s.chips}>
                      {ask.sources.map((src, n) => (
                        <button key={src.id} type="button" className={s.chip} data-on={hoverSource === src.id} aria-label={`Source ${n + 1}: ${src.title}${src.description ? `. ${src.description}` : ''}`} title={src.description} onMouseDown={(e) => e.preventDefault()} onMouseEnter={() => setHoverSource(src.id)} onMouseLeave={() => setHoverSource(null)} onClick={() => { onSourceSelect?.(src); if (src.href) window.open(src.href, '_blank', 'noopener') }}>
                          <span className={s.chipNum}>{n + 1}</span>{src.mark}<span>{src.title}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
              {groups.length > 0 && (
                <div id={`${uid}-list`} role="listbox" aria-label={mode === 'ask' ? 'Suggestions' : 'Results'}>
                  {groups.map((g) => (
                    <div key={g.label} role="group" aria-label={g.label}>
                      {g.label && <div className={s.group} aria-hidden="true">{g.label}</div>}
                      {g.rows.map((row) => renderRow(row, counter++))}
                    </div>
                  ))}
                </div>
              )}
              {!groups.length && mode === 'search' && <div className={s.empty}>No matches.</div>}
            </motion.div>
          </AnimatePresence>
        </div>

        <div className={s.foot}>
          <span className={s.model}><span className={s.modelMark}>{model.mark ?? <Rays size={14} />}</span><span>{model.name}</span></span>
          <span className={s.hints} aria-hidden="true">
            <span className={cx(s.hint, s.hide)}><span className={s.kbd} data-round="true"><ArrowUp size={10} /></span><span className={s.kbd} data-round="true"><ArrowDown size={10} /></span>Navigate</span>
            <span className={cx(s.hint, s.hide)}><span className={s.kbd}>Enter</span>Open</span>
            <span className={s.hint}><span className={s.kbd}>Tab</span>{mode === 'ask' ? 'Search' : 'Ask AI'}</span>
          </span>
        </div>
      </div>
      <div className={s.sr} role="status" aria-live="polite">{live}</div>
    </div>
  )
}

/** The preview: the walkthrough card with a switch that makes the simulated answer and actions fail. */
export function AskPaletteDemo(props: AiCommandProps) {
  const [fail, setFail] = useState(false)
  return (
    <div className={s.demo}>
      <div className={s.grow}><AiCommand {...props} failures={fail} /></div>
      <label className={s.switchRow}><Switch checked={fail} onCheckedChange={setFail} aria-label="Simulate failures" />Simulate failures</label>
    </div>
  )
}

const sample = ['Open dashboard', 'Invite a teammate', 'Create an issue', 'Toggle dark mode', 'View billing']

/** A dialog trigger around the palette: Cmd or Ctrl+K opens it, Tab asks, and the chosen command is reported. */
export function AskPalette({ commands = sample, answer = (q: string) => `Sample answer for \u201c${q}\u201d: two items match. Start with the dashboard, then review billing.`, onRun }: { /** Command names to search. */ commands?: string[]; /** Builds the simulated answer for a question. */ answer?: (question: string) => string; /** Called with the chosen command. */ onRun?: (command: string) => void }) {
  const [open, setOpen] = useState(false)
  const [ran, setRan] = useState('')
  const items = useMemo<AiCommandItem[]>(() => commands.map((c) => ({ id: c, label: c, group: 'Commands' })), [commands])
  const ask = useCallback(async (question: string, tools: AiCommandTools) => {
    const text = answer(question)
    for (const word of text.split(' ')) { tools.append(`${word} `); await pause(30, tools.signal) }
  }, [answer])
  useEffect(() => {
    const key = (e: globalThis.KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setOpen((o) => !o) } }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])
  const run = (item: AiCommandItem) => { setRan(item.label); setOpen(false); onRun?.(item.label) }
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <div className={s.trigger}><Dialog.Trigger asChild><Button variant="secondary">Search or ask</Button></Dialog.Trigger><span role="status" className={s.status}>{ran && `Ran: ${ran}`}</span></div>
      <Dialog.Portal>
        <Dialog.Overlay asChild><motion.div {...scrim} style={{ position: 'fixed', inset: 0, background: 'var(--scrim)', zIndex: 'var(--z-overlay)' }} /></Dialog.Overlay>
        <Dialog.Content aria-describedby={undefined} style={{ position: 'fixed', top: '15%', left: 0, right: 0, marginInline: 'auto', width: 'min(100% - var(--space-8), var(--width-dialog))', zIndex: 'var(--z-modal)' }}>
          <motion.div {...pop} transition={transitions.press}>
            <Dialog.Title className={s.sr}>Command palette</Dialog.Title>
            <AiCommand items={items} onSelect={run} onAsk={ask} autoFocus elevated autoPlay={false} onClose={() => setOpen(false)} suggestedQuestions={['Which command should I use first?']} />
          </motion.div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
