'use client'
import { AnimatePresence, motion } from 'motion/react'
import { AlertCircle, ChevronDown, Globe, SearchX } from 'lucide-react'
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent, type ReactNode } from 'react'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval, useTimeout } from '../../../hooks/use-timers'
import { fade, transitions } from '../../../design-system/motion/presets'
import { iconSize, duration, easing } from '../../../design-system/tokens/tokens'
import { cx } from '../../../utilities/cx'
import { Button } from '../../actions/button/button'
import { InlineCounter } from '../../kit/kit'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { sourceGlyphs } from './citation-list-art'
import styles from './citation-list.module.css'

export interface CitationSource {
  /** Stable key. Defaults to the URL. */
  id?: string
  /** Page title as the notice or page shows it. Clamped to two lines in the ledger. */
  title: string
  /** Full URL. The host becomes the domain. */
  url: string
  /** Readable site name for the note under the list and the folded rows. */
  site?: string
  /** The passage the answer relied on, shown in the note under the list. */
  snippet?: string
  /** Short date label. */
  published?: string
  /** Custom icon, drawn at 16px on the row. */
  icon?: ReactNode
}
export type Source = CitationSource

export const sampleSources: CitationSource[] = [
  { title: 'Opening hours this season', url: 'https://tidewater-baths.example/hours', site: 'Tidewater Baths', snippet: 'The main pool opens at 06:30 on weekdays. The sauna suite opens at 10:00 and closes at 21:30, with the last entry at 21:00.', published: '3 Oct 2026' },
  { title: 'Sauna rules for young visitors', url: 'https://tidewater-baths.example/sauna/young-visitors', site: 'Tidewater Baths', snippet: 'Visitors under sixteen may use the sauna only with an adult in the same cabin. Under twelves are asked to stay for ten minutes at a time.', published: '3 Oct 2026' },
  { title: 'Family swim sessions', url: 'https://tidewater-baths.example/family-swim', site: 'Tidewater Baths', snippet: 'Family sessions run on Saturday and Sunday afternoons. The lane rope is lifted and the shallow end stays open.', published: '12 Sep 2026' },
  { title: 'Lockers, wristbands and lost keys', url: 'https://tidewater-baths.example/lockers', site: 'Tidewater Baths', snippet: 'Your wristband opens one locker. If the band is lost, the front desk can issue a spare for a small fee.', published: '28 Aug 2026' },
  { title: 'Cooling down after a hot session', url: 'https://harbour-health.example/cool-down', site: 'Harbour Health Notes', snippet: 'Leave the cabin when you feel dizzy, rinse with lukewarm water, and rest for ten minutes before the next round.', published: '14 Jul 2026' },
  { title: 'Sunday evening adult sauna hours', url: 'https://tidewater-baths.example/sauna/sunday-evening', site: 'Tidewater Baths', snippet: 'From 18:00 on Sundays the sauna suite is for visitors aged sixteen and over. Younger visitors are welcome until 17:45.', published: '3 Oct 2026' },
  { title: 'Public pool safety code', url: 'https://marlow-council.example/pools/safety-code', site: 'Marlow Council', snippet: 'Operators set a minimum age for heated rooms and post it at the entrance. Staff may ask for proof of age.' },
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

/** A small drawn glyph, chosen from the domain so each site keeps its picture. */
function Favicon({ source, size = 'sm' }: { source: CitationSource; size?: 'sm' | 'md' }) {
  const host = hostOf(source.url)
  const glyph = sourceGlyphs[host.split('').reduce((a, c) => a + c.charCodeAt(0), 0) % sourceGlyphs.length]
  if (source.icon) return <span className={cx(styles.favicon, size === 'md' && styles.faviconMd)} aria-hidden="true">{source.icon}</span>
  return (
    <span className={cx(styles.favicon, size === 'md' && styles.faviconMd)} aria-hidden="true">
      <svg className={styles.glyph} viewBox="0 0 16 16" style={{ '--tone': glyph.tone } as CSSProperties}>
        {glyph.paths.map((d) => <path key={d} d={d} />)}
      </svg>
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
  /** Extra click handler, for example to scroll the ledger into view. */
  onClick?: (event: MouseEvent<HTMLButtonElement>) => void
  /** Class on the chip. */
  className?: string
}
/** An inline [n] chip for the answer text that marks its row in the ledger. */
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

/** Animates its height when its content changes. Overflow stays visible at rest. */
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
  /** Looking shows reserved rows, done shows the count, error keeps what arrived. */
  status?: 'searching' | 'done' | 'error'
  /** How many sources the lookup will return. Reserves that many rows. */
  total?: number
  /** The lookup query, shown muted while looking. */
  query?: string
  /** Lookup time in ms, shown after the count. */
  duration?: number
  /** Rows shown before the rest fold into one line. */
  max?: number
  /** Controls whether the folded rows are open. */
  expanded?: boolean
  /** Opens the folded rows on first render. */
  defaultExpanded?: boolean
  /** Called when the folded rows open or close. */
  onExpandedChange?: (expanded: boolean) => void
  /** Controlled highlighted source number, 1-based. */
  highlighted?: number | null
  /** Called when a citation is clicked. */
  onHighlightChange?: (n: number | null) => void
  /** Makes rows buttons and calls this instead of navigating. */
  onSourceClick?: (source: CitationSource, n: number) => void
  /** Shows Try again on error and Look again when nothing was found. */
  onRetry?: () => void
  /** Detail shown after "Lookup failed". */
  error?: string
  /** Hides the header band. */
  hideStatus?: boolean
  /** The answer, rendered beside the ledger when there is room and above it when there is not. */
  children?: ReactNode
  /** Accessible name of the notice list. */
  label?: string
  /** Class on the root element. */
  className?: string
}

/** Sources cited under an answer, kept as a numbered ledger: rows arrive while the lookup runs, extra rows fold into one line, a citation marks its row. */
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
  label = 'Cited notices',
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
  const [preview, setPreview] = useState<number | null>(null)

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
  const announcement = searching ? `Looking${query ? ` for ${query}` : ''}` : status === 'error' ? 'Lookup failed' : count ? `${count} ${count === 1 ? 'notice' : 'notices'} matched` : 'Nothing found'
  const noteSource = preview !== null ? sources[preview] : undefined

  const show = (i: number) => {
    if (preview !== null) {
      hover(() => undefined, 0)
      setPreview(i)
    } else hover(() => setPreview(i), 320)
  }
  const hide = () => hover(() => setPreview(null), 100)

  const statusIcon = searching ? <span className={styles.spin} aria-hidden="true" /> : status === 'error' ? <AlertCircle size={iconSize.md} aria-hidden="true" /> : count ? <Globe size={iconSize.md} aria-hidden="true" /> : <SearchX size={iconSize.md} aria-hidden="true" />
  const statusText = searching ? (
    <>
      <span className={styles.searching}>Looking</span>
      {total ? <span className={styles.muted}> <InlineCounter value={count} label="Found" /> of {total}</span> : null}
      {query ? <span className={styles.muted}> {query}</span> : null}
    </>
  ) : status === 'error' ? (
    <>
      Lookup failed{error ? <span className={styles.muted}> {error}</span> : null}
    </>
  ) : count ? (
    <>
      <InlineCounter value={count} /> {count === 1 ? 'source' : 'sources'}
      {ms !== undefined ? <span className={styles.muted}> &middot; {(ms / 1000).toFixed(1)} s</span> : null}
    </>
  ) : (
    <>
      Nothing found{query ? <span className={styles.muted}> {query}</span> : null}
    </>
  )

  const rise = reduced ? false : { opacity: 0, y: 4 }
  const leave = { opacity: 0, transition: { duration: duration.exit, ease: easing.exit } }

  return (
    <CitationContext.Provider value={{ sources, highlighted, cite }}>
      <div data-house="" className={cx(styles.root, className)} onKeyDown={(e) => e.key === 'Escape' && setPreview(null)}>
        {!hideStatus && (
          <div className={styles.head}>
            <span className={styles.statusMain} data-state={status}>
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span key={`${status}-${count ? 'n' : '0'}`} className={styles.statusIcon} {...(reduced ? {} : fade)}>{statusIcon}</motion.span>
              </AnimatePresence>
              <span className={styles.statusText}>{statusText}</span>
              {(status === 'error' || (status === 'done' && !count)) && onRetry && (
                <Button size="sm" variant="ghost" onClick={onRetry}>{status === 'error' ? 'Try again' : 'Look again'}</Button>
              )}
            </span>
            {sources.length > max && !searching && (
              <button type="button" className={styles.toggle} aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
                <span>{expanded ? 'Show fewer' : `Show all ${sources.length}`}</span>
                <ChevronDown size={iconSize.sm} aria-hidden="true" className={styles.chevron} data-open={expanded || undefined} />
              </button>
            )}
          </div>
        )}
        <p className={styles.srOnly} role="status" aria-live="polite">{announcement}</p>

        <div className={cx(styles.body, Boolean(children) && styles.split)}>
          {children && <Glide reduced={reduced} className={styles.answer}>{children}</Glide>}

          {(sources.length > 0 || slots > 0) && (
            <Glide reduced={reduced}>
              <ol className={styles.ledger} aria-label={label} aria-busy={searching || undefined}>
                <AnimatePresence initial={false} mode="popLayout">
                  {visible.map((s, i) => {
                    const n = i + 1
                    const noteId = `${uid}-note`
                    const open = preview === i
                    const inner = (
                      <>
                        <span className={styles.num} data-active={highlighted === n ? '' : undefined}>{n}</span>
                        <span className={styles.entryBody}>
                          <span className={styles.cardTitle}>{s.title}</span>
                          <span className={styles.byline}>
                            <Favicon source={s} />
                            <span className={styles.domain}>{hostOf(s.url)}</span>
                          </span>
                          {!onSourceClick && <span className={styles.srOnly}>, opens in a new tab</span>}
                        </span>
                      </>
                    )
                    const aria = { 'aria-describedby': open && noteSource ? noteId : undefined }
                    const handlers = {
                      onPointerEnter: (e: PointerEvent<HTMLElement>) => e.pointerType !== 'touch' && show(i),
                      onPointerLeave: hide,
                      onFocus: () => show(i),
                      onBlur: hide,
                    }
                    return (
                      <motion.li key={idOf(s)} className={styles.row} initial={rise} animate={{ opacity: 1, y: 0 }} exit={leave} transition={transitions.enter}>
                        {onSourceClick ? (
                          <button type="button" className={styles.entry} data-active={highlighted === n ? '' : undefined} {...aria} {...handlers} onClick={() => onSourceClick(s, n)}>{inner}</button>
                        ) : (
                          <a className={styles.entry} data-active={highlighted === n ? '' : undefined} href={s.url} target="_blank" rel="noreferrer noopener" {...aria} {...handlers}>{inner}</a>
                        )}
                      </motion.li>
                    )
                  })}
                  {folded && (
                    <motion.li key="fold" className={styles.row} initial={rise} animate={{ opacity: 1, y: 0 }} exit={leave} transition={transitions.enter}>
                      <button type="button" className={styles.entry} aria-expanded={false} onClick={() => setExpanded(true)}>
                        <span className={styles.num} aria-hidden="true">+</span>
                        <span className={styles.entryBody}>
                          <span className={styles.byline}>
                            <span className={styles.stackMarks} aria-hidden="true">
                              {hidden.slice(0, 3).map((s) => <Favicon key={idOf(s)} source={s} />)}
                            </span>
                            <span>{hidden.length} more<span className={styles.srOnly}> sources</span></span>
                          </span>
                          <span className={styles.stackNames}>{hidden.map((s) => s.site ?? hostOf(s.url)).join(', ')}</span>
                        </span>
                      </button>
                    </motion.li>
                  )}
                  {Array.from({ length: slots }, (_, k) => (
                    <motion.li key={`slot-${count + k}`} className={styles.row} aria-hidden="true" initial={false} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: duration.exit } }}>
                      <span className={styles.skeleton}>
                        <span className={styles.bone} style={{ width: '85%' }} />
                        <span className={styles.bone} style={{ width: '45%' }} />
                      </span>
                    </motion.li>
                  ))}
                </AnimatePresence>
              </ol>
              <AnimatePresence initial={false}>
                {noteSource && (
                  <motion.aside key="note" id={`${uid}-note`} className={styles.note} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={transitions.enter}>
                    <span className={styles.noteHead}><Favicon source={noteSource} size="md" />{noteSource.site ?? hostOf(noteSource.url)}</span>
                    <span className={styles.noteTitle}>{noteSource.title}</span>
                    {noteSource.snippet && <span className={styles.snippet}>{noteSource.snippet}</span>}
                    {noteSource.published && <span className={styles.muted}>{noteSource.published}</span>}
                  </motion.aside>
                )}
              </AnimatePresence>
            </Glide>
          )}
        </div>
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

