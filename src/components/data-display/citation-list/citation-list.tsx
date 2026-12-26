'use client'
import { AnimatePresence, motion } from 'motion/react'
import { AlertCircle, ChevronDown, Globe, SearchX } from 'lucide-react'
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type CSSProperties, type FocusEvent, type MouseEvent, type PointerEvent, type ReactNode } from 'react'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval, useTimeout } from '../../../hooks/use-timers'
import { fade, transitions } from '../../../design-system/motion/presets'
import { duration, easing } from '../../../design-system/tokens/tokens'
import { cx } from '../../../utilities/cx'
import { Button } from '../../actions/button/button'
import { InlineCounter } from '../../kit/kit'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import styles from './citation-list.module.css'

export interface CitationSource {
  /** Stable key. Defaults to the URL. */
  id?: string
  /** Page title as the search result shows it. Clamped to two lines on the card. */
  title: string
  /** Full URL. The host becomes the domain. */
  url: string
  /** Readable site name for the preview and the stack. */
  site?: string
  /** The passage the answer relied on, shown in the hover preview. */
  snippet?: string
  /** Short date label. */
  published?: string
  /** Custom favicon, drawn at 14px on the card. */
  icon?: ReactNode
}
export type Source = CitationSource

export const sampleSources: CitationSource[] = [
  { title: 'Webhook signatures', url: 'https://docs.stripe.com/webhooks/signatures', site: 'Stripe Docs', snippet: 'Stripe signs each event with a timestamp and a hash of the raw request body. Verify the signature against the exact bytes you received.', published: 'Oct 9, 2026' },
  { title: 'Request: text() method', url: 'https://developer.mozilla.org/docs/Web/API/Request/text', site: 'MDN Web Docs', snippet: 'The text() method of the Request interface reads the request body and returns it as a promise that resolves with a string.', published: 'Sep 2, 2026' },
  { title: 'App Router errors', url: 'https://github.com/vercel/next.js/discussions/48886', site: 'GitHub', snippet: 'In a route handler, calling request.json() first consumes the body, so the signature check sees different bytes.', published: 'Aug 21, 2026' },
  { title: 'Signature errors', url: 'https://stackoverflow.com/questions/webhook-signature', site: 'Stack Overflow', snippet: 'No signatures found matching the expected signature usually means the body was parsed or re-encoded before verification.', published: 'Jul 14, 2026' },
  { title: 'Webhook handlers', url: 'https://vercel.com/guides/webhook-handlers', site: 'Vercel', snippet: 'Read the raw body as text in the route handler, verify it, then parse it yourself.', published: 'Jun 3, 2026' },
  { title: 'HMAC', url: 'https://en.wikipedia.org/wiki/HMAC', site: 'Wikipedia', snippet: 'A hash-based message authentication code changes completely when a single byte of the message changes.' },
  { title: 'Receiving events', url: 'https://stripe.com/docs/webhooks/receiving', site: 'Stripe Docs', snippet: 'Return a 2xx response quickly and do the heavy work after acknowledging the event.', published: 'May 18, 2026' },
]

const hostOf = (url: string) => {
  try {
    const host = new URL(url).hostname.replace(/^www\./, '')
    const parts = host.split('.')
    return parts.length > 2 ? parts.slice(-2).join('.') : host
  } catch {
    return url
  }
}
const idOf = (s: CitationSource) => s.id ?? s.url
const tones = ['var(--tone-violet)', 'var(--tone-sky)', 'var(--tone-teal)', 'var(--tone-amber)', 'var(--tone-rose)', 'var(--tone-orchid)']

/** A generic favicon: the first letter of the domain on a tinted tile. */
function Favicon({ source, size = 'sm' }: { source: CitationSource; size?: 'sm' | 'md' }) {
  const host = hostOf(source.url)
  const tone = tones[host.split('').reduce((a, c) => a + c.charCodeAt(0), 0) % tones.length]
  if (source.icon) return <span className={cx(styles.favicon, size === 'md' && styles.faviconMd)} aria-hidden="true">{source.icon}</span>
  return (
    <span className={cx(styles.favicon, styles.letter, size === 'md' && styles.faviconMd)} style={{ '--tone': tone } as CSSProperties} aria-hidden="true">
      {host.charAt(0).toUpperCase()}
    </span>
  )
}

