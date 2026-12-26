'use client'
import { Fragment, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { AlertCircle, Building2, Check, CircleDot, Clock, Copy, FileText, Loader2, RotateCcw, Search, Sparkles, X } from 'lucide-react'
import { useInterval, useTimeout } from '../../hooks/use-timers'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { cx } from '../../utilities/cx'
import styles from './smart-search.module.css'

export interface AiSearchResult {
  id: string
  group: string
  title: string
  description?: string
  meta?: string
  icon?: ReactNode
  /** Issue status, shown as text beside the meta. */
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
  /** Streams the AI answer: yield sources first, then text pieces. [n] cites ids[n - 1] and `code` renders inline code. */
  answer?: (request: AiSearchAnswerRequest) => AsyncIterable<AiSearchAnswerEvent>
  /** Sections in order. */
  groups?: AiSearchGroup[]
  /** Recent searches shown when the field is empty. */
  recent?: string[]
  /** Suggested questions shown when the field is empty. Picking one asks AI right away. */
  suggestions?: string[]
  /** The model named in the footer and on the answer. */
  model?: { name: string; mark?: ReactNode }
  /** Placeholder in the empty field. */
  placeholder?: string
  /** The query in the field on first render. The sample opens on an answered search. */
  defaultQuery?: string
  /** Called when a result is opened with Enter or a click. */
  onSelect?: (result: AiSearchResult) => void
  /** Called when AI is asked, just before the answer streams. */
  onAsk?: (query: string) => void
  /** Class on the card. */
  className?: string
}

const sampleGroups: AiSearchGroup[] = [
  { id: 'docs', label: 'Docs', icon: <FileText size={16} aria-hidden="true" /> },
  { id: 'customers', label: 'Customers', icon: <Building2 size={16} aria-hidden="true" /> },
  { id: 'issues', label: 'Issues', icon: <CircleDot size={16} aria-hidden="true" />, source: { name: 'Linear' } },
]

const index: AiSearchResult[] = [
  { id: 'docs-retries', group: 'docs', title: 'Webhook retries and backoff', description: 'Webhooks', meta: 'Guide' },
  { id: 'docs-replay', group: 'docs', title: 'Replaying failed events', description: 'Webhooks', meta: 'Guide' },
  { id: 'docs-sign', group: 'docs', title: 'Verifying webhook signatures', description: 'Security', meta: 'Guide' },
  { id: 'docs-limits', group: 'docs', title: 'Rate limits and retries', description: 'API', meta: 'Reference' },
  { id: 'docs-sso', group: 'docs', title: 'Set up SAML SSO', description: 'Security', meta: 'Guide' },
  { id: 'docs-keys', group: 'docs', title: 'Rotate an API key safely', description: 'Security', meta: 'Guide' },
  { id: 'cust-vercel', group: 'customers', title: 'Vercel', description: 'Platform team', meta: 'ARR $1.2M' },
  { id: 'cust-figma', group: 'customers', title: 'Figma', description: 'Design tools', meta: 'ARR $860k' },
  { id: 'cust-northwind', group: 'customers', title: 'Northwind', description: 'Retail', meta: 'ARR $240k' },
  { id: 'issue-2481', group: 'issues', title: 'Events stop retrying after a 410 response', description: 'API-2481', meta: 'In progress', status: 'In progress' },
  { id: 'issue-2390', group: 'issues', title: 'Webhook delivery log is slow to load', description: 'API-2390', meta: 'Done', status: 'Done' },
  { id: 'issue-912', group: 'issues', title: 'SSO login loops on Safari', description: 'AUTH-912', meta: 'Open', status: 'Open' },
]

const scripts: Record<string, { ids: string[]; text: string }> = {
  'webhook retries': {
    ids: ['docs-retries', 'issue-2481', 'cust-vercel', 'docs-replay'],
    text: 'Failed deliveries are retried 8 times over about 3 days, with exponential backoff starting at 30 seconds [1]. Right now a 410 response stops retries early. The fix is in progress in API-2481 [2], first reported by Vercel on October 24 [3]. To resend sooner, replay the event from the delivery log or call `POST /v1/events/:id/replay` [4].',
  },
  'how do i set up saml sso?': {
    ids: ['docs-sso', 'issue-912'],
    text: 'Open Settings, then Security, and paste your identity provider metadata under SAML [1]. If logins loop in Safari, follow AUTH-912 [2].',
  },
  'how do i rotate an api key safely?': {
    ids: ['docs-keys'],
    text: 'Create the new key first, deploy it, then revoke the old one once traffic has moved [1]. Keys can overlap for up to 24 hours.',
  },
  'why do webhooks stop retrying?': {
    ids: ['issue-2481', 'docs-retries'],
    text: 'A 410 response currently ends the retry schedule early. The fix is in progress in API-2481 [1]. Other failures follow the normal backoff [2].',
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

const sparkle = (
  <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
    <path d="M8 1.5v13M1.5 8h13M3.4 3.4l9.2 9.2M12.6 3.4l-9.2 9.2" />
  </svg>
)

type Phase = 'idle' | 'thinking' | 'writing' | 'done' | 'error'
type Nav = { kind: 'ask' } | { kind: 'result'; result: AiSearchResult } | { kind: 'recent'; text: string } | { kind: 'suggest'; text: string }
const chunks = [3, 5, 8, 4, 6]

/** One search card: grouped instant results, and Tab streams a short answer with numbered citations that match the results. */
export function AiSearchBar({
  search,
  answer,
  groups = sampleGroups,
  recent: recentProp = ['webhook retries', 'Figma', 'AUTH-912'],
  suggestions = ['How do I set up SAML SSO?', 'How do I rotate an API key safely?', 'Why do webhooks stop retrying?'],
  model = { name: 'Claude Sonnet 5.5' },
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
  const [copied, setCopied] = useState(false)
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
        text: top.length ? `Start with ${top[0].title} [1].${top[1] ? ` ${top[1].title} is related [2].` : ''}` : 'No sources matched that question.',
      }
      setSources(made.ids)
      setText(made.text)
      setShown(reduced ? Number.POSITIVE_INFINITY : 0)
      setPhase(reduced ? 'done' : 'writing')
      if (reduced) setAnnounce(`Answer ready with ${made.ids.length} sources.`)
    }, reduced ? 0 : 500)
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
  const copy = () => {
    void navigator.clipboard?.writeText(text.replace(/\s+/g, ' '))?.catch(() => undefined)
    setCopied(true)
    flash(() => setCopied(false), 1500)
  }

  const status = phase === 'thinking' ? 'Thinking' : phase === 'writing' ? 'Writing' : phase === 'done' ? `${sources.length} sources` : ''
  const renderUnit = (u: string, i: number) => (
    <span key={i} className={styles.word} data-fresh={(phase === 'writing' && i >= visible - 8 && !reduced) || undefined}>
      {u.split(/(`[^`]+`|\[\d+\])/).map((p, k) => {
        if (/^\[\d+\]$/.test(p)) {
          const n = Number(p.slice(1, -1))
          const r = index.find((x) => x.id === sources[n - 1]) ?? flat.find((x) => x.id === sources[n - 1])
          return (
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
  const option = (item: ReactNode, extra?: { lit?: boolean }) => {
    counter += 1
    const i = counter
    return (
      <div key={optId(i)} id={optId(i)} role="option" aria-selected={i === at} className={styles.option} data-active={i === at || undefined} data-lit={extra?.lit || undefined} onMouseMove={() => i !== at && setActive(i)} onClick={() => activate(nav[i])}>
        {item}
      </div>
    )
  }
  const askId = `${uid}-ask`
  const listId = `${uid}-list`

  return (
    <section className={cx(styles.root, className)} aria-label="Search">
      <div className={styles.card}>
        <div className={styles.field}>
          {loading ? <Loader2 size={18} className={styles.spin} aria-hidden="true" /> : <Search size={18} className={styles.sIcon} aria-hidden="true" />}
          <input
            ref={input}
            className={styles.input}
            type="text"
            role="combobox"
            aria-label="Search"
            aria-expanded="true"
            aria-controls={`${askId} ${listId}`}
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
            <button type="button" className={styles.icon} aria-label="Clear search" onClick={() => { reset(''); input.current?.focus() }}>
              <X size={16} aria-hidden="true" />
            </button>
          )}
        </div>

        <div ref={body} className={styles.body}>
          {!typing && (
            <div className={styles.empty}>
              {recent.length > 0 && <h4 className={styles.heading} role="presentation">Recent</h4>}
              <div role="listbox" id={listId} aria-label="Recent searches and suggestions">
                {nav.map((n, i) =>
                  n.kind === 'recent'
                    ? option(<><Clock size={16} aria-hidden="true" /><span className={styles.sr}>Recent search: </span><span className={styles.title}>{n.text}</span></>)
                    : n.kind === 'suggest'
                      ? (i === recent.length ? [<div key="sh" className={styles.heading} role="presentation">Suggested questions</div>, option(<><Sparkles size={16} aria-hidden="true" /><span className={styles.sr}>Ask AI: </span><span className={styles.title}>{n.text}</span></>)] : option(<><Sparkles size={16} aria-hidden="true" /><span className={styles.sr}>Ask AI: </span><span className={styles.title}>{n.text}</span></>))
                      : null,
                )}
              </div>
            </div>
          )}
          {typing && (
            <>
              {!asked && (
                <div role="listbox" id={askId} aria-label="Ask AI">
                  {option(<><span className={styles.askIcon}>{model.mark ?? sparkle}</span><span className={styles.title}>Ask AI about “{query.trim()}”</span><kbd className={styles.kbd}>Tab</kbd></>)}
                </div>
              )}
              {asked && (
                <div className={styles.answerCard} role="region" aria-label="AI answer" aria-busy={phase === 'thinking' || phase === 'writing'}>
                  <div className={styles.answerHead}>
                    <span className={styles.askIcon}>{model.mark ?? sparkle}</span>
                    <span className={styles.answerTitle}>AI answer</span>
                    <span className={cx(styles.status, (phase === 'thinking' || phase === 'writing') && styles.pulse)}>{status}</span>
                    <span className={styles.spacer} />
                    <button type="button" className={styles.icon} aria-label={copied ? 'Copied' : 'Copy answer'} onClick={copy} disabled={!text}>
                      {copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
                    </button>
                    <button type="button" className={styles.icon} aria-label="Close answer" onClick={closeAnswer}>
                      <X size={15} aria-hidden="true" />
                    </button>
                  </div>
                  {phase === 'error' ? (
                    <p className={styles.error}>
                      <AlertCircle size={14} aria-hidden="true" /> The assistant could not answer.
                      <button type="button" className={styles.retry} onClick={() => ask(query, flat)}><RotateCcw size={12} aria-hidden="true" /> Try again</button>
                    </p>
                  ) : (
                    <p className={styles.answer}>{units.map(renderUnit)}</p>
                  )}
                </div>
              )}
              <div role="listbox" id={listId} aria-label="Results">
                {grouped.map(({ group, items }) => (
                  <div key={group.id} role="group" aria-labelledby={`${uid}-g-${group.id}`}>
                    <h4 id={`${uid}-g-${group.id}`} className={styles.heading} role="presentation">
                      {group.label}
                      {group.source && <span className={styles.src}>{group.source.mark} {group.source.name}</span>}
                    </h4>
                    {items.map((r) => {
                      const n = sources.indexOf(r.id) + 1
                      const badge = n > 0 && cited.has(n)
                      const label = badge ? `, cited as source ${n}` : ''
                      return option(
                        <>
                          <span className={styles.rIcon}>{r.icon ?? group.icon}</span>
                          <span className={styles.title}><Highlight text={r.title} query={query} /></span>
                          {r.description && <span className={styles.desc}>{r.description}</span>}
                          <span className={styles.spacer} />
                          <span className={styles.num} data-show={badge || undefined} aria-hidden="true">{badge ? n : ''}</span>
                          {r.meta && <span className={styles.meta}>{r.meta}</span>}
                          {label && <span className={styles.sr}>{label}</span>}
                        </>,
                        { lit: lit !== null && lit === n },
                      )
                    })}
                  </div>
                ))}
              </div>
              {!results.length && !loading && (
                <p className={styles.none} role="status">
                  No results for “{query.trim()}”.
                </p>
              )}
            </>
          )}
        </div>

        <div className={styles.foot}>
          {opened ? (
            <span className={styles.opened} role="status">{opened}</span>
          ) : (
            <span className={styles.hints}>
              <span className={styles.hint} data-hide="small"><span className={styles.keys}><kbd className={styles.kbd}>↑</kbd><kbd className={styles.kbd}>↓</kbd></span> Navigate</span>
              <span className={styles.hint} data-hide="small"><kbd className={styles.kbd}>Enter</kbd> Open</span>
              <span className={styles.hint}><kbd className={styles.kbd}>Tab</kbd> Ask AI</span>
            </span>
          )}
          <span className={styles.model}>
            <span className={styles.modelMark}>{model.mark ?? sparkle}</span>
            {model.name}
          </span>
        </div>
      </div>
      <p className={styles.sr} role="status" aria-live="polite">{announce}</p>
    </section>
  )
}

/** The search card under its earlier name. */
export function SmartSearch(props: AiSearchBarProps) {
  return <AiSearchBar {...props} />
}
