'use client'
import { AnimatePresence, motion } from 'motion/react'
import * as Dialog from '@radix-ui/react-dialog'
import { useCallback, useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, CalendarDays, Check, CircleAlert, Droplet, FilePlus2, Layers, Moon, Search, Type, UserPlus } from 'lucide-react'
import { pop, scrim, transitions } from '../../../design-system/motion/presets'
import { iconSize, duration, easing } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { cx } from '../../../utilities/cx'
import { Button } from '../../actions/button/button'
import { Switch } from '../../inputs/switch/switch'
import { FoldedSheet, PaperRoll, TypeSlug } from './ask-palette-art'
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

const sampleItems: AiCommandItem[] = [
  { id: 'schedule', label: 'Press schedule', group: 'Pages', icon: <CalendarDays size={iconSize.md} aria-hidden="true" />, suggested: true },
  { id: 'stock', label: 'Paper stock', group: 'Pages', icon: <Layers size={iconSize.md} aria-hidden="true" />, suggested: true, meta: 'Warehouse' },
  { id: 'cases', label: 'Type cases', group: 'Pages', icon: <Type size={iconSize.md} aria-hidden="true" /> },
  { id: 'inks', label: 'Ink recipes', group: 'Pages', icon: <Droplet size={iconSize.md} aria-hidden="true" />, keywords: 'pigment varnish mixing' },
  { id: 'jam', label: 'Log a paper jam', group: 'Actions', icon: <FilePlus2 size={iconSize.md} aria-hidden="true" />, suggested: true, shortcut: 'J' },
  { id: 'invite', label: 'Invite a compositor', group: 'Actions', icon: <UserPlus size={iconSize.md} aria-hidden="true" />, keywords: 'crew hand people' },
  { id: 'dark', label: 'Toggle dark mode', group: 'Actions', icon: <Moon size={iconSize.md} aria-hidden="true" />, keywords: 'theme appearance' },
]
const sampleQuestions = ['Why did Tuesday\u2019s reel run short?', 'Which presses ran past their ink budget?', 'What changed in the felt supply?']
const SAMPLE_QUESTION = sampleQuestions[0]
const sampleSources: AiCommandSource[] = [
  { id: 's1', title: 'Reel log 4417', description: 'The wet press cut the reel after a felt tear.', mark: <PaperRoll /> },
  { id: 's2', title: 'Shift review, Nov 9', description: 'Timeline of the stoppage and the sheets lost.', mark: <FoldedSheet /> },
]
const sampleAnswer = 'Tuesday\u2019s reel ran short because the wet press tore a felt at 02:10 and the line stopped [1]. 38 sheets were spoiled and none reached a customer [2]. Restarting after the new felt went on at 03:25 cleared the backlog [1].'

const pause = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    if (signal.aborted) return reject(new DOMException('Aborted', 'AbortError'))
    const onAbort = () => { window.clearTimeout(id); reject(new DOMException('Aborted', 'AbortError')) }
    const id = window.setTimeout(() => { signal.removeEventListener('abort', onAbort); resolve() }, ms)
    signal.addEventListener('abort', onAbort, { once: true })
  })

