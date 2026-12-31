'use client'
import { iconSize } from '../../design-system/tokens/tokens'
import { Fragment, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { AlertCircle, BookOpen, Building2, CircleDot, Clock, Loader2, Play, RotateCcw, Search, Sparkles, Square, X } from 'lucide-react'
import { useInterval, useTimeout } from '../../hooks/use-timers'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { cx } from '../../utilities/cx'
import { collapse, transitions } from '../../design-system/motion/presets'
import { GlideHighlight } from '../../design-system/motion/indicator'
import { emptyTray } from './smart-search-art'
import { ModelMark } from './model-picker'
import { Button } from '../../components/actions/button/button'
import { CopyButton } from '../../components/actions/copy-button/copy-button'
import { Kbd } from '../../components/data-display/kbd/kbd'
import { TextShimmer } from '../../components/typography/text-shimmer/text-shimmer'
import styles from './smart-search.module.css'

export interface AiSearchResult {
  id: string
  group: string
  title: string
  description?: string
  meta?: string
  icon?: ReactNode
  /** Report status, shown as text beside the meta. */
  status?: string
  href?: string
}

export interface AiSearchGroup {
  id: string
  label: string
  /** Default 16px icon for results without one. */
  icon?: ReactNode
  /** Where the group comes from, shown at the right of its heading. */
  source?: { name: string; mark?: ReactNode }
}

export interface AiSearchAnswerRequest {
  query: string
  results: AiSearchResult[]
  signal: AbortSignal
}

export type AiSearchAnswerEvent = { type: 'sources'; ids: string[] } | { type: 'text'; text: string }

export interface AiSearchBarProps {
  /** Returns results for a query. Sync results show in the same frame; a promise keeps the previous list and shows a spinner. */
  search?: (query: string, signal: AbortSignal) => AiSearchResult[] | Promise<AiSearchResult[]>
  /** Streams the reader's answer: yield sources first, then text pieces. [n] cites ids[n - 1] and `code` renders inline code. */
  answer?: (request: AiSearchAnswerRequest) => AsyncIterable<AiSearchAnswerEvent>
  /** Sections in order. */
  groups?: AiSearchGroup[]
  /** Recent searches shown when the field is empty. */
  recent?: string[]
  /** Suggested questions shown when the field is empty. Picking one asks the reader right away. */
  suggestions?: string[]
  /** The reader model named on the answer panel. */
  model?: { name: string; mark?: ReactNode }
  /** Placeholder in the empty field. */
  placeholder?: string
  /** The query in the field on first render. The sample opens on an answered search. */
  defaultQuery?: string
  /** Called when a result is opened with Enter or a click. */
  onSelect?: (result: AiSearchResult) => void
  /** Called when the reader is asked, just before the answer streams. */
  onAsk?: (query: string) => void
  /** Class on the card. */
  className?: string
}

const sampleGroups: AiSearchGroup[] = [
  { id: 'docs', label: 'Docs', icon: <BookOpen size={iconSize.md} aria-hidden="true" /> },
  { id: 'customers', label: 'Customers', icon: <Building2 size={iconSize.md} aria-hidden="true" /> },
  { id: 'issues', label: 'Issues', icon: <CircleDot size={iconSize.md} aria-hidden="true" /> },
]

const index: AiSearchResult[] = [
  { id: 'doc-retries', group: 'docs', title: 'Webhook retries and backoff', description: 'Webhooks', meta: 'Guide' },
  { id: 'doc-replay', group: 'docs', title: 'Replaying failed events', description: 'Webhooks', meta: 'Guide' },
  { id: 'doc-keys', group: 'docs', title: 'Rotating an API key', description: 'Security', meta: 'Guide' },
  { id: 'doc-sso', group: 'docs', title: 'Setting up SAML SSO', description: 'Accounts', meta: 'Guide' },
  { id: 'cus-harbor', group: 'customers', title: 'Harbor Logistics', description: 'Webhook endpoint failing', meta: 'Team plan' },
  { id: 'cus-summit', group: 'customers', title: 'Summit Clinics', description: 'SSO in setup', meta: 'Business plan' },
  { id: 'cus-fable', group: 'customers', title: 'Fable Studio', description: 'Invoice export questions', meta: 'Team plan' },
  { id: 'iss-410', group: 'issues', title: 'API-2481 Retries stop on a 410', description: 'Webhooks', meta: 'In progress' },
  { id: 'iss-dupe', group: 'issues', title: 'BILL-310 Duplicate invoice emails', description: 'Billing', meta: 'Open' },
]

const scripts: Record<string, { ids: string[]; text: string }> = {
  'webhook retries': {
    ids: ['doc-retries', 'iss-410', 'cus-harbor', 'doc-replay'],
    text: 'Failed deliveries are retried 8 times over about 3 days, with growing gaps [1]. A 410 response currently stops retries early, which is being fixed [2]. Harbor Logistics is affected [3]. To resend sooner, replay the event with `POST /v1/events/:id/replay` [4].',
  },
  'how do i rotate an api key?': {
    ids: ['doc-keys'],
    text: 'Create the new key first, deploy it, then revoke the old one. Both keys work until you revoke [1].',
  },
  'how do i set up saml sso?': {
    ids: ['doc-sso', 'cus-summit'],
    text: 'Add your identity provider metadata, map the email attribute, then test with one account before enforcing sign-in [1]. Summit Clinics is setting this up now [2].',
  },
  'why did webhook retries stop?': {
    ids: ['iss-410', 'doc-retries'],
    text: 'The endpoint answered with a 410, which ends the retry schedule early [1]. Any other error keeps the normal schedule [2].',
  },
}

const words = (q: string) => q.toLowerCase().split(/\s+/).filter(Boolean)
function scoreOf(r: AiSearchResult, ws: string[]) {
  const hay = `${r.title} ${r.description ?? ''} ${r.meta ?? ''}`.toLowerCase()
  return ws.reduce((n, w) => n + (hay.includes(w) ? 1 : 0), 0)
}
function builtin(query: string): AiSearchResult[] {
  const ws = words(query)
  if (!ws.length) return []
  return index
    .map((r, i) => ({ r, s: scoreOf(r, ws), i }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .map((x) => x.r)
}

function Highlight({ text, query }: { text: string; query: string }) {
  const ws = words(query).filter((w) => w.length > 1)
  if (!ws.length) return <>{text}</>
  const parts = text.split(new RegExp(`(${ws.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'i'))
  return <>{parts.map((p, i) => (ws.includes(p.toLowerCase()) ? <mark key={i} className={styles.hit}>{p}</mark> : <Fragment key={i}>{p}</Fragment>))}</>
}

const readerIcon = <ModelMark mark="burst" size={iconSize.md} />

type Phase = 'idle' | 'thinking' | 'writing' | 'done' | 'stopped' | 'error'
type Nav = { kind: 'ask' } | { kind: 'result'; result: AiSearchResult } | { kind: 'recent'; text: string } | { kind: 'suggest'; text: string }
const chunks = [3, 5, 8, 4, 6]

/** One search card: grouped results as you type, and Tab streams a short answer above them whose numbered citations point at the rows. Simulated unless answer streams one. */
export function AiSearchBar({
  search,
  answer,
  groups = sampleGroups,
  recent: recentProp = ['webhook retries', 'Summit Clinics'],
  suggestions = ['How do I rotate an API key?', 'How do I set up SAML SSO?', 'Why did webhook retries stop?'],
  model = { name: 'Atlas Medium' },
  placeholder = 'Search docs, customers and issues',
  defaultQuery = 'webhook retries',
  onSelect,
  onAsk,
  className,
}: AiSearchBarProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const later = useTimeout()
  const flash = useTimeout()
  const input = useRef<HTMLInputElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const ctl = useRef<AbortController | null>(null)
  const find = useRef<AbortController | null>(null)
  const tick = useRef(0)
  const [query, setQuery] = useState(defaultQuery)
  const [active, setActive] = useState(0)
  const [recent, setRecent] = useState(recentProp.slice(0, 3))
  const [asked, setAsked] = useState(Boolean(defaultQuery) && Boolean(scripts[defaultQuery.toLowerCase()]) && !answer)
  const initial = scripts[defaultQuery.toLowerCase()]
  const [phase, setPhase] = useState<Phase>(asked && initial ? 'done' : 'idle')
  const [text, setText] = useState(asked && initial ? initial.text : '')
  const [sources, setSources] = useState<string[]>(asked && initial ? initial.ids : [])
  const [shown, setShown] = useState(Number.POSITIVE_INFINITY)
  const [lit, setLit] = useState<number | null>(null)
  const [announce, setAnnounce] = useState('')
  const [opened, setOpened] = useState('')
  const [remote, setRemote] = useState<{ q: string; list: AiSearchResult[] } | null>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => () => {
    ctl.current?.abort()
    find.current?.abort()
  }, [])

  const local = useMemo(() => (search ? [] : builtin(query)), [search, query])
  useEffect(() => {
    if (!search) return
    find.current?.abort()
    if (!query.trim()) {
      setRemote(null)
      setLoading(false)
      return
    }
    const c = new AbortController()
    find.current = c
    const out = search(query, c.signal)
    if (Array.isArray(out)) {
      setRemote({ q: query, list: out })
      setLoading(false)
      return
    }
    setLoading(true)
    out.then(
      (list) => {
        if (c.signal.aborted) return
        setRemote({ q: query, list })
        setLoading(false)
      },
      () => {
        if (!c.signal.aborted) setLoading(false)
      },
    )
  }, [search, query])
  const results = search ? (query.trim() ? (remote?.list ?? []) : []) : local

  const grouped = useMemo(() => {
    const known = new Set(groups.map((g) => g.id))
    const list = groups.map((g) => ({ group: g, items: results.filter((r) => r.group === g.id) }))
    const other = results.filter((r) => !known.has(r.group))
    if (other.length) list.push({ group: { id: 'other', label: 'Other' }, items: other })
    return list.filter((g) => g.items.length)
  }, [groups, results])
  const flat = useMemo(() => grouped.flatMap((g) => g.items), [grouped])

  const typing = query.trim().length > 0
  const nav: Nav[] = useMemo(() => {
    if (!typing) return [...recent.map((t): Nav => ({ kind: 'recent', text: t })), ...suggestions.map((t): Nav => ({ kind: 'suggest', text: t }))]
    return [...(asked ? [] : [{ kind: 'ask' } as Nav]), ...flat.map((r): Nav => ({ kind: 'result', result: r }))]
  }, [typing, recent, suggestions, asked, flat])
  const at = Math.min(active, Math.max(0, nav.length - 1))
  const optId = (i: number) => `${uid}-opt-${i}`

  useEffect(() => {
    body.current?.querySelector(`[id="${uid}-opt-${at}"]`)?.scrollIntoView?.({ block: 'nearest' })
  }, [at, asked, uid])

  const units = useMemo(() => text.replace(/`[^`]+`/g, (m) => m.replace(/ /g, '\u00a0')).split(' ').filter(Boolean), [text])
  const visible = Math.min(shown, units.length)
  const cited = useMemo(() => {
    const set = new Set<number>()
    units.slice(0, visible).forEach((u) => u.match(/\[(\d+)\]/g)?.forEach((m) => set.add(Number(m.slice(1, -1)))))
    return set
  }, [units, visible])

  useInterval(() => {
    const step = chunks[tick.current % chunks.length]
    tick.current += 1
    setShown((s) => s + step)
  }, phase === 'writing' && !answer ? 34 : null)
  useEffect(() => {
    if (phase === 'writing' && !answer && shown >= units.length && units.length) {
      setPhase('done')
      setAnnounce(`Answer ready with ${sources.length} sources.`)
    }
  }, [phase, answer, shown, units.length, sources.length])

  const remember = (q: string) => setRecent((r) => [q, ...r.filter((x) => x.toLowerCase() !== q.toLowerCase())].slice(0, 3))

  const ask = (q: string, ctx: AiSearchResult[]) => {
    const text0 = q.trim()
    if (!text0) return
    ctl.current?.abort()
    const c = new AbortController()
    ctl.current = c
    onAsk?.(text0)
    remember(text0)
    tick.current = 0
    setAsked(true)
    setActive(0)
    setPhase('thinking')
    setText('')
    setSources([])
    setShown(0)
    setAnnounce(answer ? 'Asking AI.' : 'Asking AI. Simulated, no model is called.')
    if (answer) {
      void (async () => {
        try {
          let acc = ''
          for await (const ev of answer({ query: text0, results: ctx, signal: c.signal })) {
            if (c.signal.aborted) return
            if (ev.type === 'sources') setSources(ev.ids)
            else {
              acc += ev.text
              setText(acc)
              setShown(Number.POSITIVE_INFINITY)
              setPhase('writing')
            }
          }
          if (c.signal.aborted) return
          setPhase('done')
          setAnnounce('Answer ready.')
        } catch {
          if (!c.signal.aborted) {
            setPhase('error')
            setAnnounce('The answer failed.')
          }
        }
      })()
      return
    }
    later(() => {
      const known = scripts[text0.toLowerCase()]
      const top = ctx.slice(0, 3)
      const made = known ?? {
        ids: top.map((r) => r.id),
        text: top.length ? `Start with ${top[0].title} [1].${top[1] ? ` ${top[1].title} is related [2].` : ''}` : 'No entries matched that question.',
      }
      setSources(made.ids)
      setText(made.text)
      setShown(reduced ? Number.POSITIVE_INFINITY : 0)
      setPhase(reduced ? 'done' : 'writing')
      if (reduced) setAnnounce(`Answer ready with ${made.ids.length} sources.`)
    }, reduced ? 0 : 500)
  }
  // Stopping keeps what arrived. The sample answer can carry on; a live stream is asked again.
  const stop = () => {
    ctl.current?.abort()
    later(() => {}, 0)
    if (!answer) setShown(visible)
    setPhase('stopped')
    setAnnounce('Answer stopped.')
    input.current?.focus()
  }
  const resume = () => {
    setPhase('writing')
    setAnnounce('Carrying on with the answer.')
    input.current?.focus()
  }
  const closeAnswer = () => {
    ctl.current?.abort()
    setAsked(false)
    setPhase('idle')
    setText('')
    setSources([])
    setLit(null)
    setAnnounce('Answer closed.')
  }
  const reset = (q: string) => {
    if (asked) {
      ctl.current?.abort()
      setAsked(false)
      setPhase('idle')
      setText('')
      setSources([])
    }
    setQuery(q)
    setActive(0)
    setOpened('')
  }

  const openResult = (r: AiSearchResult) => {
    remember(query.trim() || r.title)
    if (onSelect) onSelect(r)
    else {
      setOpened(`Opened ${r.title} (simulated)`)
      setAnnounce(`Opened ${r.title}. Simulated, no page opens.`)
      flash(() => setOpened(''), 2400)
    }
  }
  const activate = (item: Nav | undefined) => {
    if (!item) return
    if (item.kind === 'ask') ask(query, flat)
    else if (item.kind === 'result') openResult(item.result)
    else if (item.kind === 'recent') reset(item.text)
    else {
      setQuery(item.text)
      setActive(0)
      ask(item.text, builtin(item.text))
    }
  }

  const key = (e: KeyboardEvent<HTMLInputElement>) => {
    const n = nav.length
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (n) setActive((at + (e.key === 'ArrowDown' ? 1 : n - 1)) % n)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      activate(nav[at])
    } else if (e.key === 'Tab' && !e.shiftKey && typing && !asked) {
      e.preventDefault()
      ask(query, flat)
    } else if (e.key === 'Escape') {
      if (asked) closeAnswer()
      else if (query) reset('')
    }
  }
  const jump = (n: number) => {
    const id = sources[n - 1]
    const i = nav.findIndex((x) => x.kind === 'result' && x.result.id === id)
    if (i >= 0) setActive(i)
    input.current?.focus()
  }
  const status = phase === 'thinking' ? 'Thinking' : phase === 'writing' ? 'Writing' : phase === 'done' ? `${sources.length} sources` : phase === 'stopped' ? 'Stopped' : ''
  const renderUnit = (u: string, i: number) => (
    <span key={i} className={styles.word} data-fresh={(phase === 'writing' && i >= visible - 8 && !reduced) || undefined}>
      {u.split(/(`[^`]+`|\[\d+\])/).map((p, k) => {
        if (/^\[\d+\]$/.test(p)) {
          const n = Number(p.slice(1, -1))
          const r = index.find((x) => x.id === sources[n - 1]) ?? flat.find((x) => x.id === sources[n - 1])
          return (
            // reuse-ok: inline superscript citation inside running text; Button heights would break the line
            <button key={k} type="button" className={styles.cite} aria-label={`Source ${n}${r ? `: ${r.title}` : ''}`} onClick={() => jump(n)} onMouseEnter={() => setLit(n)} onMouseLeave={() => setLit(null)} onFocus={() => setLit(n)} onBlur={() => setLit(null)}>
              {n}
            </button>
          )
        }
        if (p.startsWith('`')) return <code key={k} className={styles.code}>{p.slice(1, -1)}</code>
        return <Fragment key={k}>{p}</Fragment>
      })}{' '}
    </span>
  )

  let counter = -1
  const option = (item: ReactNode, extra?: { lit?: boolean; row?: boolean }) => {
    counter += 1
    const i = counter
    return (
      <div key={optId(i)} id={optId(i)} role="option" aria-selected={i === at} className={styles.option} data-row={extra?.row || undefined} data-active={i === at || undefined} data-lit={extra?.lit || undefined} onMouseMove={() => i !== at && setActive(i)} onClick={() => activate(nav[i])}>
        {item}
      </div>
    )
  }
  const askId = `${uid}-ask`
  const listId = `${uid}-list`
  const showAnswer = typing && asked

  const working = phase === 'thinking' || phase === 'writing'
  const grow = { ...collapse, transition: reduced ? transitions.instant : collapse.transition }
  const suggestionRow = (kind: 'recent' | 'suggest', value: string) =>
    option(
      <>
        {kind === 'recent' ? <Clock size={iconSize.md} aria-hidden="true" /> : <Sparkles size={iconSize.md} aria-hidden="true" />}
        <span className={styles.sr}>{kind === 'recent' ? 'Recent search: ' : 'Ask AI: '}</span>
        <span className={styles.plainTitle}>{value}</span>
      </>,
    )

  return (
    <section data-house className={cx(styles.root, className)} aria-label="Search">
      <div className={styles.field}>
        {loading ? <Loader2 size={iconSize.lg} className={styles.spin} aria-hidden="true" /> : <Search size={iconSize.lg} className={styles.sIcon} aria-hidden="true" />}
        {/* reuse-ok: chromeless full-width combobox bar; SearchField adds a visible label and a boxed field */}
        <input
          ref={input}
          className={styles.input}
          type="text"
          role="combobox"
          aria-label="Search"
          aria-expanded="true"
          aria-controls={typing && !asked ? `${askId} ${listId}` : listId}
          aria-autocomplete="list"
          aria-activedescendant={nav.length ? optId(at) : undefined}
          autoComplete="off"
          spellCheck={false}
          placeholder={placeholder}
          value={query}
          onChange={(e) => reset(e.target.value)}
          onKeyDown={key}
        />
        {query && (
          <Button type="button" variant="ghost" size="sm" iconOnly aria-label="Clear search" onClick={() => { reset(''); input.current?.focus() }}>
            <X size={iconSize.md} aria-hidden="true" />
          </Button>
        )}
      </div>

      <div ref={body} className={styles.body}>
        <GlideHighlight selector="[data-active]" className={styles.glide} />
        <AnimatePresence initial={false}>
          {showAnswer && (
            <motion.div key="answer" className={styles.reveal} {...grow}>
              <div className={styles.answerCard} role="region" aria-label="AI answer" aria-busy={working}>
                <div className={styles.answerHead}>
                  <span className={styles.modelMark}>{model.mark ?? readerIcon}</span>
                  <span className={styles.answerTitle}>AI answer</span>
                  <span className={styles.status}>{working ? <TextShimmer>{status}</TextShimmer> : status}</span>
                  <span className={styles.answerActions}>
                  {working && <Button type="button" variant="ghost" size="sm" onClick={stop}><Square size={iconSize.xs} fill="currentColor" aria-hidden="true" />Stop</Button>}
                  {phase === 'stopped' && !answer && visible > 0 && <Button type="button" variant="soft" size="sm" onClick={resume}><Play size={iconSize.sm} aria-hidden="true" />Carry on</Button>}
                  {(phase === 'done' || phase === 'stopped') && <Button type="button" variant="ghost" size="sm" iconOnly aria-label="Ask again" onClick={() => { ask(query, flat); input.current?.focus() }}><RotateCcw size={iconSize.md} aria-hidden="true" /></Button>}
                  {phase === 'done' && <CopyButton value={text.replace(/\s+/g, ' ')} label="Copy reply" iconOnly variant="plain" />}
                  <Button type="button" variant="ghost" size="sm" iconOnly aria-label="Dismiss answer" onClick={() => { closeAnswer(); input.current?.focus() }}>
                    <X size={iconSize.md} aria-hidden="true" />
                  </Button>
                  </span>
                </div>
                {phase === 'error' ? (
                  <p className={styles.error}>
                    <AlertCircle size={iconSize.md} aria-hidden="true" /> The answer failed.
                    <Button type="button" variant="ghost" size="sm" onClick={() => ask(query, flat)}><RotateCcw size={iconSize.sm} aria-hidden="true" /> Try again</Button>
                  </p>
                ) : (
                  <p className={styles.answer}>{phase === 'stopped' && !visible ? 'Stopped before the first word.' : units.slice(0, phase === 'stopped' ? visible : units.length).map(renderUnit)}</p>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {!typing ? (
          <div role="listbox" id={listId} aria-label="Recent searches and suggestions">
            {recent.length > 0 && <div role="group" aria-label="Recent"><h4 className={styles.group} aria-hidden="true">Recent</h4>{recent.map((t) => suggestionRow('recent', t))}</div>}
            <div role="group" aria-label="Ask AI"><h4 className={styles.group} aria-hidden="true">Ask AI</h4>{suggestions.map((t) => suggestionRow('suggest', t))}</div>
          </div>
        ) : (
          <>
            {!asked && (
              <div role="listbox" id={askId} aria-label="Ask AI">
                {option(<><span className={styles.modelMark}>{model.mark ?? readerIcon}</span><span className={styles.plainTitle}>Ask AI about “{query.trim()}”</span><Kbd size="sm" keys="tab" /></>)}
              </div>
            )}
            <div role="listbox" id={listId} aria-label="Results">
              {grouped.map(({ group, items }) => (
                <div key={group.id} role="group" aria-labelledby={`${uid}-g-${group.id}`}>
                  <h4 id={`${uid}-g-${group.id}`} className={styles.group} role="presentation">
                    {group.label}
                    {group.source && <span className={styles.src}>{group.source.mark} {group.source.name}</span>}
                  </h4>
                  {items.map((r) => {
                    const n = sources.indexOf(r.id) + 1
                    const badge = n > 0 && cited.has(n)
                    return option(
                      <>
                        <span className={styles.rIcon}>{r.icon ?? group.icon}</span>
                        <span className={styles.text}>
                          <span className={styles.title}><Highlight text={r.title} query={query} /></span>
                          <span className={styles.desc}>{r.description}</span>
                        </span>
                        <span className={styles.num} data-show={badge || undefined} aria-hidden="true">{badge ? n : ''}</span>
                        <span className={styles.meta}>{r.meta}</span>
                        {badge && <span className={styles.sr}>, cited as source {n}</span>}
                      </>,
                      { lit: lit !== null && lit === n },
                    )
                  })}
                </div>
              ))}
            </div>
            {!results.length && !loading && (
              <div className={styles.none} role="status">
                <span className={styles.tray} aria-hidden="true" dangerouslySetInnerHTML={{ __html: emptyTray }} />
                <p className={styles.noneText}>Nothing matches “{query.trim()}”.</p>
              </div>
            )}
          </>
        )}
      </div>

      <div className={styles.hints}>
        {opened ? (
          <span role="status">{opened}</span>
        ) : (
          <>
            <span className={styles.hint} data-hide="small"><Kbd size="sm" keys={['up', 'down']} /> Move</span>
            <span className={styles.hint} data-hide="small"><Kbd size="sm" keys="enter" /> Open</span>
            <span className={styles.hint}><Kbd size="sm" keys="tab" /> Ask AI</span>
          </>
        )}
        <span className={styles.credit}>{model.name}, simulated</span>
      </div>
      <p className={styles.sr} role="status" aria-live="polite">{announce}</p>
    </section>
  )
}

/** The search card under its earlier name. */
export function SmartSearch(props: AiSearchBarProps) {
  return <AiSearchBar {...props} />
}
