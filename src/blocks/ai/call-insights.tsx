'use client'
import { useCallback, useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { AlertTriangle, Check, CheckCircle2, ChevronDown, Copy, Flag, Loader2, MessageSquareWarning, Pause, Play, RotateCcw, Scale, ShieldAlert, Sparkles, Video } from 'lucide-react'
import { useInterval, useTimeout } from '../../hooks/use-timers'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { collapse, transitions } from '../../design-system/motion/presets'
import { iconSize, stagger } from '../../design-system/tokens/tokens'
import { Checkbox } from '../../components/inputs/checkbox/checkbox'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import { cx } from '../../utilities/cx'
import { caseMark, emptyPlinth } from './call-insights-art'
import { Button } from '../../components/actions/button/button'
import { GlideHighlight } from '../../design-system/motion/indicator'
import styles from './call-insights.module.css'

export interface CallDetails {
  title: string
  /** The other organisation on the call. */
  company: string
  /** 20px mark, drawn in currentColor. */
  logo?: ReactNode
  platform?: string
  /** 14px mark for the meeting platform. */
  platformMark?: ReactNode
  date: string
  /** Length in seconds. */
  seconds: number
}

export interface CallSpeaker {
  id: string
  name: string
  title?: string
  avatar?: string
  side: 'internal' | 'external'
  /** Any scale; normalised to 100. */
  talk: number
}

export interface CallMoment {
  id: string
  /** The sample labels these Insured value, Other offer and Open worry. */
  type: 'pricing' | 'competitor' | 'objection'
  /** Seconds into the call. */
  at: number
  speakerId: string
  quote: string
  /** Clip length in seconds. */
  clip: number
}

export interface CallNextStep {
  id: string
  label: string
  /** A speaker id. */
  ownerId: string
  due: string
  done?: boolean
  /** Whether the open step keeps the loan at risk. Defaults to true. */
  risk?: boolean
}

export type CallRisk = 'low' | 'medium' | 'high'

export interface CallInsightsProps {
  /** The call: title, other organisation, platform, date and duration. */
  call?: CallDetails
  /** Who spoke and for how long. */
  speakers?: CallSpeaker[]
  /** Marked moments, placed along the call by `at` over the call duration. */
  moments?: CallMoment[]
  /** Note text. Streams in once when the block first scrolls into view. An empty string shows the empty state. */
  summary?: string
  /** Reader model credited next to the note heading. */
  summaryModel?: string
  /** Promises with owners and due dates, listed in the order given. */
  nextSteps?: CallNextStep[]
  /** Fixed loan risk. When omitted it follows the open risk promises. */
  risk?: CallRisk
  /** Tours the markers and plays each clip while the block is on screen, until the first pointer or key press. */
  autoPlay?: boolean
  /** Moment selected first. */
  defaultMomentId?: string
  /** Resolves when the clip is ready to play. A rejection shows Clip unavailable with Retry. Simulated when omitted. */
  loadClip?: (moment: CallMoment, signal: AbortSignal) => Promise<void>
  /** Called when a moment is selected. */
  onMomentChange?: (moment: CallMoment) => void
  /** Called when a promise is checked or unchecked. */
  onNextStepChange?: (step: CallNextStep, done: boolean) => void
  /** Class on the root section. */
  className?: string
}

/** The rule used when risk is omitted: all open (two or more) is high, some open is medium, none is low. */
export function deriveRisk(steps: CallNextStep[], done: Record<string, boolean>): CallRisk {
  const open = steps.filter((s) => s.risk !== false && !(done[s.id] ?? s.done))
  if (open.length === 0) return 'low'
  const all = steps.filter((s) => s.risk !== false)
  return open.length === all.length && all.length >= 2 ? 'high' : 'medium'
}

const CaseMark = () => <span className={styles.caseSvg} aria-hidden="true" dangerouslySetInnerHTML={{ __html: caseMark }} />

export const sampleCall: CallDetails = { title: 'Ebbwater stone, two season loan', company: 'Harrowgate Museum', platform: 'Video room', date: 'Mar 11, 2027', seconds: 2640 }
export const sampleSpeakers: CallSpeaker[] = [
  { id: 'linnea', name: 'Linnea Voss', title: 'Society secretary', side: 'internal', talk: 38 },
  { id: 'idris', name: 'Idris Okafor', title: 'Keeper of weights', side: 'internal', talk: 11 },
  { id: 'calla', name: 'Calla Merrow', title: 'Curator, Harrowgate', side: 'external', talk: 29 },
  { id: 'ruaridh', name: 'Ruaridh Penhale', title: 'Registrar, Harrowgate', side: 'external', talk: 7 },
]
export const sampleMoments: CallMoment[] = [
  { id: 'm1', type: 'pricing', at: 247, speakerId: 'calla', quote: 'What insured value would you put on the stone for a full season in our east gallery?', clip: 8 },
  { id: 'm2', type: 'competitor', at: 703, speakerId: 'ruaridh', quote: 'A mining society up the coast has offered us a larger boulder with no loan fee.', clip: 9 },
  { id: 'm3', type: 'objection', at: 1186, speakerId: 'calla', quote: 'Our conservator will not sign off until she has seen the case drawings.', clip: 7 },
  { id: 'm4', type: 'pricing', at: 1759, speakerId: 'ruaridh', quote: 'If the value is fixed for both seasons, finance can approve it in one pass.', clip: 6 },
  { id: 'm5', type: 'objection', at: 2398, speakerId: 'calla', quote: 'The crate is the open question. Neither of us owns one that fits.', clip: 8 },
]
export const sampleNextSteps: CallNextStep[] = [
  { id: 's1', label: 'Send the humidity log and case drawings', ownerId: 'idris', due: 'Mar 14' },
  { id: 's2', label: 'Quote both seasons at one fixed insured value', ownerId: 'linnea', due: 'Mar 18', done: true },
  { id: 's3', label: 'Invite the conservator to walk the east gallery', ownerId: 'ruaridh', due: 'Mar 22' },
  { id: 's4', label: 'Settle which crate size holds the stone', ownerId: 'idris', due: 'Mar 29' },
]
const sampleSummary = 'Harrowgate wants the Ebbwater stone for two seasons at one fixed insured value. Another society has offered them a bigger boulder for free, and their conservator is holding sign-off until the case drawings arrive.'

const kinds = {
  pricing: { label: 'Insured value', icon: Scale },
  competitor: { label: 'Other offer', icon: Flag },
  objection: { label: 'Open worry', icon: MessageSquareWarning },
} as const
const riskUi = { high: { label: 'Stall likely', icon: AlertTriangle }, medium: { label: 'Watch closely', icon: ShieldAlert }, low: { label: 'Clear to go', icon: CheckCircle2 } } as const
const long = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`
const short = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
const chunks = [4, 6, 3, 7, 5]

/** A loan call as a debrief. A margin column holds the written note and a talk time disclosure. The main column is a ledger of marked points with an inspector that quotes the point and plays its clip against a one tick per second ruler. Promises sit in a dated table underneath. Sample call. */
export function CallInsights({
  call = sampleCall,
  speakers = sampleSpeakers,
  moments = sampleMoments,
  summary = sampleSummary,
  summaryModel = 'Perihelion Reader 2',
  nextSteps = sampleNextSteps,
  risk,
  autoPlay = true,
  defaultMomentId,
  loadClip,
  onMomentChange,
  onNextStepChange,
  className,
}: CallInsightsProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const later = useTimeout()
  const root = useRef<HTMLElement>(null)
  const ruler = useRef<HTMLDivElement>(null)
  const ctl = useRef<AbortController | null>(null)
  const posRef = useRef(0)
  const tick = useRef(0)
  const [selId, setSelId] = useState(defaultMomentId ?? moments[0]?.id ?? '')
  const tour = autoPlay && !loadClip
  const [playing, setPlaying] = useState(tour)
  const [pos, setPos] = useState(0)
  const [clip, setClip] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle')
  const [touched, setTouched] = useState(false)
  const [visible, setVisible] = useState(true)
  const [done, setDone] = useState<Record<string, boolean>>(() => Object.fromEntries(nextSteps.filter((s) => s.done).map((s) => [s.id, true])))
  const [read, setRead] = useState(0)
  const [summaryOn, setSummaryOn] = useState(false)
  const [copied, setCopied] = useState(false)
  const [talkOpen, setTalkOpen] = useState(false)
  const [announce, setAnnounce] = useState('')
  const said = useRef(false)

  const idx = Math.max(0, moments.findIndex((m) => m.id === selId))
  const sel = moments[idx]
  const bySpeaker = useMemo(() => new Map(speakers.map((s) => [s.id, s])), [speakers])
  const totalTalk = speakers.reduce((n, s) => n + s.talk, 0) || 1
  const pctOf = (s: CallSpeaker) => Math.round((s.talk / totalTalk) * 100)
  const minutesOf = (s: CallSpeaker) => Math.max(1, Math.round(((s.talk / totalTalk) * call.seconds) / 60))
  const level = risk ?? deriveRisk(nextSteps, done)
  const RiskIcon = riskUi[level].icon
  const closedCount = nextSteps.filter((s) => done[s.id]).length
  const openCount = nextSteps.length - closedCount
  const words = useMemo(() => summary.split(/\s+/).filter(Boolean), [summary])
  const tourOn = tour && !touched && !reduced
  const ranked = useMemo(() => [...speakers].sort((a, b) => b.talk - a.talk), [speakers])
  const topShare = ranked[0]?.talk ?? 1

  useEffect(() => {
    const node = root.current
    if (!node || typeof IntersectionObserver === 'undefined') {
      setSummaryOn(true)
      return
    }
    const io = new IntersectionObserver(([entry]) => {
      setVisible(entry.isIntersecting)
      if (entry.isIntersecting) setSummaryOn(true)
    })
    io.observe(node)
    return () => io.disconnect()
  }, [])
  useEffect(() => () => ctl.current?.abort(), [])
  useEffect(() => {
    if (reduced) setPlaying(false)
  }, [reduced])

  // Note: a calm wait, then chunks of words.
  const [streaming, setStreaming] = useState(false)
  useEffect(() => {
    if (!summaryOn || !words.length) return
    if (reduced) {
      setRead(words.length)
      return
    }
    later(() => setStreaming(true), 700)
  }, [summaryOn, reduced, words.length, later])
  useInterval(() => {
    const step = chunks[tick.current % chunks.length]
    tick.current += 1
    const next = Math.min(words.length, read + step)
    setRead(next)
    if (next >= words.length) setStreaming(false)
  }, streaming ? 35 : null)
  const summaryDone = read >= words.length

  const setPlayed = (seconds: number) => {
    posRef.current = seconds
    ruler.current?.style.setProperty('--played', String(sel ? seconds / sel.clip : 0))
    setPos(Math.floor(seconds))
  }

  const choose = useCallback(
    (to: number, play: boolean) => {
      const m = moments[to]
      if (!m) return
      ctl.current?.abort()
      setSelId(m.id)
      posRef.current = 0
      ruler.current?.style.setProperty('--played', '0')
      setPos(0)
      setClip('idle')
      setPlaying(play)
      onMomentChange?.(m)
    },
    [moments, onMomentChange],
  )

  const onEnd = useRef<() => void>(() => undefined)
  useEffect(() => {
    onEnd.current = () => {
      if (tourOn) choose((idx + 1) % moments.length, true)
      else {
        setPlaying(false)
        setPlayed(0)
      }
    }
  })
  useEffect(() => {
    if (!playing || !visible || !sel) return
    let raf = 0
    let last = performance.now()
    const frame = (now: number) => {
      const next = Math.min(sel.clip, posRef.current + (now - last) / 1000)
      last = now
      posRef.current = next
      ruler.current?.style.setProperty('--played', String(next / sel.clip))
      const whole = Math.floor(next)
      setPos((p) => (p === whole ? p : whole))
      if (next >= sel.clip) onEnd.current()
      else raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [playing, visible, sel])

  const toggle = async () => {
    if (!sel) return
    if (playing) {
      setPlaying(false)
      setAnnounce('Paused.')
      return
    }
    if (clip === 'loading') {
      ctl.current?.abort()
      setClip('idle')
      setAnnounce('Loading cancelled.')
      return
    }
    if (loadClip && clip !== 'ready') {
      const c = new AbortController()
      ctl.current = c
      setClip('loading')
      setAnnounce('Loading the clip.')
      try {
        await loadClip(sel, c.signal)
        if (c.signal.aborted) return
        setClip('ready')
      } catch {
        if (!c.signal.aborted) {
          setClip('error')
          setAnnounce('Clip unavailable.')
        }
        return
      }
    }
    if (!said.current && !loadClip) {
      said.current = true
      setAnnounce('Playing. Clips are simulated and make no sound.')
    } else setAnnounce('Playing.')
    if (posRef.current >= sel.clip) setPlayed(0)
    setPlaying(true)
  }

  const seek = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!sel) return
    const to = e.key === 'ArrowRight' ? posRef.current + 1 : e.key === 'ArrowLeft' ? posRef.current - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? sel.clip : null
    if (to === null) return
    e.preventDefault()
    setPlayed(Math.min(sel.clip, Math.max(0, to)))
  }
  const seekPointer = (e: MouseEvent<HTMLDivElement>) => {
    if (!sel) return
    const box = e.currentTarget.getBoundingClientRect()
    setPlayed(Math.min(1, Math.max(0, (e.clientX - box.left) / box.width)) * sel.clip)
  }
  const listKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const n = moments.length
    const to = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? (idx + 1) % n : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? (idx + n - 1) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1
    if (to < 0) return
    e.preventDefault()
    choose(to, false)
    e.currentTarget.querySelectorAll<HTMLButtonElement>('button')[to]?.focus()
  }

  const check = (step: CallNextStep, value: boolean) => {
    const next = { ...done, [step.id]: value }
    setDone(next)
    onNextStepChange?.(step, value)
    const lvl = risk ?? deriveRisk(nextSteps, next)
    setAnnounce(`${step.label} ${value ? 'closed' : 'reopened'}. ${lvl === level ? '' : `The loan outlook is now ${riskUi[lvl].label.toLowerCase()}.`}`)
  }
  const copy = () => {
    void navigator.clipboard?.writeText(summary)?.catch(() => undefined)
    setCopied(true)
    later(() => setCopied(false), 1500)
  }

  if (!sel) return null
  const label = `${call.title}, ${call.company}`
  const playLabel = playing ? 'Hold clip' : clip === 'loading' ? 'Cancel loading' : clip === 'error' ? 'Retry clip' : 'Play clip'

  return (
    <section ref={root} data-house className={cx(styles.root, className)} aria-label={label} onPointerDownCapture={() => setTouched(true)} onKeyDownCapture={() => setTouched(true)}>
      <div className={styles.card}>
        <header className={styles.head}>
          <span className={styles.logo}>{call.logo ?? <CaseMark />}</span>
          <div className={styles.headText}>
            <h3 className={styles.title}>{call.title}</h3>
            <p className={styles.sub}>
              <span className={styles.company}>{call.company}</span> <span aria-hidden="true">/</span>{' '}
              {call.platform && (
                <>
                  <span className={styles.platform}>{call.platformMark ?? <Video size={iconSize.sm} className={styles.room} aria-hidden="true" />}<span className={styles.platformName}>{call.platform}</span></span> <span aria-hidden="true">/</span>{' '}
                </>
              )}
              {call.date} <span aria-hidden="true">/</span> {Math.round(call.seconds / 60)} min
            </p>
          </div>
          <span className={styles.risk} data-level={level}>
            <AnimatePresence mode="wait" initial={false}>
              <motion.span key={level} className={styles.riskIn} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={transitions.instant}>
                <RiskIcon size={iconSize.sm} aria-hidden="true" /> {riskUi[level].label}
              </motion.span>
            </AnimatePresence>
          </span>
        </header>

        <div className={styles.layout}>
          <aside className={styles.margin} aria-label="Call notes">
            <section className={styles.note} aria-labelledby={`${uid}-note`} aria-busy={!summaryDone && summaryOn}>
              <div className={styles.band}>
                <h4 id={`${uid}-note`} className={styles.h}><span className={styles.spark}><Sparkles size={iconSize.sm} aria-hidden="true" /></span> Written note</h4>
                <Button type="button" variant="ghost" size="sm" iconOnly className={styles.icon} aria-label={copied ? 'Note copied' : 'Copy note'} onClick={copy} disabled={!summary}>
                  {copied ? <Check size={iconSize.md} aria-hidden="true" /> : <Copy size={iconSize.md} aria-hidden="true" />}
                </Button>
              </div>
              <div className={styles.noteBody}>
                {summary ? (
                  <p className={styles.summary} aria-hidden={!summaryDone}>
                    {words.map((w, i) => <span key={i} className={styles.w} data-read={i < read || undefined} data-fresh={(streaming && i >= read - 8) || undefined}>{w} </span>)}
                    {!summaryDone && read === 0 && <span className={styles.thinking} aria-hidden="true">Replaying the call</span>}
                  </p>
                ) : (
                  <div className={styles.empty}>
                    <span className={styles.plinth} aria-hidden="true" dangerouslySetInnerHTML={{ __html: emptyPlinth }} />
                    <p className={styles.emptyText}>No note has been written for this call.</p>
                  </div>
                )}
                <p className={styles.model}>Written by {summaryModel}</p>
              </div>
            </section>

            <section className={styles.talk} aria-label="Talk time">
              {/* reuse-ok: a full width disclosure row, the whole row is one hit area */}
              <button type="button" className={styles.disc} aria-expanded={talkOpen} aria-controls={`${uid}-talk`} onClick={() => setTalkOpen((v) => !v)}>
                <ChevronDown size={iconSize.sm} className={styles.chev} aria-hidden="true" />
                <span className={styles.discTitle}>Talk time</span>
                <span className={styles.discMeta}>{ranked[0]?.name.split(' ')[0]} spoke longest</span>
              </button>
              <AnimatePresence initial={false}>
                {talkOpen && (
                  <motion.div key="talk" id={`${uid}-talk`} className={styles.talkBody} {...collapse} transition={reduced ? transitions.instant : transitions.collapse}>
                    <ol className={styles.minutes} aria-label="Minutes on the call per person">
                      {ranked.map((s, rank) => (
                        <li key={s.id} className={styles.minute}>
                          <span className={styles.mName}>{s.name}</span>
                          <span className={styles.mVal}>{minutesOf(s)} min, {pctOf(s)}%</span>
                          <span className={styles.mTrack} aria-hidden="true">
                            <motion.i className={styles.mBar} data-rank={Math.min(rank, 2)} initial={reduced ? false : { scaleX: 0 }} animate={{ scaleX: s.talk / topShare }} transition={reduced ? transitions.instant : { ...transitions.enter, delay: rank * stagger.word * 1.25 }} />
                          </span>
                        </li>
                      ))}
                    </ol>
                  </motion.div>
                )}
              </AnimatePresence>
            </section>
          </aside>

          <section className={styles.main} aria-labelledby={`${uid}-points`}>
            <div className={styles.band}>
              <h4 id={`${uid}-points`} className={styles.h}>Replay points</h4>
              <span className={styles.meta}>Point {idx + 1} of {moments.length}</span>
            </div>
            <div className={styles.reel}>
              <div className={styles.ledger} role="radiogroup" aria-label="Marked points on the call" onKeyDown={listKey}>
                <GlideHighlight hover="[data-glide-row]" className={styles.glide} />
                {moments.map((m, i) => {
                  const Icon = kinds[m.type].icon
                  const on = m.id === sel.id
                  const who = bySpeaker.get(m.speakerId)
                  return (
                    // reuse-ok: each replay point is a whole ledger tile that acts as one radio; RadioCards cannot lay out this grid
                    <button key={m.id} type="button" role="radio" aria-checked={on} tabIndex={on ? 0 : -1} data-glide-row="" className={styles.row} onClick={() => choose(i, false)}>
                      <span className={styles.rowTime}>{long(m.at)}</span>
                      <span className={styles.rowKind}><Icon size={iconSize.sm} aria-hidden="true" /> {kinds[m.type].label}</span>
                      <span className={styles.rowWho}>{who?.name.split(' ')[0] ?? 'Unknown'}</span>
                      <span className={styles.rowQuote}>{m.quote}</span>
                      <span className={styles.locator} aria-hidden="true"><i style={{ left: `${(m.at / call.seconds) * 100}%` }} /></span>
                    </button>
                  )
                })}
              </div>

              <div className={styles.inspector}>
                <div className={styles.quotes}>
                  {moments.map((m) => {
                    const s = bySpeaker.get(m.speakerId)
                    const Icon = kinds[m.type].icon
                    const on = m.id === sel.id
                    return (
                      <div key={m.id} className={styles.quote} data-on={on || undefined} aria-hidden={!on} inert={!on}>
                        <p className={styles.qHead}>
                          <span className={styles.qType}><Icon size={iconSize.sm} aria-hidden="true" /> {kinds[m.type].label}</span>
                          <span className={styles.qAt}>{long(m.at)} into the call</span>
                        </p>
                        <blockquote className={styles.qText}>{'\u201C'}{m.quote}{'\u201D'}</blockquote>
                        <p className={styles.qBy}>
                          <img className={styles.qAvatar} src={s?.avatar ?? v2Avatar(s?.name ?? m.speakerId)} alt="" width={20} height={20} />
                          <span className={styles.qName}>{s?.name}</span>
                          <span className={styles.qTitle}>{s?.title}</span>
                        </p>
                      </div>
                    )
                  })}
                </div>
                <div className={styles.player}>
                  <Button type="button" variant="primary" size="sm" className={styles.play} onClick={() => void toggle()}>
                    {clip === 'loading' ? <Loader2 size={iconSize.sm} className={styles.spin} aria-hidden="true" /> : clip === 'error' ? <RotateCcw size={iconSize.sm} aria-hidden="true" /> : playing ? <Pause size={iconSize.sm} fill="currentColor" aria-hidden="true" /> : <Play size={iconSize.sm} fill="currentColor" aria-hidden="true" />}
                    {playLabel}
                  </Button>
                  <div ref={ruler} className={styles.ruler} role="slider" tabIndex={0} aria-label="Clip scrubber" aria-valuemin={0} aria-valuemax={sel.clip} aria-valuenow={pos} aria-valuetext={`${short(pos)} of ${short(sel.clip)}`} onKeyDown={seek} onClick={seekPointer} style={{ '--played': 0 } as CSSProperties}>
                    <span className={styles.ticks} aria-hidden="true">{Array.from({ length: sel.clip }, (_, i) => <i key={i} />)}</span>
                    <span className={cx(styles.ticks, styles.ticksOn)} aria-hidden="true">{Array.from({ length: sel.clip }, (_, i) => <i key={i} />)}</span>
                    <span className={styles.playhead} aria-hidden="true" />
                  </div>
                  <span className={styles.time}>{clip === 'error' ? 'Clip unavailable' : `${Math.max(0, sel.clip - pos)} s left`}</span>
                </div>
              </div>
            </div>
          </section>
        </div>

        <section className={styles.promises} aria-labelledby={`${uid}-promises`}>
          <div className={styles.band}>
            <h4 id={`${uid}-promises`} className={styles.h}>Promises made</h4>
            <span className={styles.meter}>
              <span className={styles.segs} aria-hidden="true">{nextSteps.map((s) => <i key={s.id} data-on={done[s.id] || undefined} />)}</span>
              <span className={styles.meta}>{openCount === 0 ? 'Everything closed' : `${openCount} open, ${closedCount} closed`}</span>
            </span>
          </div>
          <ul className={styles.table}>
            {nextSteps.map((s) => (
              <li key={s.id} className={styles.promise}>
                <Checkbox id={`${uid}-${s.id}`} aria-label={s.label} checked={Boolean(done[s.id])} onCheckedChange={(v) => check(s, v === true)} />
                <label htmlFor={`${uid}-${s.id}`} className={styles.pLabel} data-done={done[s.id] || undefined}>{s.label}</label>
                <span className={styles.pOwner}>{bySpeaker.get(s.ownerId)?.name.split(' ')[0] ?? s.ownerId}</span>
                <span className={styles.pDue}>{s.due}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
      <p className={styles.sr} role="status" aria-live="polite">{announce}</p>
    </section>
  )
}