const sampleActions = (fail: boolean): AiCommandAction[] => [
  {
    id: 'foreman', label: 'Add a note to the foreman\u2019s book', meta: 'Floor', mark: <FoldedSheet size={16} />,
    runningLabel: 'Writing the note', errorLabel: 'The note was not saved. Press Enter to try again', doneMeta: 'Simulated, nothing was sent',
    run: async (signal) => { await pause(900, signal); if (fail) throw new Error('failed'); return 'Note 2481 added' },
  },
  {
    id: 'review', label: 'Open the shift review in Reelnote', meta: 'Reviews', mark: <PaperRoll size={16} />,
    runningLabel: 'Opening the review', errorLabel: 'The review did not open. Press Enter to try again', doneMeta: 'Simulated, nothing was sent',
    run: async (signal) => { await pause(700, signal); if (fail) throw new Error('failed'); return 'Review opened in Reelnote' },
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

/** A fixed-size desk for the press room: find pages and actions, or press Tab to ask the assistant and run its follow-up steps. */
export function AiCommand({
  items, onSelect, onAsk, onAction, onSourceSelect, suggestedQuestions = sampleQuestions, model = { name: 'Caslon Mini' }, defaultMode = 'search', defaultQuery, onModeChange, onClose,
  placeholder, thinkingLabel = 'Checking the mill records', autoPlay, hotkey = false, autoFocus = false, height = 300, elevated = false, failures = false, className, style, 'aria-label': ariaLabel = 'Press room desk',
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
        const text = /reel run short/i.test(q) ? sampleAnswer : `Two records match \u201c${q}\u201d [1] and the newest one has the detail [2].`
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
      if (q) out.push({ label: 'Ask the desk', rows: [{ key: 'ask', kind: 'ask' }] })
    } else if (!ask.q) {
      out.push({ label: 'Questions to try', rows: suggestedQuestions.map((text) => ({ key: text, kind: 'question', q: text })) })
    } else if (ask.status === 'done' && ask.actions.length) {
      out.push({ label: 'Follow-up steps', rows: ask.actions.map((action) => ({ key: action.id, kind: 'action', action })) })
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

  const place = placeholder?.[mode] ?? (mode === 'ask' ? 'Ask about the mill, the presses or the stock' : 'Find a page or an action')
  const dur = reduced ? 0 : duration.standard
  const answerParts = ask.text.split(/(\[\d+\])/g)
  const pickSource = (src: AiCommandSource) => { onSourceSelect?.(src); if (src.href) window.open(src.href, '_blank', 'noopener') }

  const renderRow = (row: Row, i: number) => {
    const act = row.kind === 'action' ? acts[row.action.id] : undefined
    return (
      <div key={row.key} id={optionId(i)} role="option" aria-selected={i === index} className={s.row} data-active={i === index} onMouseMove={() => { if (i !== index) setActive(i) }} onMouseDown={(e) => e.preventDefault()} onClick={() => choose(row)}>
        {row.kind === 'item' && <><span className={s.rowIcon}>{row.item.icon}</span><span className={s.rowLabel}>{row.item.label}</span>{row.item.meta && <span className={s.rowMeta}>{row.item.meta}</span>}{row.item.shortcut && <span className={s.kbd}>{row.item.shortcut}</span>}</>}
        {row.kind === 'ask' && <><span className={s.rowIcon} data-mark="true"><TypeSlug /></span><span className={s.rowLabel}>Ask <em>{`\u201c${query.trim()}\u201d`}</em></span><span className={s.kbd}>Tab</span></>}
        {row.kind === 'question' && <><span className={s.rowIcon} data-mark="true"><TypeSlug /></span><span className={s.rowLabel}>{row.q}</span><span className={s.kbd}>Return</span></>}
        {row.kind === 'action' && (
          <>
            <span className={s.rowIcon}>{row.action.mark}</span>
            <span className={s.rowLabel}>{act?.status === 'running' ? `${row.action.runningLabel ?? row.action.label}\u2026` : act?.status === 'done' ? act.label : row.action.label}</span>
            <span className={s.rowState} data-s={act?.status}>
              {act?.status === 'running' && <span className={s.pulse}>Working</span>}
              {act?.status === 'done' && <><Check size={iconSize.sm} aria-hidden="true" />{row.action.doneMeta ?? 'Done'}</>}
              {act?.status === 'error' && <><CircleAlert size={iconSize.sm} aria-hidden="true" />{act.label}</>}
              {!act && row.action.meta && <span className={s.rowMeta}>{row.action.meta}</span>}
            </span>
          </>
        )}
      </div>
    )
  }

  let counter = 0
  return (
    <div ref={rootRef} data-house="" className={cx(s.root, className)} style={{ ...style, '--ac-height': `${height}px` } as CSSProperties} onPointerDownCapture={stopWalk} onKeyDownCapture={stopWalk}>
      <div className={s.card} role="search" aria-label={ariaLabel} data-elevated={elevated}>
        <div className={s.head}>
          <span className={s.title}>Press room desk</span>
          <span className={s.model}><span className={s.modelMark}>{model.mark ?? <TypeSlug size={14} />}</span><span>{model.name}</span></span>
        </div>

        <div className={s.body}>
          <div className={s.rail} role="group" aria-label="Desk view">
            <button type="button" className={s.tab} aria-pressed={mode === 'search'} onClick={() => { if (mode !== 'search') backToSearch(); inputRef.current?.focus() }}><Search size={iconSize.sm} aria-hidden="true" />Find</button>
            <button type="button" className={s.tab} aria-pressed={mode === 'ask'} onClick={() => { if (mode !== 'ask') { if (q) void startAsk(query); else setMode('ask') } inputRef.current?.focus() }}><TypeSlug size={14} />Ask</button>
            <span className={s.hints} aria-hidden="true">
              <span className={s.hint}><span className={s.kbd} data-round="true"><ArrowUp size={iconSize.xs} /></span><span className={s.kbd} data-round="true"><ArrowDown size={iconSize.xs} /></span></span>
              <span className={s.hint}><span className={s.kbd}>Return</span></span>
              <span className={s.hint}><span className={s.kbd}>Tab</span></span>
            </span>
          </div>

          <div className={s.main}>
            <div className={s.top}>
              <span className={s.lead} data-ask={mode === 'ask'}>{mode === 'ask' ? <TypeSlug /> : <Search size={iconSize.md} aria-hidden="true" />}</span>
              <input
                ref={inputRef}
                className={s.input}
                role="combobox"
                aria-expanded="true"
                aria-controls={`${uid}-list`}
                aria-activedescendant={rows.length ? optionId(index) : undefined}
                aria-autocomplete="list"
                aria-label={mode === 'ask' ? 'Ask the press desk' : 'Find a command'}
                placeholder={place}
                value={query}
                onChange={(e) => { setQuery(e.target.value); setActive(0) }}
                onKeyDown={onKeyDown}
                autoComplete="off"
                spellCheck={false}
              />
            </div>

            <div className={s.results}>
              <AnimatePresence mode="wait" initial={false}>
                <motion.div key={`${mode}-${ask.q ? 'a' : 'q'}`} className={s.pane} initial={{ opacity: 0, y: reduced ? 0 : 2 }} animate={{ opacity: 1, y: 0, transition: { duration: dur, ease: [...easing.enter] } }} exit={{ opacity: 0, transition: { duration: reduced ? 0 : duration.exit } }}>
                  {mode === 'ask' && ask.q && (
                    <div className={s.answer}>
                      <p className={s.question}>{ask.q}</p>
                      {(ask.status === 'thinking' || (ask.status === 'streaming' && !ask.text)) && <span className={s.think}><span className={s.inkbar} aria-hidden="true" />{thinkingLabel}</span>}
                      {ask.status === 'error' && <div className={s.error}><CircleAlert size={iconSize.sm} aria-hidden="true" />{ask.error} Press Enter to try again.</div>}
                      {ask.text && (
                        <p className={s.text} aria-busy={ask.status === 'streaming'}>
                          {answerParts.map((part, n) => {
                            const m = /^\[(\d+)\]$/.exec(part)
                            if (!m) return <span key={n}>{part}</span>
                            const src = ask.sources[Number(m[1]) - 1]
                            if (!src) return <span key={n}>{part}</span>
                            return <button key={n} type="button" className={s.cite} data-on={hoverSource === src.id} aria-label={`Footnote ${m[1]}: ${src.title}${src.description ? `. ${src.description}` : ''}`} onMouseDown={(e) => e.preventDefault()} onMouseEnter={() => setHoverSource(src.id)} onMouseLeave={() => setHoverSource(null)} onClick={() => pickSource(src)}>{m[1]}</button>
                          })}
                        </p>
                      )}
                      {ask.sources.length > 0 && (
                        <ol className={s.notes} aria-label="Footnotes">
                          {ask.sources.map((src, n) => (
                            <li key={src.id} className={s.note} data-on={hoverSource === src.id}>
                              <span className={s.noteNum}>{n + 1}</span>
                              <button type="button" className={s.noteBtn} aria-label={`Footnote ${n + 1}: ${src.title}${src.description ? `. ${src.description}` : ''}`} onMouseDown={(e) => e.preventDefault()} onMouseEnter={() => setHoverSource(src.id)} onMouseLeave={() => setHoverSource(null)} onClick={() => pickSource(src)}>
                                <span className={s.noteMark}>{src.mark}</span>
                                <span className={s.noteTitle}>{src.title}</span>
                                {src.description && <span className={s.noteText}>{src.description}</span>}
                              </button>
                            </li>
                          ))}
                        </ol>
                      )}
                    </div>
                  )}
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
                  {!groups.length && mode === 'search' && <div className={s.empty}>Nothing in the mill matches that.</div>}
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        </div>
      </div>
      <div className={s.sr} role="status" aria-live="polite">{live}</div>
    </div>
  )
}

/** The preview: the walkthrough desk with a switch that makes the simulated reply and steps fail. */
export function AskPaletteDemo(props: AiCommandProps) {
  const [fail, setFail] = useState(false)
  return (
    <div className={s.demo} data-house="">
      <div className={s.appFrame}>
        <div className={s.appBar}>
          <span className={s.appBrand}><TypeSlug size={14} />Reelnote</span>
          <span className={s.appBarAction} aria-hidden="true"><Search size={iconSize.sm} aria-hidden="true" />Find or ask<span className={s.kbd}>Ctrl K</span></span>
        </div>
        <div className={s.appBody} aria-hidden="true">
          <div className={s.appHeading}><span className={s.appTitle}>Press schedule, week 45</span><span className={s.appMeta}>Night shift</span></div>
          <ul className={s.appRows}>
            <li><span>Press two</span><span>Posters, heavy coverage</span><span>Running</span></li>
            <li><span>Press five</span><span>Reel 4417, felt change</span><span>Held</span></li>
            <li><span>Press seven</span><span>Letterpress cards</span><span>Ink up</span></li>
          </ul>
        </div>
        <div className={s.scrim} aria-hidden="true" />
        <div className={s.paletteLayer}>
          <AiCommand height={204} elevated autoPlay={false} {...props} failures={fail} />
        </div>
      </div>
      <div className={s.demoFoot}>
        <p className={s.demoNote}>Sample desk. Answers and steps are simulated; press Tab inside the box to ask.</p>
        <label className={s.appSwitch}><Switch checked={fail} onCheckedChange={setFail} aria-label="Force failures" />Force failures</label>
      </div>
    </div>
  )
}

const sample = ['Open press schedule', 'Invite a compositor', 'Log a paper jam', 'Toggle dark mode', 'View billing']

/** A dialog trigger around the desk: Cmd or Ctrl+K opens it, Tab asks, and the chosen command is reported. */
export function AskPalette({ commands = sample, answer = (q: string) => `Sample reply for \u201c${q}\u201d: two records match. Check the schedule first, then the paper stock.`, onRun }: { /** Command names to find. */ commands?: string[]; /** Builds the simulated reply for a question. */ answer?: (question: string) => string; /** Called with the chosen command. */ onRun?: (command: string) => void }) {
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
      <div className={s.trigger} data-house=""><Dialog.Trigger asChild><Button variant="secondary">Find or ask</Button></Dialog.Trigger><span role="status" className={s.status}>{ran && `Ran: ${ran}`}</span></div>
      <Dialog.Portal>
        <Dialog.Overlay asChild><motion.div data-house="" {...scrim} style={{ position: 'fixed', inset: 0, background: 'var(--scrim)', zIndex: 'var(--z-overlay)' }} /></Dialog.Overlay>
        <Dialog.Content data-house="" aria-describedby={undefined} style={{ position: 'fixed', top: '15%', left: 0, right: 0, marginInline: 'auto', width: 'min(100% - var(--space-8), var(--width-dialog))', zIndex: 'var(--z-modal)' }}>
          <motion.div {...pop} transition={transitions.press}>
            <Dialog.Title className={s.sr}>Press room desk</Dialog.Title>
            <AiCommand items={items} onSelect={run} onAsk={ask} autoFocus elevated autoPlay={false} onClose={() => setOpen(false)} suggestedQuestions={['Which command should I use first?']} />
          </motion.div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
