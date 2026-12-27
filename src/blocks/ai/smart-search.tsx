'use client'
import { iconSize } from '../../design-system/tokens/tokens'
import { Fragment, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { AlertCircle, Check, Clock, Copy, FlaskConical, Loader2, Orbit, RotateCcw, Search, Sparkles, Users, X } from 'lucide-react'
import { useInterval, useTimeout } from '../../hooks/use-timers'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { cx } from '../../utilities/cx'
import { emptyTray, readerMark } from './smart-search-art'
import { Button } from '../../components/actions/button/button'
import { Kbd } from '../../components/data-display/kbd/kbd'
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
  { id: 'finds', label: 'Finds', icon: <Orbit size={iconSize.md} aria-hidden="true" /> },
  { id: 'members', label: 'Members', icon: <Users size={iconSize.md} aria-hidden="true" /> },
  { id: 'reports', label: 'Lab reports', icon: <FlaskConical size={iconSize.md} aria-hidden="true" />, source: { name: 'Assay desk' } },
]

const index: AiSearchResult[] = [
  { id: 'find-ebbwater', group: 'finds', title: 'Ebbwater Flats stone', description: 'Fusion crust intact', meta: '14.2 kg' },
  { id: 'find-karoo', group: 'finds', title: 'Karoo slice, second cut', description: 'Crust removed', meta: '2.1 kg' },
  { id: 'find-harrow', group: 'finds', title: 'Harrow Tarn pebble', description: 'Weathered crust', meta: '86 g' },
  { id: 'find-saltpan', group: 'finds', title: 'Saltpan iron', description: 'Etched, no crust', meta: '5.4 kg' },
  { id: 'mem-orla', group: 'members', title: 'Orla Venn', description: 'Karoo field team', meta: '21 finds' },
  { id: 'mem-tobias', group: 'members', title: 'Tobias Lindqvist', description: 'Ebbwater trustee', meta: '9 finds' },
  { id: 'mem-idris', group: 'members', title: 'Idris Okafor', description: 'Keeper of weights', meta: '14 finds' },
  { id: 'rep-crust', group: 'reports', title: 'Reading fusion crust under a loupe', description: 'Field guide', meta: 'How-to' },
  { id: 'rep-cut', group: 'reports', title: 'Cutting a find without heat damage', description: 'Workshop', meta: 'How-to' },
  { id: 'rep-magnet', group: 'reports', title: 'Magnetism test sheet', description: 'Bench', meta: 'Form' },
  { id: 'rep-log', group: 'reports', title: 'Logging a new find', description: 'Register', meta: 'How-to' },
  { id: 'rep-karoo', group: 'reports', title: 'Typing report 0388, Karoo piece', description: 'Assay', meta: 'Draft', status: 'Draft' },
]