interface Ctx {
  sources: CitationSource[]
  highlighted: number | null
  cite: (n: number) => void
}
const CitationContext = createContext<Ctx | null>(null)

export interface SourceCitationProps {
  /** The 1-based source number. */
  n: number
  /** Extra click handler, for example to scroll the cards into view. */
  onClick?: (event: MouseEvent<HTMLButtonElement>) => void
  /** Class on the chip. */
  className?: string
}
/** An inline [n] chip for the answer text that highlights its source card. */
export function SourceCitation({ n, onClick, className }: SourceCitationProps) {
  const ctx = useContext(CitationContext)
  const source = ctx?.sources[n - 1]
  const label = source ? `Source ${n}: ${source.title}, ${hostOf(source.url)}` : `Source ${n}`
  return (
    <button
      type="button"
      className={cx(styles.cite, className)}
      data-active={ctx?.highlighted === n ? '' : undefined}
      aria-label={label}
      aria-pressed={ctx ? ctx.highlighted === n : undefined}
      onClick={(e) => {
        ctx?.cite(n)
        onClick?.(e)
      }}
    >
      {n}
    </button>
  )
}

/** Animates its height when its content changes. Overflow stays visible at rest so previews can leave the box. */
function Glide({ children, reduced, className }: { children: ReactNode; reduced: boolean; className?: string }) {
  const inner = useRef<HTMLDivElement>(null)
  const [height, setHeight] = useState<number | 'auto'>('auto')
  const [moving, setMoving] = useState(false)
  useEffect(() => {
    const node = inner.current
    if (!node || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => entry && setHeight(entry.contentRect.height))
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  return (
    <motion.div
      className={className}
      initial={false}
      animate={{ height }}
      transition={reduced ? { duration: 0 } : transitions.collapse}
      style={{ overflow: moving ? 'hidden' : 'visible' }}
      onAnimationStart={() => setMoving(true)}
      onAnimationComplete={() => setMoving(false)}
    >
      <div ref={inner}>{children}</div>
    </motion.div>
  )
}

export interface CitationListProps {
  /** The sources in citation order. Leave out for the self-playing demo. */
  sources?: CitationSource[]
  /** Searching shows reserved slots, done shows the count, error keeps what arrived. */
  status?: 'searching' | 'done' | 'error'
  /** How many sources the search will return. Reserves that many slots. */
  total?: number
  /** The search query, shown muted while searching. */
  query?: string
  /** Search time in ms, shown after the count. */
  duration?: number
  /** Cards shown before the rest collapse into the stack. */
  max?: number
  /** Controls whether the stack is open. */
  expanded?: boolean
  /** Opens the stack on first render. */
  defaultExpanded?: boolean
  /** Called when the stack opens or closes. */
  onExpandedChange?: (expanded: boolean) => void
  /** Controlled highlighted source number, 1-based. */
  highlighted?: number | null
  /** Called when a citation is clicked. */
  onHighlightChange?: (n: number | null) => void
  /** Makes cards buttons and calls this instead of navigating. */
  onSourceClick?: (source: CitationSource, n: number) => void
  /** Shows Retry on error and Search again when nothing was found. */
  onRetry?: () => void
  /** Detail shown after "Search failed". */
  error?: string
  /** Hides the status line. */
  hideStatus?: boolean
  /** The answer, rendered between the status line and the cards. */
  children?: ReactNode
  /** Accessible name of the source list. */
  label?: string
  /** Class on the root element. */
  className?: string
}

/** Cited sources under an AI answer: cards stream in while the model searches, overflow collapses into a stack, citations highlight their card. */
export function CitationList(props: CitationListProps) {
  if (props.sources === undefined) return <CitationListSimulation />
  return <SourceCards {...props} sources={props.sources} />
}

function SourceCards({
  sources = [],
  status = 'done',
  total,
  query,
  duration: ms,
  max = 3,
  expanded: expandedProp,
  defaultExpanded = false,
  onExpandedChange,
  highlighted: highlightedProp,
  onHighlightChange,
  onSourceClick,
  onRetry,
  error,
  hideStatus = false,
  children,
  label = 'Sources',
  className,
}: CitationListProps & { sources: CitationSource[] }) {
  const reduced = useReducedMotion()
  const uid = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const later = useTimeout()
  const hover = useTimeout()
  const [openState, setOpenState] = useState(defaultExpanded)
  const expanded = expandedProp ?? openState
  const [hlState, setHl] = useState<number | null>(null)
  const highlighted = highlightedProp !== undefined ? highlightedProp : hlState
  const [preview, setPreview] = useState<{ i: number; x: 'start' | 'end'; y: 'above' | 'below' } | null>(null)

  const setExpanded = useCallback(
    (next: boolean) => {
      if (expandedProp === undefined) setOpenState(next)
      onExpandedChange?.(next)
    },
    [expandedProp, onExpandedChange],
  )
  const cite = useCallback(
    (n: number) => {
      if (n > max && !expanded) setExpanded(true)
      onHighlightChange?.(n)
      if (highlightedProp === undefined) {
        setHl(n)
        later(() => setHl(null), 2600)
      }
    },
    [max, expanded, setExpanded, onHighlightChange, highlightedProp, later],
  )

  const searching = status === 'searching'
  const stacked = !expanded && !searching && sources.length > max
  const visible = stacked ? sources.slice(0, max) : sources
  const hidden = stacked ? sources.slice(max) : []
  const slots = searching && total ? Math.max(0, total - sources.length) : 0
  const count = sources.length
  const announcement = searching ? `Searching${query ? ` for ${query}` : ''}` : status === 'error' ? 'Search failed' : count ? `${count} ${count === 1 ? 'source' : 'sources'} found` : 'No sources found'

  const show = (i: number, el: HTMLElement) => {
    const root = rootRef.current?.getBoundingClientRect()
    const rect = el.getBoundingClientRect()
    const x = root && rect.left + rect.width / 2 > root.left + root.width / 2 ? 'end' : 'start'
    const y = rect.top < 200 ? 'below' : 'above'
    const open = () => setPreview({ i, x, y })
    if (preview) {
      hover(() => undefined, 0)
      open()
    } else hover(open, 320)
  }
  const hide = () => hover(() => setPreview(null), 100)

  const statusIcon = searching ? <span className={styles.spin} aria-hidden="true" /> : status === 'error' ? <AlertCircle size={16} aria-hidden="true" /> : count ? <Globe size={16} aria-hidden="true" /> : <SearchX size={16} aria-hidden="true" />
  const statusText = searching ? (
    <>
      <span className={styles.searching}>Searching</span>
      {total ? <span className={styles.muted}> <InlineCounter value={count} label="Found" /> of {total}</span> : null}
      {query ? <span className={styles.muted}> {query}</span> : null}
    </>
  ) : status === 'error' ? (
    <>
      Search failed{error ? <span className={styles.muted}> {error}</span> : null}
    </>
  ) : count ? (
    <>
      <InlineCounter value={count} /> {count === 1 ? 'source' : 'sources'}
      {ms !== undefined ? <span className={styles.muted}> &middot; {(ms / 1000).toFixed(1)}s</span> : null}
    </>
  ) : (
    <>
      No sources found{query ? <span className={styles.muted}> {query}</span> : null}
    </>
  )

  return (
    <CitationContext.Provider value={{ sources, highlighted, cite }}>
      <div ref={rootRef} className={cx(styles.root, className)} onKeyDown={(e) => e.key === 'Escape' && setPreview(null)}>
        {!hideStatus && (
          <div className={styles.status}>
            <span className={styles.statusMain} data-state={status}>
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span key={`${status}-${count ? 'n' : '0'}`} className={styles.statusIcon} {...(reduced ? {} : fade)}>{statusIcon}</motion.span>
              </AnimatePresence>
              <span className={styles.statusText}>{statusText}</span>
              {(status === 'error' || (status === 'done' && !count)) && onRetry && (
                <Button size="sm" variant="ghost" onClick={onRetry}>{status === 'error' ? 'Retry' : 'Search again'}</Button>
              )}
            </span>
            {sources.length > max && !searching && (
              <button type="button" className={styles.toggle} aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
                <span>{expanded ? 'Show less' : `Show all ${sources.length}`}</span>
                <ChevronDown size={14} aria-hidden="true" className={styles.chevron} data-open={expanded || undefined} />
              </button>
            )}
          </div>
        )}
        <p className={styles.srOnly} role="status" aria-live="polite">{announcement}</p>

        {children && <Glide reduced={reduced} className={styles.answer}>{children}</Glide>}

        {(sources.length > 0 || slots > 0) && (
          <Glide reduced={reduced}>
            <ol className={styles.grid} aria-label={label} aria-busy={searching || undefined} style={{ ['--cols' as string]: max + 1 }}>
              <AnimatePresence initial={false} mode="popLayout">
                {visible.map((s, i) => {
                  const n = i + 1
                  const tipId = `${uid}-tip-${n}`
                  const open = preview?.i === i
                  const inner = (
                    <>
                      <span className={styles.cardTop}>
                        <Favicon source={s} />
                        <span className={styles.domain}>{hostOf(s.url)}</span>
                        <span className={styles.num} data-active={highlighted === n ? '' : undefined}>{n}</span>
                      </span>
                      <span className={styles.cardTitle}>{s.title}</span>
                      {!onSourceClick && <span className={styles.srOnly}>, opens in a new tab</span>}
                    </>
                  )
                  const aria = { 'aria-describedby': open ? tipId : undefined }
                  const handlers = {
                    onPointerEnter: (e: PointerEvent<HTMLElement>) => e.pointerType !== 'touch' && show(i, e.currentTarget),
                    onPointerLeave: hide,
                    onFocus: (e: FocusEvent<HTMLElement>) => show(i, e.currentTarget),
                    onBlur: hide,
                  }
                  return (
                    <motion.li key={idOf(s)} className={styles.cell} initial={reduced ? false : { opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: duration.exit, ease: easing.exit } }} transition={transitions.enter}>
                      {onSourceClick ? (
                        <button type="button" className={styles.card} data-active={highlighted === n ? '' : undefined} {...aria} {...handlers} onClick={() => onSourceClick(s, n)}>{inner}</button>
                      ) : (
                        <a className={styles.card} data-active={highlighted === n ? '' : undefined} href={s.url} target="_blank" rel="noreferrer noopener" {...aria} {...handlers}>{inner}</a>
                      )}
                      <AnimatePresence>
                        {open && preview && (
                          <motion.div id={tipId} role="tooltip" className={styles.preview} data-x={preview.x} data-y={preview.y} initial={reduced ? false : { opacity: 0, y: 4, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0 }} transition={transitions.enter}>
                            <span className={styles.previewHead}><Favicon source={s} size="md" />{s.site ?? hostOf(s.url)}</span>
                            <span className={styles.previewTitle}>{s.title}</span>
                            {s.snippet && <span className={styles.snippet}>{s.snippet}</span>}
                            {s.published && <span className={styles.muted}>{s.published}</span>}
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </motion.li>
                  )
                })}
                {stacked && (
                  <motion.li key="stack" className={styles.cell} initial={reduced ? false : { opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: duration.exit, ease: easing.exit } }} transition={transitions.enter}>
                    <button type="button" className={styles.card} aria-expanded={false} onClick={() => setExpanded(true)}>
                      <span className={styles.stackMarks} aria-hidden="true">
                        {hidden.slice(0, 3).map((s) => <Favicon key={idOf(s)} source={s} />)}
                      </span>
                      <span className={styles.cardTitle}>+{hidden.length} more<span className={styles.srOnly}> sources</span></span>
                      <span className={cx(styles.muted, styles.stackNames)}>{hidden.map((s) => s.site ?? hostOf(s.url)).join(', ')}</span>
                    </button>
                  </motion.li>
                )}
                {Array.from({ length: slots }, (_, k) => (
                  <motion.li key={`slot-${count + k}`} className={styles.cell} aria-hidden="true" initial={false} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: duration.exit } }}>
                    <span className={cx(styles.card, styles.skeleton)}>
                      <span className={styles.bone} style={{ width: '60%' }} />
                      <span className={styles.bone} style={{ width: '85%' }} />
                    </span>
                  </motion.li>
                ))}
              </AnimatePresence>
            </ol>
          </Glide>
        )}
      </div>
    </CitationContext.Provider>
  )
}

