'use client'
import { useCallback, useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { AlertTriangle, Check, CheckCircle2, Copy, DollarSign, Loader2, MessageSquareWarning, Pause, Play, RotateCcw, ShieldAlert, Sparkles, Swords, Video } from 'lucide-react'
import { useInterval, useTimeout } from '../../hooks/use-timers'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { transitions } from '../../design-system/motion/presets'
import { Checkbox } from '../../components/inputs/checkbox/checkbox'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import { cx, seeded } from '../../utilities/cx'
import styles from './call-insights.module.css'

export interface CallDetails {
  title: string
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
  /** Whether the open step keeps the deal at risk. Defaults to true. */
  risk?: boolean
}

export type CallRisk = 'low' | 'medium' | 'high'

export interface CallInsightsProps {
  /** The call: title, company, platform, date and duration. */
  call?: CallDetails
  /** Who spoke and for how long. */
  speakers?: CallSpeaker[]
  /** Flagged moments, positioned on the rail by `at` over the call duration. */
  moments?: CallMoment[]
  /** AI summary. Streams in once when the card first scrolls into view. An empty string shows the empty state. */
  summary?: string
  /** Model credited next to the summary heading. */
  summaryModel?: string
  /** Next steps with owners and due dates. */
  nextSteps?: CallNextStep[]
  /** Fixed deal risk. When omitted it follows the open risk steps. */
  risk?: CallRisk
  /** Tours the moments and plays each clip while the card is on screen, until the first pointer or key press. */
  autoPlay?: boolean
  /** Moment selected first. */
  defaultMomentId?: string
  /** Resolves when the clip is ready to play. A rejection shows Clip unavailable with Retry. Simulated when omitted. */
  loadClip?: (moment: CallMoment, signal: AbortSignal) => Promise<void>
  /** Called when a moment is selected. */
  onMomentChange?: (moment: CallMoment) => void
  /** Called when a next step is checked or unchecked. */
  onNextStepChange?: (step: CallNextStep, done: boolean) => void
  /** Class on the root section. */
  className?: string
}

/** The rule the card uses when risk is omitted: all open (two or more) is high, some open is medium, none is low. */
export function deriveRisk(steps: CallNextStep[], done: Record<string, boolean>): CallRisk {
  const open = steps.filter((s) => s.risk !== false && !(done[s.id] ?? s.done))
  if (open.length === 0) return 'low'
  const all = steps.filter((s) => s.risk !== false)
  return open.length === all.length && all.length >= 2 ? 'high' : 'medium'
}

const Swoosh = () => (
  <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
    <path d="M3 15c5 .5 9-2 13-9" />
    <path d="M10 15.5c3 0 5-1 7-3" />
  </svg>
)

export const sampleCall: CallDetails = { title: 'Data platform evaluation', company: 'Ramp', platform: 'Zoom', date: 'Oct 22, 2026', seconds: 2052 }
export const sampleSpeakers: CallSpeaker[] = [
  { id: 'ryan', name: 'Ryan Sullivan', title: 'Account executive', side: 'internal', talk: 38 },
  { id: 'hannah', name: 'Hannah Walsh', title: 'Solutions engineer', side: 'internal', talk: 14 },
  { id: 'diane', name: 'Diane Foster', title: 'VP Finance, Ramp', side: 'external', talk: 31 },
  { id: 'andre', name: 'Andre Williams', title: 'Head of data, Ramp', side: 'external', talk: 17 },
]
export const sampleMoments: CallMoment[] = [
  { id: 'm1', type: 'pricing', at: 401, speakerId: 'diane', quote: 'If we roll this out to all 400 seats in Q1, what does the per-seat price look like?', clip: 6 },
  { id: 'm2', type: 'competitor', at: 728, speakerId: 'andre', quote: 'We are also looking at two other vendors for the same workflow.', clip: 7 },
  { id: 'm3', type: 'objection', at: 1050, speakerId: 'diane', quote: 'Procurement will need SOC 2 and Okta SSO before we can sign.', clip: 6 },
  { id: 'm4', type: 'pricing', at: 1430, speakerId: 'andre', quote: 'Can we lock the rate for two years instead of one?', clip: 5 },
  { id: 'm5', type: 'objection', at: 1750, speakerId: 'diane', quote: 'Our migration window is tight. Who handles the data move?', clip: 6 },
]
export const sampleNextSteps: CallNextStep[] = [
  { id: 's1', label: 'Send SOC 2 Type II report and Okta SSO guide', ownerId: 'hannah', due: 'Oct 23' },
  { id: 's2', label: 'Draft a two-year, 400-seat proposal', ownerId: 'ryan', due: 'Oct 26' },
  { id: 's3', label: 'Book a migration scoping session', ownerId: 'andre', due: 'Oct 28' },
]
const sampleSummary = 'Ramp wants 400 seats at a fixed rate for two years. Procurement needs SOC 2 and Okta SSO.'

const kinds = {
  pricing: { label: 'Pricing', icon: DollarSign },
  competitor: { label: 'Competitor', icon: Swords },
  objection: { label: 'Objection', icon: MessageSquareWarning },
} as const
const riskUi = { high: { label: 'High risk', icon: AlertTriangle }, medium: { label: 'Medium risk', icon: ShieldAlert }, low: { label: 'Low risk', icon: CheckCircle2 } } as const
const long = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`
const short = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
const BARS = 52
const chunks = [3, 5, 8, 4, 6]
const tones = ['var(--accent)', 'color-mix(in oklab, var(--accent) 45%, var(--surface))', 'color-mix(in oklab, var(--foreground) 78%, var(--surface))', 'var(--text-muted)']

/** A sales call distilled into one card: talk time, key moments you can play, an AI summary and next steps that lower deal risk. Sample call. */
export function CallInsights({
  call = sampleCall,
  speakers = sampleSpeakers,
  moments = sampleMoments,
  summary = sampleSummary,
  summaryModel = 'Claude Sonnet 5.5',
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
  const wave = useRef<HTMLDivElement>(null)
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
  const [announce, setAnnounce] = useState('')
  const said = useRef(false)

  const idx = Math.max(0, moments.findIndex((m) => m.id === selId))
  const sel = moments[idx]
  const bySpeaker = useMemo(() => new Map(speakers.map((s) => [s.id, s])), [speakers])
  const totalTalk = speakers.reduce((n, s) => n + s.talk, 0) || 1
  const side = (k: CallSpeaker['side']) => Math.round((speakers.filter((s) => s.side === k).reduce((n, s) => n + s.talk, 0) / totalTalk) * 100)
  const level = risk ?? deriveRisk(nextSteps, done)
  const RiskIcon = riskUi[level].icon
  const doneCount = nextSteps.filter((s) => done[s.id]).length
  const words = useMemo(() => summary.split(/\s+/).filter(Boolean), [summary])
  const tourOn = tour && !touched && !reduced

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

  // Summary: a calm wait, then chunks of words.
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

  const heights = useMemo(() => {
    const random = seeded(Math.round(sel?.at ?? 1) + 3)
    return Array.from({ length: BARS }, (_, i) => 0.22 + random() * 0.78 * (0.55 + 0.45 * Math.sin((i / BARS) * Math.PI * 3 + (sel?.at ?? 0))) ** 2)
  }, [sel?.at])

  const setPlayed = (seconds: number) => {
    posRef.current = seconds
    wave.current?.style.setProperty('--played', String(sel ? seconds / sel.clip : 0))
    setPos(Math.floor(seconds))
  }

  const choose = useCallback(
    (to: number, play: boolean) => {
      const m = moments[to]
      if (!m) return
      ctl.current?.abort()
      setSelId(m.id)
      posRef.current = 0
      wave.current?.style.setProperty('--played', '0')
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
      wave.current?.style.setProperty('--played', String(next / sel.clip))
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
      setAnnounce('Playing. Clips are simulated, no audio plays.')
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
  const railKey = (e: KeyboardEvent<HTMLDivElement>) => {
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
    setAnnounce(`${step.label} marked ${value ? 'done' : 'open'}. ${lvl === level ? '' : `Deal risk is now ${lvl}.`}`)
  }
  const copy = () => {
    void navigator.clipboard?.writeText(summary)?.catch(() => undefined)
    setCopied(true)
    later(() => setCopied(false), 1500)
  }

  if (!sel) return null
  const label = `${call.title}, ${call.company}`
  const ordered = [...speakers].sort((a, b2) => (a.side === b2.side ? 0 : a.side === 'internal' ? -1 : 1))
  const firstExternal = ordered.findIndex((s) => s.side === 'external')

  return (
    <section ref={root} className={cx(styles.root, className)} aria-label={label} onPointerDownCapture={() => setTouched(true)} onKeyDownCapture={() => setTouched(true)}>
      <div className={styles.card}>
        <header className={styles.head}>
          <span className={styles.logo}>{call.logo ?? <Swoosh />}</span>
          <div className={styles.headText}>
            <h3 className={styles.title}>{call.title}</h3>
            <p className={styles.sub}>
              <span className={styles.company}>{call.company}</span> <span aria-hidden="true">·</span>{' '}
              {call.platform && (
                <>
                  <span className={styles.platform}>{call.platformMark ?? <Video size={14} className={styles.zoom} aria-hidden="true" />}<span className={styles.platformName}>{call.platform}</span></span> <span aria-hidden="true">·</span>{' '}
                </>
              )}
              {call.date} <span aria-hidden="true">·</span> {Math.round(call.seconds / 60)} min
            </p>
          </div>
          <span className={styles.risk} data-level={level}>
            <AnimatePresence mode="wait" initial={false}>
              <motion.span key={level} className={styles.riskIn} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={reduced ? { duration: 0 } : transitions.instant}>
                <RiskIcon size={14} aria-hidden="true" /> {riskUi[level].label}
              </motion.span>
            </AnimatePresence>
          </span>
          <span className={styles.attendees}>{speakers.map((s) => <img key={s.id} className={styles.avatar} src={s.avatar ?? v2Avatar(s.name)} alt="" width={28} height={28} />)}</span>
        </header>

        <section className={styles.block} aria-labelledby={`${uid}-talk`}>
          <div className={styles.blockHead}>
            <h4 id={`${uid}-talk`} className={styles.h}>Talk time</h4>
            <span className={styles.meta}>Your team {side('internal')}% · {call.company} {side('external')}%</span>
          </div>
          <div className={styles.bar} role="img" aria-label={`Talk time: ${speakers.map((s) => `${s.name} ${Math.round((s.talk / totalTalk) * 100)} percent`).join(', ')}`}>
            {ordered.map((s, i) => (
              <motion.span key={s.id} className={styles.seg} style={{ width: `${(s.talk / totalTalk) * 100}%`, background: tones[i % tones.length], transformOrigin: 'left' }} data-gap={i === firstExternal && i > 0 ? true : undefined} initial={reduced ? false : { scaleX: 0 }} animate={{ scaleX: 1 }} transition={reduced ? { duration: 0 } : transitions.page} />
            ))}
          </div>
          <ul className={styles.legend}>
            {ordered.map((s, i) => (
              <li key={s.id}>
                <i className={styles.swatch} style={{ background: tones[i % tones.length] }} aria-hidden="true" />
                <span className={styles.lName}>{s.name}</span>
                <span className={styles.lPct}>{Math.round((s.talk / totalTalk) * 100)}%</span>
              </li>
            ))}
          </ul>
        </section>

        <section className={styles.block} aria-labelledby={`${uid}-moments`}>
          <div className={styles.blockHead}>
            <h4 id={`${uid}-moments`} className={styles.h}>Key moments</h4>
            <span className={styles.meta}>{moments.length} flagged</span>
          </div>
          <div className={styles.rail} role="radiogroup" aria-label="Key moments" onKeyDown={railKey}>
            <span className={styles.line} aria-hidden="true" />
            <span className={styles.lineFill} style={{ transform: `scaleX(${sel.at / call.seconds})` }} aria-hidden="true" />
            {moments.map((m, i) => {
              const Icon = kinds[m.type].icon
              const on = m.id === sel.id
              return (
                <button key={m.id} type="button" role="radio" aria-checked={on} tabIndex={on ? 0 : -1} className={styles.marker} style={{ left: `clamp(1.25rem, ${(m.at / call.seconds) * 100}%, calc(100% - 1.25rem))` }} aria-label={`${kinds[m.type].label}, ${long(m.at)}, ${bySpeaker.get(m.speakerId)?.name ?? 'Unknown speaker'}`} onClick={() => choose(i, false)}>
                  <span className={styles.dot}><Icon size={13} aria-hidden="true" /></span>
                </button>
              )
            })}
          </div>
          <div className={styles.railLabels} aria-hidden="true">
            <span>{long(0)}</span>
            <span className={styles.types}>
              {(Object.keys(kinds) as (keyof typeof kinds)[]).filter((k) => moments.some((m) => m.type === k)).map((k) => {
                const Icon = kinds[k].icon
                return <span key={k}><Icon size={12} /> <span className={styles.typeName}>{kinds[k].label}</span></span>
              })}
            </span>
            <span>{long(call.seconds)}</span>
          </div>

          <div className={styles.well}>
            <div className={styles.quotes}>
              {moments.map((m) => {
                const s = bySpeaker.get(m.speakerId)
                const Icon = kinds[m.type].icon
                const on = m.id === sel.id
                return (
                  <div key={m.id} className={styles.quote} data-on={on || undefined} aria-hidden={!on} inert={!on}>
                    <div className={styles.qHead}>
                      <img className={styles.qAvatar} src={s?.avatar ?? v2Avatar(s?.name ?? m.speakerId)} alt="" width={24} height={24} />
                      <span className={styles.qName}>{s?.name}</span>
                      <span className={styles.qTitle}>{s?.title}</span>
                      <span className={styles.qType}><Icon size={13} aria-hidden="true" /> {kinds[m.type].label} <span aria-hidden="true">·</span> {long(m.at)}</span>
                    </div>
                    <blockquote className={styles.qText}>{'\u201C'}{m.quote}{'\u201D'}</blockquote>
                  </div>
                )
              })}
            </div>
            <div className={styles.player}>
              <button type="button" className={styles.play} aria-label={playing ? 'Pause clip' : clip === 'loading' ? 'Cancel loading' : clip === 'error' ? 'Retry clip' : 'Play clip'} onClick={() => void toggle()}>
                {clip === 'loading' ? <Loader2 size={15} className={styles.spin} aria-hidden="true" /> : clip === 'error' ? <RotateCcw size={15} aria-hidden="true" /> : playing ? <Pause size={15} fill="currentColor" aria-hidden="true" /> : <Play size={15} fill="currentColor" aria-hidden="true" />}
              </button>
              <div ref={wave} className={styles.wave} role="slider" tabIndex={0} aria-label="Clip position" aria-valuemin={0} aria-valuemax={sel.clip} aria-valuenow={pos} aria-valuetext={`${short(pos)} of ${short(sel.clip)}`} onKeyDown={seek} onClick={seekPointer} style={{ '--played': 0 } as CSSProperties}>
                <span className={styles.bars}>{heights.map((h, i) => <i key={i} style={{ transform: `scaleY(${h})` }} />)}</span>
                <span className={cx(styles.bars, styles.barsOn)} aria-hidden="true">{heights.map((h, i) => <i key={i} style={{ transform: `scaleY(${h})` }} />)}</span>
              </div>
              <span className={styles.time}>{clip === 'error' ? 'Clip unavailable' : `${short(pos)} / ${short(sel.clip)}`}</span>
            </div>
          </div>
        </section>

        <section className={styles.block} aria-labelledby={`${uid}-summary`} aria-busy={!summaryDone && summaryOn}>
          <div className={styles.blockHead}>
            <h4 id={`${uid}-summary`} className={styles.h}><span className={styles.spark}><Sparkles size={14} aria-hidden="true" /></span> Summary <span className={styles.model}>{summaryModel}</span></h4>
            <button type="button" className={styles.icon} aria-label={copied ? 'Summary copied' : 'Copy summary'} onClick={copy} disabled={!summary}>
              {copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
            </button>
          </div>
          {summary ? (
            <p className={styles.summary} aria-hidden={!summaryDone}>
              {words.map((w, i) => <span key={i} className={styles.w} data-read={i < read || undefined} data-fresh={(streaming && i >= read - 8) || undefined}>{w} </span>)}
              {!summaryDone && read === 0 && <span className={styles.thinking} aria-hidden="true">Reading the call</span>}
            </p>
          ) : (
            <p className={styles.empty}>No summary yet.</p>
          )}
        </section>

        <section className={styles.block} aria-labelledby={`${uid}-steps`}>
          <div className={styles.blockHead}>
            <h4 id={`${uid}-steps`} className={styles.h}>Next steps</h4>
            <span className={styles.meta}>{doneCount} of {nextSteps.length} done</span>
          </div>
          <ul className={styles.steps}>
            {nextSteps.map((s) => {
              const owner = bySpeaker.get(s.ownerId)
              return (
                <li key={s.id} className={styles.step}>
                  <Checkbox id={`${uid}-${s.id}`} aria-label={s.label} checked={Boolean(done[s.id])} onCheckedChange={(v) => check(s, v === true)} />
                  <label htmlFor={`${uid}-${s.id}`} className={styles.stepLabel} data-done={done[s.id] || undefined}>{s.label}</label>
                  <span className={styles.owner}>
                    <img className={styles.avatar} src={owner?.avatar ?? v2Avatar(owner?.name ?? s.ownerId)} alt="" width={24} height={24} />
                    <span className={styles.ownerName}>{owner?.name.split(' ')[0]}</span>
                  </span>
                  <span className={styles.due}>{s.due}</span>
                </li>
              )
            })}
          </ul>
        </section>
      </div>
      <p className={styles.sr} role="status" aria-live="polite">{announce}</p>
    </section>
  )
}
