'use client'
import { AnimatePresence, motion } from 'motion/react'
import { AlertCircle, ChevronDown, Globe, SearchX } from 'lucide-react'
import { createContext, useCallback, useContext, useEffect, useId, useState, type FocusEvent, type MouseEvent, type PointerEvent, type ReactNode } from 'react'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useTimeout } from '../../../hooks/use-timers'
import { fade, transitions } from '../../../design-system/motion/presets'
import { iconSize, duration, easing } from '../../../design-system/tokens/tokens'
import { cx } from '../../../utilities/cx'
import { Button } from '../../actions/button/button'
import { InlineCounter } from '../../kit/kit'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import styles from './citation-list.module.css'

export interface CitationSource {
  /** Stable key. Defaults to the URL. */
  id?: string
  /** Page title. Clamped to two lines on the card. */
  title: string
  /** Full URL. The host becomes the domain. */
  url: string
  /** Readable site name for the hover preview. */
  site?: string
  /** The passage the answer relied on, shown in the hover preview. */
  snippet?: string
  /** Short date label. */
  published?: string
  /** Custom icon, drawn in place of the initial. */
  icon?: ReactNode
}
export type Source = CitationSource

export const sampleSources: CitationSource[] = [
  { title: 'Reading the raw request body', url: 'https://reference.runtime.example/request-body', site: 'Runtime Reference', snippet: 'Calling text() returns the body as it arrived. Parsing and re-serialising JSON can change spacing and key order.', published: '2 Sep 2026' },
  { title: 'Verifying webhook signatures', url: 'https://docs.payline.example/webhooks/signatures', site: 'Payline Docs', snippet: 'Compute an HMAC of the raw request body with your endpoint secret and compare it with the signature header.', published: '18 Sep 2026' },
  { title: 'Rotating endpoint secrets', url: 'https://docs.payline.example/webhooks/secrets', site: 'Payline Docs', snippet: 'Each endpoint has its own secret. Test and live endpoints never share one.', published: '18 Sep 2026' },
  { title: 'Signature errors after moving to route handlers', url: 'https://forum.stackline.example/questions/4821', site: 'Stackline Forum', snippet: 'The old body parser setting no longer applies. Read the text first, verify it, then parse.', published: '27 Aug 2026' },
  { title: 'Webhook handlers and body parsing', url: 'https://framework.example/guides/webhooks', site: 'Framework Guides', snippet: 'Route handlers receive a standard Request, so nothing consumes the body before your code does.', published: '14 Jul 2026' },
  { title: 'Keyed hashing for message authentication', url: 'https://encyclopedia.example/hmac', site: 'Encyclopedia', snippet: 'A change of one byte in the message produces a completely different code.', published: '12 Oct 2026' },
  { title: 'Rejecting replayed events', url: 'https://notes.security.example/replay', site: 'Security Notes', snippet: 'Check the signed timestamp and refuse events older than five minutes.' },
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

const tones = ['var(--tone-teal)', 'var(--tone-violet)', 'var(--tone-amber)', 'var(--tone-sky)']
/** The site's initial on a tinted tile, so each domain keeps one colour. Pass `icon` for a real mark. */
function Favicon({ source }: { source: CitationSource }) {
  const host = hostOf(source.url)
  const tone = tones[host.split('').reduce((a, c) => a + c.charCodeAt(0), 0) % tones.length]
  return <span className={styles.favicon} style={source.icon ? undefined : { color: tone }} aria-hidden="true">{source.icon ?? (source.site ?? host).charAt(0).toUpperCase()}</span>
}
const PREVIEW_WIDTH = 320

interface Ctx {
  sources: CitationSource[]
  highlighted: number | null
  cite: (n: number) => void
}
const CitationContext = createContext<Ctx | null>(null)

export interface SourceCitationProps {
  /** The 1-based source number. */
  n: number
  /** Extra click handler, for example to scroll the sources into view. */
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

export interface CitationListProps {
  /** The sources in citation order. Leave out for the self-playing demo. */
  sources?: CitationSource[]
  /** Looking shows reserved rows, done shows the count, error keeps what arrived. */
  status?: 'searching' | 'done' | 'error'
  /** How many sources the search will return. Placeholders are reserved for them. */
  total?: number
  /** The search query, shown while searching. */
  query?: string
  /** Search time in ms, shown after the count. */
  duration?: number
  /** Cards shown before the rest fold into one stack. */
  max?: number
  /** Controls whether the folded cards are open. */
  expanded?: boolean
  /** Opens the folded cards on first render. */
  defaultExpanded?: boolean
  /** Called when the folded cards open or close. */
  onExpandedChange?: (expanded: boolean) => void
  /** Controlled highlighted source number, 1-based. */
  highlighted?: number | null
  /** Called when a citation is clicked. */
  onHighlightChange?: (n: number | null) => void
  /** Makes cards buttons and calls this instead of navigating. */
  onSourceClick?: (source: CitationSource, n: number) => void
  /** Shows Try again on error and Search again when nothing was found. */
  onRetry?: () => void
  /** Detail shown after "Search failed". */
  error?: string
  /** Hides the status line. */
  hideStatus?: boolean
  /** The answer, rendered above the source cards. */
  children?: ReactNode
  /** Accessible name of the source list. */
  label?: string
  /** Class on the root element. */
  className?: string
}

/** Sources cited under an answer: cards arrive while the search runs, the overflow folds into a stack, hovering lifts a preview with the passage, and an inline citation highlights its card. */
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
  const later = useTimeout()
  const hover = useTimeout()
  const [openState, setOpenState] = useState(defaultExpanded)
  const expanded = expandedProp ?? openState
  const [hlState, setHl] = useState<number | null>(null)
  const highlighted = highlightedProp !== undefined ? highlightedProp : hlState
  const [preview, setPreview] = useState<{ i: number; x: number; y: number; width: number } | null>(null)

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
  const folded = !expanded && !searching && sources.length > max
  const visible = folded ? sources.slice(0, max) : sources
  const hidden = folded ? sources.slice(max) : []
  const slots = searching && total ? Math.max(0, total - sources.length) : 0
  const count = sources.length
  // Cards glide only when the sources themselves change. Expanding must not slide them over the ones fading in.
  const order = sources.map(idOf).join()
  const announcement = searching ? `Searching${query ? ` for ${query}` : ''}` : status === 'error' ? 'Search failed' : count ? `${count} ${count === 1 ? 'source' : 'sources'} found` : 'No sources found'
  const noteSource = preview !== null ? sources[preview.i] : undefined

  const show = (i: number, el: HTMLElement) => {
    const grid = el.closest<HTMLElement>('[data-grid]')
    const card = el.parentElement
    if (!grid || !card) return
    const width = Math.min(PREVIEW_WIDTH, grid.clientWidth)
    const next = { i, width, x: Math.max(0, Math.min(grid.clientWidth - width, card.offsetLeft + card.offsetWidth / 2 - width / 2)), y: card.offsetTop }
    if (preview !== null) {
      hover(() => undefined, 0)
      setPreview(next)
    } else hover(() => setPreview(next), 240)
  }
  const hide = () => hover(() => setPreview(null), 100)

  const rise = reduced ? false : { opacity: 0, y: 6, scale: 0.97 }
  const settle = { opacity: 1, y: 0, scale: 1 }
  const leave = { opacity: 0, transition: { duration: duration.exit, ease: easing.exit } }
  const noteId = `${uid}-note`

  return (
    <CitationContext.Provider value={{ sources, highlighted, cite }}>
      <div data-house="" className={cx(styles.root, className)} onKeyDown={(e) => e.key === 'Escape' && setPreview(null)}>
        {!hideStatus && (
          <div className={styles.head}>
            <span className={styles.status} data-state={status}>
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span key={`${status}-${count ? 'n' : '0'}`} className={styles.statusIcon} {...(reduced ? {} : fade)}>
                  {searching ? <span className={styles.spin} aria-hidden="true" /> : status === 'error' ? <AlertCircle size={iconSize.md} aria-hidden="true" /> : count ? <Globe size={iconSize.md} aria-hidden="true" /> : <SearchX size={iconSize.md} aria-hidden="true" />}
                </motion.span>
              </AnimatePresence>
              <span className={styles.statusText}>
                {searching ? (
                  <>
                    Searching
                    {total ? <> <InlineCounter value={count} label="Found" /> of {total}</> : null}
                    {query ? <span className={styles.muted}> {query}</span> : null}
                  </>
                ) : status === 'error' ? (
                  <>Search failed{error ? <span className={styles.muted}>. {error}</span> : null}</>
                ) : count ? (
                  <>
                    <InlineCounter value={count} label="Found" /> {count === 1 ? 'source' : 'sources'}
                    {ms !== undefined ? <span className={styles.muted}> in {(ms / 1000).toFixed(1)}s</span> : null}
                  </>
                ) : (
                  <>No sources found{query ? <span className={styles.muted}> for {query}</span> : null}</>
                )}
              </span>
            </span>
            {(status === 'error' || (status === 'done' && !count)) && onRetry && (
              <Button size="sm" variant="secondary" onClick={onRetry}>{status === 'error' ? 'Try again' : 'Search again'}</Button>
            )}
            {sources.length > max && !searching && expanded && (
              <Button size="sm" variant="ghost" aria-expanded={expanded} onClick={() => setExpanded(false)}>Show fewer<ChevronDown size={iconSize.sm} aria-hidden="true" className={styles.up} /></Button>
            )}
          </div>
        )}
        <p className={styles.srOnly} role="status" aria-live="polite">{announcement}</p>

        {children && <div className={styles.answer}>{children}</div>}

        {(sources.length > 0 || slots > 0) && (
          <div className={styles.gridBox} data-grid="">
            <ol className={styles.grid} aria-label={label} aria-busy={searching || undefined}>
              <AnimatePresence initial={false} mode="popLayout">
                {visible.map((s, i) => {
                  const n = i + 1
                  const open = preview?.i === i
                  const inner = (
                    <>
                      <span className={styles.byline}>
                        <Favicon source={s} />
                        <span className={styles.domain}>{hostOf(s.url)}</span>
                        <span className={styles.num}>{n}</span>
                      </span>
                      <span className={styles.cardTitle}>{s.title}</span>
                      {!onSourceClick && <span className={styles.srOnly}>, opens in a new tab</span>}
                    </>
                  )
                  const handlers = {
                    'aria-describedby': open && noteSource ? noteId : undefined,
                    onPointerEnter: (e: PointerEvent<HTMLElement>) => e.pointerType !== 'touch' && show(i, e.currentTarget),
                    onPointerLeave: hide,
                    onFocus: (e: FocusEvent<HTMLElement>) => show(i, e.currentTarget),
                    onBlur: hide,
                  }
                  return (
                    <motion.li key={idOf(s)} layout={reduced ? false : 'position'} layoutDependency={order} className={styles.cell} initial={rise} animate={settle} exit={leave} transition={transitions.enter}>
                      {onSourceClick ? (
                        <button type="button" className={styles.card} data-active={highlighted === n ? '' : undefined} {...handlers} onClick={() => onSourceClick(s, n)}>{inner}</button>
                      ) : (
                        <a className={styles.card} data-active={highlighted === n ? '' : undefined} href={s.url} target="_blank" rel="noreferrer noopener" {...handlers}>{inner}</a>
                      )}
                    </motion.li>
                  )
                })}
                {folded && (
                  <motion.li key="fold" layout={reduced ? false : 'position'} layoutDependency={order} className={styles.cell} initial={rise} animate={settle} exit={{ opacity: 0, transition: { duration: 0 } }} transition={transitions.enter}>
                    <button type="button" className={cx(styles.card, styles.fold)} aria-expanded={false} onClick={() => setExpanded(true)}>
                      <span className={styles.stack} aria-hidden="true">
                        {hidden.slice(0, 4).map((s) => <Favicon key={idOf(s)} source={s} />)}
                      </span>
                      <span className={styles.more}>{hidden.length} more<span className={styles.srOnly}> sources</span></span>
                    </button>
                  </motion.li>
                )}
                {Array.from({ length: slots }, (_, k) => (
                  <motion.li key={`slot-${count + k}`} className={styles.cell} aria-hidden="true" initial={false} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: duration.exit } }}>
                    <span className={cx(styles.card, styles.skeleton)}>
                      <span className={styles.bone} />
                      <span className={styles.bone} />
                    </span>
                  </motion.li>
                ))}
              </AnimatePresence>
            </ol>
            <AnimatePresence>
              {preview && noteSource && (
                <motion.div key="preview" className={styles.anchor} style={{ width: preview.width }} initial={reduced ? { x: preview.x, y: preview.y, opacity: 0 } : { x: preview.x, y: preview.y + 6, opacity: 0 }} animate={{ x: preview.x, y: preview.y, opacity: 1 }} exit={{ opacity: 0, transition: transitions.exit }} transition={reduced ? transitions.instant : { ...transitions.glide, opacity: transitions.instant }}>
                  <span id={noteId} role="tooltip" className={styles.preview}>
                    <span className={styles.previewHead}><Favicon source={noteSource} />{noteSource.site ?? hostOf(noteSource.url)}{noteSource.published && <span className={styles.date}>{noteSource.published}</span>}</span>
                    <span className={styles.previewTitle}>{noteSource.title}</span>
                    {noteSource.snippet && <span className={styles.snippet}>{noteSource.snippet}</span>}
                    <span className={styles.url}>{noteSource.url.replace(/^https?:\/\//, '')}</span>
                  </span>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}
      </div>
    </CitationContext.Provider>
  )
}
export interface CitationListSimulationProps {
  /** Live looks up and tours two citations, error fails after two sources, empty finds nothing. */
  scenario?: 'live' | 'error' | 'empty'
  /** Plays the lookup from the start. When false the live scenario opens on its settled state. */
  stream?: boolean
  /** Class on the demo panel. */
  className?: string
}

const question = 'Why does my webhook signature check fail?'
const queryText = 'webhook signature raw body'

/** The self-playing demo: a simulated search with a cited answer. */
export function CitationListSimulation({ scenario = 'live', stream = false, className }: CitationListSimulationProps) {
  const settled = scenario === 'live' && !stream
  const [run, setRun] = useState(0)
  const [sources, setSources] = useState<CitationSource[]>(settled ? sampleSources : [])
  const [status, setStatus] = useState<'searching' | 'done' | 'error'>(settled ? 'done' : 'searching')
  const [sentences, setSentences] = useState(settled ? 2 : 0)
  const [expanded, setExpanded] = useState(false)
  const [highlighted, setHighlighted] = useState<number | null>(null)

  useEffect(() => {
    if (settled && run === 0) return
    const timers: number[] = []
    const at = (wait: number, fn: () => void) => timers.push(window.setTimeout(fn, wait))
    setSources([])
    setStatus('searching')
    setSentences(0)
    setExpanded(false)
    setHighlighted(null)
    const count = scenario === 'live' ? sampleSources.length : scenario === 'error' ? 2 : 0
    for (let i = 1; i <= count; i += 1) at(400 + i * 260, () => setSources(sampleSources.slice(0, i)))
    const end = 400 + count * 260 + 400
    if (scenario === 'live') {
      at(end, () => setStatus('done'))
      at(end + 300, () => setSentences(1))
      at(end + 900, () => setSentences(2))
    } else if (scenario === 'error') at(end, () => setStatus('error'))
    else at(1400, () => setStatus('done'))
    return () => timers.forEach((id) => window.clearTimeout(id))
  }, [scenario, run, settled])

  return (
    <div data-house="" className={cx(styles.panel, className)}>
      <p className={styles.question}>{question}</p>
      <SourceCards
        className={styles.flush}
        sources={sources}
        status={status}
        total={scenario === 'live' ? sampleSources.length : undefined}
        duration={1600}
        query={scenario === 'live' ? undefined : queryText}
        error="The search service did not reply."
        expanded={expanded}
        onExpandedChange={setExpanded}
        highlighted={highlighted}
        onHighlightChange={setHighlighted}
        onSourceClick={() => undefined}
        onRetry={() => setRun((r) => r + 1)}
      >
        {scenario === 'live' && sentences > 0 && (
          <motion.p className={styles.answerText} {...fade}>
            Read the raw body with <code>request.text()</code> before parsing JSON<SourceCitation n={1} />. A change of one byte breaks the signature<SourceCitation n={2} />.
            {sentences > 1 && (
              <motion.span initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={transitions.enter}>
                {' '}A secret copied from another endpoint fails the same way<SourceCitation n={3} />.
              </motion.span>
            )}
          </motion.p>
        )}
      </SourceCards>
    </div>
  )
}

/** The preview: the simulation, large, with one switch between the live, failed and empty searches. */
export function CitationListDemo() {
  const [scenario, setScenario] = useState<'live' | 'error' | 'empty'>('live')
  const [touched, setTouched] = useState(false)
  return (
    <div className={styles.demo}>
      <CitationListSimulation key={`${scenario}-${touched}`} scenario={scenario} stream={touched} />
      <SegmentedControl
        label="Scenario"
        value={scenario}
        onValueChange={(v) => {
          setTouched(true)
          setScenario(v as 'live' | 'error' | 'empty')
        }}
        options={[{ value: 'live', label: 'Live' }, { value: 'error', label: 'Failed' }, { value: 'empty', label: 'No results' }]}
      />
      <p className={styles.demoNote}>Simulated search with sample sources.</p>
    </div>
  )
}