export interface CitationListSimulationProps {
  /** Live searches and tours two citations, error fails after two sources, empty finds nothing. */
  scenario?: 'live' | 'error' | 'empty'
  /** Plays the search from the start. When false the live scenario opens on its settled state. */
  stream?: boolean
  /** Class on the demo panel. */
  className?: string
}

const question = 'Why does my Stripe webhook fail signature verification in a Next.js route handler?'
const queryText = 'stripe webhook signature verification'

/** The self-playing demo: a simulated search with a cited answer. */
export function CitationListSimulation({ scenario = 'live', stream = false, className }: CitationListSimulationProps) {
  const settled = scenario === 'live' && !stream
  const [run, setRun] = useState(0)
  const [sources, setSources] = useState<CitationSource[]>(settled ? sampleSources : [])
  const [status, setStatus] = useState<'searching' | 'done' | 'error'>(settled ? 'done' : 'searching')
  const [sentences, setSentences] = useState(settled ? 2 : 0)
  const [expanded, setExpanded] = useState(false)
  const [highlighted, setHighlighted] = useState<number | null>(settled ? 2 : null)
  const [touched, setTouched] = useState(false)
  const [phase, setPhase] = useState(0)
  const [visible, setVisible] = useState(true)
  const root = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const node = root.current
    if (!node || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([entry]) => entry && setVisible(entry.isIntersecting))
    io.observe(node)
    return () => io.disconnect()
  }, [])

  useEffect(() => {
    if (settled && run === 0) return
    const timers: number[] = []
    const at = (ms: number, fn: () => void) => timers.push(window.setTimeout(fn, ms))
    setSources([])
    setStatus('searching')
    setSentences(0)
    setExpanded(false)
    setHighlighted(null)
    setTouched(false)
    setPhase(0)
    const count = scenario === 'live' ? sampleSources.length : scenario === 'error' ? 2 : 0
    for (let i = 1; i <= count; i += 1) at(500 + i * 320, () => setSources(sampleSources.slice(0, i)))
    const end = 500 + count * 320 + 400
    if (scenario === 'live') {
      at(end, () => setStatus('done'))
      at(end + 400, () => setSentences(1))
      at(end + 1100, () => {
        setSentences(2)
        setHighlighted(2)
      })
    } else if (scenario === 'error') at(end, () => setStatus('error'))
    else at(1400, () => setStatus('done'))
    return () => timers.forEach((id) => window.clearTimeout(id))
  }, [scenario, run, settled])

  // Tour two citations until someone interacts.
  const touring = scenario === 'live' && status === 'done' && sentences === 2 && !touched && visible
  useInterval(() => {
    const next = phase + 1
    setPhase(next)
    if (next % 2 === 1) {
      setHighlighted(6)
      setExpanded(true)
    } else {
      setHighlighted(2)
      setExpanded(false)
    }
  }, touring ? 3400 : null)

  const done = status === 'done' && scenario === 'live'
  return (
    <div
      ref={root}
      className={cx(styles.panel, className)}
      onPointerDown={() => setTouched(true)}
      onKeyDown={() => setTouched(true)}
    >
      <p className={styles.question}>{question}</p>
      <SourceCards
        sources={sources}
        status={status}
        total={scenario === 'live' ? sampleSources.length : undefined}
        query={queryText}
        duration={1600}
        error="The search provider timed out after 8s."
        expanded={expanded}
        onExpandedChange={(v) => {
          setExpanded(v)
          setTouched(true)
        }}
        highlighted={highlighted}
        onHighlightChange={(n) => {
          setHighlighted(n)
          setTouched(true)
        }}
        onSourceClick={() => undefined}
        onRetry={() => setRun((r) => r + 1)}
      >
        {done && sentences > 0 && (
          <AnimatePresence initial={false}>
            <motion.p key="answer" className={styles.answerText} {...fade}>
              Use <code>request.text()</code> to read the body before parsing JSON. <SourceCitation n={2} />
              {sentences > 1 && (
                <motion.span initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={transitions.enter}>
                  {' '}Changing a single byte can invalidate the signature. <SourceCitation n={6} />
                </motion.span>
              )}
            </motion.p>
          </AnimatePresence>
        )}
      </SourceCards>
      <p className={styles.caption}>Simulated search</p>
    </div>
  )
}

/** The preview: the simulation with a switch between the live, failed and empty scenarios. */
export function CitationListDemo() {
  const [scenario, setScenario] = useState<'live' | 'error' | 'empty'>('live')
  const [touched, setTouched] = useState(false)
  return (
    <div className={styles.demo}>
      <SegmentedControl
        label="Scenario"
        value={scenario}
        onValueChange={(v) => {
          setTouched(true)
          setScenario(v as 'live' | 'error' | 'empty')
        }}
        options={[{ value: 'live', label: 'Live' }, { value: 'error', label: 'Failed' }, { value: 'empty', label: 'No results' }]}
      />
      <CitationListSimulation scenario={scenario} stream={touched} />
    </div>
  )
}
