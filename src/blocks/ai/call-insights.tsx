'use client'
import { useCallback, useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { AlertTriangle, Check, CheckCircle2, Copy, DollarSign, Loader2, MessageSquareWarning, Pause, Play, RotateCcw, ShieldAlert, Sparkles, Swords, Video } from 'lucide-react'
import { useInterval, useTimeout } from '../../hooks/use-timers'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { transitions } from '../../design-system/motion/presets'
import { iconSize } from '../../design-system/tokens/tokens'
import { Checkbox } from '../../components/inputs/checkbox/checkbox'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import { cx } from '../../utilities/cx'
import { Button } from '../../components/actions/button/button'
import { ElasticIndicator } from '../../design-system/motion/indicator'
import { AnimatedCounter } from '../../components/data-display/animated-counter/animated-counter'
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
  /** Shown as Pricing, Competitor or Objection. */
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
  /** Fixed deal risk. When omitted it follows the open next steps. */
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

export const sampleCall: CallDetails = { title: 'Analytics platform evaluation', company: 'Northwind', platform: 'Video call', date: 'Mar 11, 2026', seconds: 2040 }
export const sampleSpeakers: CallSpeaker[] = [
  { id: 'maya', name: 'Maya Chen', title: 'Account executive', side: 'internal', talk: 36 },
  { id: 'leo', name: 'Leo Park', title: 'Solutions engineer', side: 'internal', talk: 16 },
  { id: 'priya', name: 'Priya Raman', title: 'Head of data, Northwind', side: 'external', talk: 31 },
  { id: 'jonas', name: 'Jonas Weber', title: 'Procurement, Northwind', side: 'external', talk: 17 },
]
export const sampleMoments: CallMoment[] = [
  { id: 'm1', type: 'pricing', at: 252, speakerId: 'jonas', quote: 'We can sign this quarter if the per seat price holds for two years.', clip: 8 },
  { id: 'm2', type: 'competitor', at: 668, speakerId: 'priya', quote: 'We are also looking at a tool that bundles the warehouse sync for free.', clip: 9 },
  { id: 'm3', type: 'objection', at: 1085, speakerId: 'priya', quote: 'Security will not approve it until they have the audit report.', clip: 7 },
  { id: 'm4', type: 'pricing', at: 1502, speakerId: 'jonas', quote: 'Is onboarding included, or is that a separate line on the order?', clip: 6 },
  { id: 'm5', type: 'objection', at: 1861, speakerId: 'priya', quote: 'My team cannot spend more than two weeks on a migration.', clip: 8 },
]
export const sampleNextSteps: CallNextStep[] = [
  { id: 's1', label: 'Send the audit report and SSO guide', ownerId: 'leo', due: 'Mar 13' },
  { id: 's2', label: 'Draft a two year proposal', ownerId: 'maya', due: 'Mar 17', done: true },
  { id: 's3', label: 'Book a migration scoping session', ownerId: 'leo', due: 'Mar 20' },
]
const sampleSummary = 'Northwind wants 120 seats at a fixed rate for two years. Security needs the audit report before approval, and the data team can give a migration two weeks at most.'

const kinds = {
  pricing: { label: 'Pricing', icon: DollarSign },
  competitor: { label: 'Competitor', icon: Swords },
  objection: { label: 'Objection', icon: MessageSquareWarning },
} as const
const riskUi = { high: { label: 'High risk', icon: AlertTriangle }, medium: { label: 'Medium risk', icon: ShieldAlert }, low: { label: 'On track', icon: CheckCircle2 } } as const
const short = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
/** A fixed, deterministic waveform for each clip. */
const bars = (seed: number) => Array.from({ length: 48 }, (_, i) => 0.25 + 0.75 * Math.abs(Math.sin((i + 1) * (seed + 2) * 0.73) * Math.cos(i * 0.21 + seed)))
const tones = { internal: ['var(--accent)', 'color-mix(in oklab, var(--accent) 45%, var(--surface))'], external: ['var(--text-secondary)', 'color-mix(in oklab, var(--text-secondary) 40%, var(--surface))'] } as const
const chunks = [4, 6, 3, 7, 5]

/** A sales call on one card: talk time, flagged moments on a timeline that play their quote, the written summary and owned next steps that lower the deal risk. Sample call. */
export function CallInsights({
  call = sampleCall,
  speakers = sampleSpeakers,
  moments = sampleMoments,
  summary = sampleSummary,
  summaryModel = 'Atlas Large',
  nextSteps = sampleNextSteps,
  risk,
  autoPlay = false,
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
  const [who, setWho] = useState<string | null>(null)
  // Follow ups raised from a moment on this card join the next steps and count towards the deal risk.
  const [added, setAdded] = useState<CallNextStep[]>([])
  const steps = useMemo(() => [...nextSteps, ...added], [nextSteps, added])
  const [announce, setAnnounce] = useState('')
  const said = useRef(false)

  const idx = Math.max(0, moments.findIndex((m) => m.id === selId))
  const sel = moments[idx]
  const bySpeaker = useMemo(() => new Map(speakers.map((s) => [s.id, s])), [speakers])
  const totalTalk = speakers.reduce((n, s) => n + s.talk, 0) || 1
  const pctOf = (s: CallSpeaker) => Math.round((s.talk / totalTalk) * 100)
  const ourShare = speakers.filter((s) => s.side === 'internal').reduce((n, s) => n + pctOf(s), 0)
  const toneOf = (s: CallSpeaker) => tones[s.side][speakers.filter((x) => x.side === s.side).indexOf(s) % 2]
  const level = risk ?? deriveRisk(steps, done)
  const RiskIcon = riskUi[level].icon
  const closedCount = steps.filter((s) => done[s.id]).length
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
    const lvl = risk ?? deriveRisk(steps, next)
    setAnnounce(`${step.label} ${value ? 'closed' : 'reopened'}. ${lvl === level ? '' : `The deal is now ${riskUi[lvl].label.toLowerCase()}.`}`)
  }
  const followId = sel ? `follow-${sel.id}` : ''
  const followed = added.some((s) => s.id === followId)
  const follow = () => {
    if (!sel) return
    if (followed) {
      setAdded((list) => list.filter((s) => s.id !== followId))
      setDone((d) => { const next = { ...d }; delete next[followId]; return next })
      setAnnounce('Follow up removed from next steps.')
      return
    }
    const speakerName = bySpeaker.get(sel.speakerId)?.name.split(' ')[0] ?? 'them'
    const owner = speakers.find((s) => s.side === 'internal')?.id ?? sel.speakerId
    setAdded((list) => [...list, { id: followId, label: `Answer ${speakerName} on the ${kinds[sel.type].label.toLowerCase()} point at ${short(sel.at)}`, ownerId: owner, due: 'No date' }])
    setAnnounce('Follow up added to next steps.')
  }
  const copy = () => {
    void navigator.clipboard?.writeText(summary)?.catch(() => undefined)
    setCopied(true)
    later(() => setCopied(false), 1500)
  }

  if (!sel) return null
  const label = `${call.title}, ${call.company}`
  const playLabel = playing ? 'Pause clip' : clip === 'loading' ? 'Cancel loading' : clip === 'error' ? 'Retry clip' : 'Play clip'
  const speaker = bySpeaker.get(sel.speakerId)
  const Kind = kinds[sel.type].icon
  const wave = bars(idx)

  return (
    <section ref={root} data-house className={cx(styles.root, className)} aria-label={label} onPointerDownCapture={() => setTouched(true)} onKeyDownCapture={() => setTouched(true)}>
      <header className={styles.head}>
        <span className={styles.logo} aria-hidden="true">{call.logo ?? call.company.charAt(0)}</span>
        <div className={styles.headText}>
          <h3 className={styles.title}>{call.title}</h3>
          <p className={styles.sub}>
            <span>{call.company}</span>
            {call.platform && <span className={styles.platform}>{call.platformMark ?? <Video size={iconSize.sm} aria-hidden="true" />}{call.platform}</span>}
            <span>{call.date}</span>
            <span>{Math.round(call.seconds / 60)} min</span>
          </p>
        </div>
        <motion.span layout={!reduced} transition={transitions.spring} className={styles.risk} data-level={level}>
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span key={level} className={styles.riskIn} initial={reduced ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={transitions.enter}>
              <RiskIcon size={iconSize.sm} aria-hidden="true" /> {riskUi[level].label}
            </motion.span>
          </AnimatePresence>
        </motion.span>
      </header>

      <section className={styles.section} aria-labelledby={`${uid}-talk`}>
        <div className={styles.band}>
          <h4 id={`${uid}-talk`} className={styles.h}>Talk time</h4>
          <span className={styles.meta}>Your team {ourShare}% · {call.company} {100 - ourShare}%</span>
        </div>
        <div className={styles.share} aria-hidden="true">
          {speakers.map((s) => (
            <motion.i key={s.id} data-dim={(who !== null && who !== s.id) || undefined} style={{ flexGrow: s.talk, background: toneOf(s) }} initial={reduced ? false : { scaleX: 0 }} animate={{ scaleX: 1 }} transition={reduced ? transitions.instant : transitions.page} />
          ))}
        </div>
        <ul className={styles.legend}>
          {speakers.map((s) => (
            <li key={s.id} onMouseEnter={() => setWho(s.id)} onMouseLeave={() => setWho(null)}>
              <span className={styles.key} style={{ background: toneOf(s) }} aria-hidden="true" />
              <span className={styles.legendName}>{s.name}</span>
              <span className={styles.legendValue}>{pctOf(s)}%</span>
            </li>
          ))}
        </ul>
      </section>

      <section className={styles.section} aria-labelledby={`${uid}-points`}>
        <div className={styles.band}>
          <h4 id={`${uid}-points`} className={styles.h}>Key moments</h4>
          <span className={styles.meta}>{moments.length} flagged</span>
        </div>
        <div className={styles.timeline}>
          <span className={styles.line} aria-hidden="true"><i style={{ transform: `scaleX(${sel.at / call.seconds})` }} /></span>
          <div className={styles.markers} role="radiogroup" aria-label="Flagged moments" onKeyDown={listKey}>
            <ElasticIndicator selector='[aria-checked="true"]' className={styles.thumb} />
            {moments.map((m, i) => {
              const Icon = kinds[m.type].icon
              const on = m.id === sel.id
              return (
                // reuse-ok: a marker placed by time on a timeline, acting as one radio
                <button key={m.id} type="button" role="radio" aria-checked={on} tabIndex={on ? 0 : -1} className={styles.marker} style={{ '--at': m.at / call.seconds } as CSSProperties} aria-label={`${kinds[m.type].label} at ${short(m.at)}, ${bySpeaker.get(m.speakerId)?.name ?? 'Unknown'}`} title={`${kinds[m.type].label}, ${short(m.at)}`} onClick={() => choose(i, false)}>
                  <Icon size={iconSize.sm} aria-hidden="true" />
                </button>
              )
            })}
          </div>
        </div>
        <p className={styles.scale} aria-hidden="true">
          <span>0:00</span>
          <span className={styles.types}>
            {Object.values(kinds).map(({ label: name, icon: Icon }) => <span key={name}><Icon size={iconSize.xs} />{name}</span>)}
          </span>
          <span>{short(call.seconds)}</span>
        </p>

        <motion.div key={sel.id} className={styles.quote} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={transitions.enter}>
          <div className={styles.qHead}>
            <img className={styles.avatar} src={speaker?.avatar ?? v2Avatar(speaker?.name ?? sel.speakerId)} alt="" width={28} height={28} />
            <span className={styles.qName}>{speaker?.name}</span>
            <span className={styles.meta}>{speaker?.title}</span>
            <span className={styles.qType}><Kind size={iconSize.sm} aria-hidden="true" />{kinds[sel.type].label} · {short(sel.at)}</span>
          </div>
          <blockquote className={styles.qText}>{'\u201C'}{sel.quote}{'\u201D'}</blockquote>
          <div className={styles.player}>
            <Button type="button" variant="primary" size="sm" iconOnly className={styles.play} aria-label={playLabel} onClick={() => void toggle()}>
              {clip === 'loading' ? <Loader2 size={iconSize.md} className={styles.spin} aria-hidden="true" /> : clip === 'error' ? <RotateCcw size={iconSize.md} aria-hidden="true" /> : playing ? <Pause size={iconSize.md} fill="currentColor" aria-hidden="true" /> : <Play size={iconSize.md} fill="currentColor" aria-hidden="true" />}
            </Button>
            <div ref={ruler} className={styles.wave} role="slider" tabIndex={0} aria-label="Clip scrubber" aria-valuemin={0} aria-valuemax={sel.clip} aria-valuenow={pos} aria-valuetext={`${short(pos)} of ${short(sel.clip)}`} onKeyDown={seek} onClick={seekPointer}>
              <span aria-hidden="true">{wave.map((h, i) => <i key={i} style={{ '--h': h } as CSSProperties} />)}</span>
              <span className={styles.waveOn} aria-hidden="true">{wave.map((h, i) => <i key={i} style={{ '--h': h } as CSSProperties} />)}</span>
            </div>
            <span className={styles.time}>{clip === 'error' ? 'Clip unavailable' : `${short(pos)} / ${short(sel.clip)}`}</span>
          </div>
        </motion.div>
        <div className={styles.quoteActions}>
          <Button type="button" variant={followed ? 'ghost' : 'soft'} size="sm" onClick={follow}>{followed ? 'Remove follow up' : 'Add as next step'}</Button>
          {!loadClip && <span className={styles.meta}>Sample clips make no sound.</span>}
        </div>
      </section>

      <section className={styles.section} aria-labelledby={`${uid}-note`} aria-busy={!summaryDone && summaryOn}>
        <div className={styles.band}>
          <h4 id={`${uid}-note`} className={styles.h}><Sparkles size={iconSize.sm} className={styles.spark} aria-hidden="true" />Summary</h4>
          <span className={styles.meta}>{summaryModel}</span>
          <Button type="button" variant="ghost" size="sm" iconOnly aria-label={copied ? 'Summary copied' : 'Copy summary'} onClick={copy} disabled={!summary}>
            {copied ? <Check size={iconSize.md} aria-hidden="true" /> : <Copy size={iconSize.md} aria-hidden="true" />}
          </Button>
        </div>
        {summary ? (
          <p className={styles.summary}>
            {words.map((w, i) => <span key={i} className={styles.w} data-read={i < read || undefined}>{w} </span>)}
          </p>
        ) : <p className={styles.meta}>No summary has been written for this call.</p>}
      </section>

      <section className={styles.section} aria-labelledby={`${uid}-steps`}>
        <div className={styles.band}>
          <h4 id={`${uid}-steps`} className={styles.h}>Next steps</h4>
          <span className={styles.count}><AnimatedCounter value={closedCount} /> of {steps.length} done</span>
        </div>
        <ul className={styles.steps}>
          {steps.map((s) => {
            const owner = bySpeaker.get(s.ownerId)
            return (
              <li key={s.id} className={styles.step}>
                <Checkbox id={`${uid}-${s.id}`} aria-label={s.label} checked={Boolean(done[s.id])} onCheckedChange={(v) => check(s, v === true)} />
                <label htmlFor={`${uid}-${s.id}`} className={styles.stepLabel} data-done={done[s.id] || undefined}>{s.label}</label>
                <span className={styles.owner}><img className={styles.avatar} data-small="" src={owner?.avatar ?? v2Avatar(owner?.name ?? s.ownerId)} alt="" width={20} height={20} />{owner?.name.split(' ')[0] ?? s.ownerId}</span>
                <span className={styles.due}>{s.due}</span>
              </li>
            )
          })}
        </ul>
      </section>
      <p className={styles.sr} role="status" aria-live="polite">{announce}</p>
    </section>
  )
}