const question = 'Can my twelve year old use the sauna on Sunday evening?'
const queryText = 'sauna age limit sunday'

/** The self-playing demo: a simulated notice lookup with a cited answer. */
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
    const at = (wait: number, fn: () => void) => timers.push(window.setTimeout(fn, wait))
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
      data-house=""
      className={cx(styles.panel, className)}
      onPointerDown={() => setTouched(true)}
      onKeyDown={() => setTouched(true)}
    >
      <p className={styles.question}>{question}</p>
      <SourceCards
        className={styles.flush}
        sources={sources}
        status={status}
        total={scenario === 'live' ? sampleSources.length : undefined}
        query={queryText}
        duration={1600}
        error="The notice index did not reply within 8 s."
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
              Visitors under sixteen may use the sauna with an adult in the same cabin. <SourceCitation n={2} />
              {sentences > 1 && (
                <motion.span initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={transitions.enter}>
                  {' '}From 18:00 on Sundays the suite is for sixteen and over, so go before 17:45. <SourceCitation n={6} />
                </motion.span>
              )}
            </motion.p>
          </AnimatePresence>
        )}
      </SourceCards>
      <p className={styles.caption}>Simulated lookup with sample notices</p>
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
        options={[{ value: 'live', label: 'Live' }, { value: 'error', label: 'Failed' }, { value: 'empty', label: 'Nothing matched' }]}
      />
      <CitationListSimulation scenario={scenario} stream={touched} />
    </div>
  )
}