const scripts: Record<string, { ids: string[]; text: string }> = {
  'fusion crust': {
    ids: ['rep-crust', 'find-ebbwater', 'find-harrow', 'rep-cut'],
    text: 'Fusion crust is the thin black skin a stone grows while it burns through the air, usually under 1 mm thick [1]. The Ebbwater Flats stone still has its crust whole [2], while the Harrow Tarn pebble has weathered to rust brown [3]. Cool the saw with water so the crust edge is not scorched [4], and mark the cut face `CUT-A` before you log it.',
  },
  'how do i log a new find?': {
    ids: ['rep-log', 'rep-magnet'],
    text: 'Weigh the stone, photograph every side beside a scale, then enter the find spot in the register [1]. Run the magnet check first so the entry records it [2].',
  },
  'how do i test for magnetism?': {
    ids: ['rep-magnet'],
    text: 'Hang a small magnet on a string and bring the stone close. Record a strong, weak or no pull [1]. A weak pull alone is not proof of a meteorite.',
  },
  'who holds the karoo piece?': {
    ids: ['mem-orla', 'rep-karoo'],
    text: 'Orla Venn holds the Karoo piece for the field team [1]. Typing report 0388 is still a draft [2].',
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

const readerIcon = <span className={styles.markSvg} aria-hidden="true" dangerouslySetInnerHTML={{ __html: readerMark }} />

type Phase = 'idle' | 'thinking' | 'writing' | 'done' | 'error'
type Nav = { kind: 'ask' } | { kind: 'result'; result: AiSearchResult } | { kind: 'recent'; text: string } | { kind: 'suggest'; text: string }
const chunks = [3, 5, 8, 4, 6]

/** One search card for the society collection: results in aligned rows, and Tab streams a short answer beside them with numbered citations that match the rows. */
export function AiSearchBar({
  search,
  answer,
  groups = sampleGroups,
  recent: recentProp = ['fusion crust', 'Ebbwater', 'report 0388'],
  suggestions = ['How do I log a new find?', 'How do I test for magnetism?', 'Who holds the Karoo piece?'],
  model = { name: 'Perihelion Reader 2' },
  placeholder = 'Search finds, members and lab reports',
  defaultQuery = 'fusion crust',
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
    setAnnounce(answer ? 'Asking the reader.' : 'Asking the reader. Simulated, no model is called.')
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

  return (
    <section data-house className={cx(styles.root, className)} aria-label="Search">
      <div className={styles.card}>
        <header className={styles.head}>
          <h3 className={styles.heading}>Collection search</h3>
          {opened ? (
            <span className={styles.opened} role="status">{opened}</span>
          ) : (
            <span className={styles.hints}>
              <span className={styles.hint} data-hide="small"><Kbd size="sm" keys={['up', 'down']} /> Move</span>
              <span className={styles.hint} data-hide="small"><Kbd size="sm" keys="enter" /> Open</span>
              <span className={styles.hint}><Kbd size="sm" keys="tab" /> Ask the reader</span>
            </span>
          )}
        </header>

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
            <Button type="button" variant="ghost" size="xs" iconOnly className={styles.icon} aria-label="Clear search" onClick={() => { reset(''); input.current?.focus() }}>
              <X size={iconSize.md} aria-hidden="true" />
            </Button>
          )}
        </div>

        <div ref={body} className={styles.body}>
          <div className={styles.cols} data-asked={showAnswer || undefined}>
            {showAnswer && (
              <aside className={styles.answerCol}>
                <div className={styles.answerCard} role="region" aria-label="Reader answer" aria-busy={phase === 'thinking' || phase === 'writing'}>
                  <div className={styles.answerHead}>
                    <span className={styles.askIcon}>{model.mark ?? readerIcon}</span>
                    <span className={styles.answerTitle}>Reader answer</span>
                    <span className={cx(styles.status, (phase === 'thinking' || phase === 'writing') && styles.pulse)}>{status}</span>
                    <span className={styles.spacer} />
                    <Button type="button" variant="ghost" size="xs" iconOnly className={styles.icon} aria-label={copied ? 'Copied' : 'Copy reply'} onClick={copy} disabled={!text}>
                      {copied ? <Check size={iconSize.md} aria-hidden="true" /> : <Copy size={iconSize.md} aria-hidden="true" />}
                    </Button>
                    <Button type="button" variant="ghost" size="xs" iconOnly className={styles.icon} aria-label="Dismiss answer" onClick={closeAnswer}>
                      <X size={iconSize.md} aria-hidden="true" />
                    </Button>
                  </div>
                  <div className={styles.answerBody}>
                    {phase === 'error' ? (
                      <p className={styles.error}>
                        <AlertCircle size={iconSize.sm} aria-hidden="true" /> The reader could not answer.
                        <Button type="button" variant="ghost" size="sm" className={styles.retry} onClick={() => ask(query, flat)}><RotateCcw size={iconSize.xs} aria-hidden="true" /> Try again</Button>
                      </p>
                    ) : (
                      <p className={styles.answer}>{units.map(renderUnit)}</p>
                    )}
                    <p className={styles.credit}>
                      <span className={styles.modelMark}>{model.mark ?? readerIcon}</span>
                      {model.name}
                    </p>
                  </div>
                </div>
              </aside>
            )}

            <div className={styles.listCol}>
              {!typing && (
                <div className={styles.empty}>
                  {recent.length > 0 && <h4 className={styles.heading2} role="presentation">Recent</h4>}
                  <div role="listbox" id={listId} aria-label="Recent searches and suggestions">
                    {nav.map((n, i) =>
                      n.kind === 'recent'
                        ? option(<><Clock size={iconSize.md} aria-hidden="true" /><span className={styles.sr}>Recent search: </span><span className={styles.plainTitle}>{n.text}</span></>)
                        : n.kind === 'suggest'
                          ? (i === recent.length ? [<h4 key="sh" className={styles.heading2} role="presentation">Suggested questions</h4>, option(<><Sparkles size={iconSize.md} aria-hidden="true" /><span className={styles.sr}>Ask the reader: </span><span className={styles.plainTitle}>{n.text}</span></>)] : option(<><Sparkles size={iconSize.md} aria-hidden="true" /><span className={styles.sr}>Ask the reader: </span><span className={styles.plainTitle}>{n.text}</span></>))
                          : null,
                    )}
                  </div>
                </div>
              )}
              {typing && (
                <>
                  {!asked && (
                    <div role="listbox" id={askId} aria-label="Ask the reader">
                      {option(<><span className={styles.askIcon}>{model.mark ?? readerIcon}</span><span className={styles.plainTitle}>Ask the reader about “{query.trim()}”</span><Kbd size="sm" keys="tab" /></>)}
                    </div>
                  )}
                  <div role="listbox" id={listId} aria-label="Results">
                    {grouped.map(({ group, items }) => (
                      <div key={group.id} role="group" aria-labelledby={`${uid}-g-${group.id}`}>
                        <h4 id={`${uid}-g-${group.id}`} className={styles.band} role="presentation">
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
                              <span className={styles.desc}>{r.description}</span>
                              <span className={styles.num} data-show={badge || undefined} aria-hidden="true">{badge ? n : ''}</span>
                              <span className={styles.meta}>{r.meta}</span>
                              {label && <span className={styles.sr}>{label}</span>}
                            </>,
                            { lit: lit !== null && lit === n, row: true },
                          )
                        })}
                      </div>
                    ))}
                  </div>
                  {!results.length && !loading && (
                    <div className={styles.none} role="status">
                      <span className={styles.tray} aria-hidden="true" dangerouslySetInnerHTML={{ __html: emptyTray }} />
                      <p className={styles.noneText}>Nothing in the collection matches “{query.trim()}”.</p>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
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
