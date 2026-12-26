'use client'
import * as Dialog from '@radix-ui/react-dialog'
import { animate, AnimatePresence, motion, useMotionValue, useMotionValueEvent, useTransform } from 'motion/react'
import { Bell, BookOpen, Briefcase, ChevronRight, Headphones, Moon, Presentation, Volume2, X, type LucideIcon } from 'lucide-react'
import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { clamp, cx } from '../../../utilities/cx'
import css from './quick-settings.module.css'

export type FocusMode = {
  id: string
  label: string
  icon: LucideIcon
  description: string
  /** Seeds the session dial. */
  defaultMinutes: number
}
export type Channel = { id: string; label: string; description?: string; defaultOn?: boolean }
export type Person = { id: string; name: string; avatar: string }
export type QuickSettingsState = {
  focus: { mode: string; minutes: number; until: string } | null
  notifications: boolean
  channels: Record<string, boolean>
  presenting: boolean
  volume: number
  textSize: number
}

const sampleModes: FocusMode[] = [
  { id: 'work', label: 'Work', icon: Briefcase, description: 'Silences everything but mentions', defaultMinutes: 50 },
  { id: 'rest', label: 'Rest', icon: Moon, description: 'Silences all alerts', defaultMinutes: 30 },
  { id: 'read', label: 'Reading', icon: BookOpen, description: 'Pauses chat and email', defaultMinutes: 25 },
]
const sampleChannels: Channel[] = [
  { id: 'mentions', label: 'Mentions', description: 'When someone tags you', defaultOn: true },
  { id: 'messages', label: 'Direct messages', description: 'Private conversations', defaultOn: true },
  { id: 'deploys', label: 'Deploys', description: 'Build and release updates' },
]

const defaultTime = (d: Date) => new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' }).format(d)
const SEGMENTS = 28
const MIN_SESSION = 5
const MAX_SESSION = 120

/** A segmented meter that follows the pointer 1:1, rubber-bands at its edges and swells while held. */
function Meter({ label, icon, value, min, max, step, onChange, text, valueText }: {
  label: string
  icon: ReactNode
  value: number
  min: number
  max: number
  step: number
  onChange: (v: number) => void
  text: ReactNode
  valueText: string
}) {
  const reduced = useReducedMotion()
  const frac = (value - min) / (max - min)
  const p = useMotionValue(frac)
  const stretch = useMotionValue(1)
  const [origin, setOrigin] = useState<'left' | 'right'>('left')
  const [held, setHeld] = useState(false)
  const dragging = useRef(false)
  const last = useRef(frac)
  useEffect(() => {
    last.current = frac
    if (dragging.current) return
    if (reduced) { p.set(frac); return }
    const run = animate(p, frac, transitions.press)
    return () => run.stop()
  }, [frac, p, reduced])
  const clip = useTransform(p, (v) => `inset(0 ${(1 - clamp(v, 0, 1)) * 100}% 0 0)`)
  const snap = (v: number) => clamp(Math.round(v / step) * step, min, max)
  const apply = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const raw = (e.clientX - r.left) / r.width
    const c = clamp(raw, 0, 1)
    p.set(c)
    onChange(snap(min + c * (max - min)))
    if (raw !== c && !reduced) { setOrigin(raw > 1 ? 'left' : 'right'); stretch.set(1 + Math.min(0.04, Math.abs(raw - c) * 0.2)) } else stretch.set(1)
  }
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const d = { ArrowRight: step, ArrowUp: step, ArrowLeft: -step, ArrowDown: -step, PageUp: step * 4, PageDown: -step * 4 }[e.key]
    if (d !== undefined) { e.preventDefault(); onChange(snap(value + d)) }
    else if (e.key === 'Home') { e.preventDefault(); onChange(min) }
    else if (e.key === 'End') { e.preventDefault(); onChange(max) }
  }
  const segments = Array.from({ length: SEGMENTS }, (_, i) => <span key={i} />)
  return (
    <div className={css.meter}>
      <div className={css.meterHead}>
        <span className={css.meterLabel}><span className={css.meterIcon} aria-hidden="true">{icon}</span>{label}</span>
        <span className={css.meterValue}>{text}</span>
      </div>
      <motion.div
        className={css.track}
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        aria-valuetext={valueText}
        style={{ scaleX: stretch, transformOrigin: origin }}
        animate={{ scaleY: held && !reduced ? 1.06 : 1 }}
        transition={transitions.press}
        onKeyDown={onKey}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); dragging.current = true; setHeld(true); apply(e) }}
        onPointerMove={(e) => { if (dragging.current) apply(e) }}
        onPointerUp={() => { dragging.current = false; setHeld(false); animate(stretch, 1, transitions.press); animate(p, last.current, transitions.press) }}
        onPointerCancel={() => { dragging.current = false; setHeld(false); stretch.set(1); p.set(last.current) }}
      >
        <span className={css.segments}>{segments}</span>
        <motion.span className={cx(css.segments, css.fill)} style={{ clipPath: clip }}>{segments}</motion.span>
      </motion.div>
    </div>
  )
}

/** A circular dial for the session length: counts minutes as the knob travels, resists past the ends and snaps to 5 minutes on release. */
function Dial({ minutes, onChange }: { minutes: number; onChange: (m: number) => void }) {
  const reduced = useReducedMotion()
  const m = useMotionValue(minutes)
  const [shown, setShown] = useState(minutes)
  const dragging = useRef(false)
  const prev = useRef(0)
  const ref = useRef<HTMLDivElement>(null)
  useMotionValueEvent(m, 'change', (v) => setShown(Math.round(clamp(v, MIN_SESSION, MAX_SESSION))))
  useEffect(() => {
    if (dragging.current) return
    if (reduced) { m.set(minutes); return }
    const run = animate(m, minutes, transitions.gesture)
    return () => run.stop()
  }, [minutes, m, reduced])
  const rotate = useTransform(m, (v) => clamp(v, MIN_SESSION, MAX_SESSION) * 3)
  const arc = useTransform(m, (v) => clamp(v, MIN_SESSION, MAX_SESSION) / MAX_SESSION)
  const raw = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const a = Math.atan2(e.clientX - (r.left + r.width / 2), -(e.clientY - (r.top + r.height / 2)))
    return ((a * 180) / Math.PI + 360) % 360 / 3
  }
  const track = useRef(minutes)
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const r = raw(e)
    let d = r - prev.current
    if (d > MAX_SESSION / 2) d -= MAX_SESSION
    if (d < -MAX_SESSION / 2) d += MAX_SESSION
    prev.current = r
    track.current = clamp(track.current + d, MIN_SESSION - 6, MAX_SESSION + 6)
    m.set(track.current)
  }
  const end = () => {
    if (!dragging.current) return
    dragging.current = false
    const snapped = clamp(Math.round(track.current / 5) * 5, MIN_SESSION, MAX_SESSION)
    track.current = snapped
    onChange(snapped)
    if (snapped === minutes) animate(m, snapped, transitions.gesture)
  }
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const d = { ArrowRight: 5, ArrowUp: 5, ArrowLeft: -5, ArrowDown: -5, PageUp: 15, PageDown: -15 }[e.key]
    if (d !== undefined) { e.preventDefault(); const v = clamp(minutes + d, MIN_SESSION, MAX_SESSION); track.current = v; onChange(v) }
    else if (e.key === 'Home') { e.preventDefault(); track.current = MIN_SESSION; onChange(MIN_SESSION) }
    else if (e.key === 'End') { e.preventDefault(); track.current = MAX_SESSION; onChange(MAX_SESSION) }
  }
  return (
    <div
      ref={ref}
      className={css.dial}
      role="slider"
      tabIndex={0}
      aria-label="Session length"
      aria-valuemin={MIN_SESSION}
      aria-valuemax={MAX_SESSION}
      aria-valuenow={minutes}
      aria-valuetext={`${minutes} minutes`}
      onKeyDown={onKey}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); dragging.current = true; track.current = m.get(); prev.current = raw(e); move(e) }}
      onPointerMove={(e) => { if (dragging.current) move(e) }}
      onPointerUp={end}
      onPointerCancel={end}
    >
      <svg className={css.dialSvg} viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r="44" className={css.dialTrack} />
        <motion.circle cx="50" cy="50" r="44" className={css.dialArc} transform="rotate(-90 50 50)" style={{ pathLength: arc }} />
      </svg>
      <motion.span className={css.knobArm} aria-hidden="true" style={{ rotate }}><span className={css.knob} /></motion.span>
      <span className={css.dialText} aria-hidden="true"><span className={css.dialNumber}>{shown}</span><span className={css.dialUnit}>min</span></span>
    </div>
  )
}

type Detail = 'focus' | 'notifications' | null

/** Workspace quick settings: focus sessions, notification channels, presenting mode, alert volume and text size. */
export function QuickSettings({
  focusModes = sampleModes,
  channels = sampleChannels,
  people = [],
  defaultVolume = 64,
  defaultTextSize = 100,
  formatTime = defaultTime,
  onStateChange,
  label = 'Quick settings',
  className,
}: {
  /** Focus modes offered in the focus detail. */
  focusModes?: FocusMode[]
  /** Notification channels toggled in the notifications detail. */
  channels?: Channel[]
  /** People who can still reach you during a focus session. */
  people?: Person[]
  /** Initial alert volume, 0 to 100. */
  defaultVolume?: number
  /** Initial text size as a percent of the base, 85 to 130. */
  defaultTextSize?: number
  /** Formats the end of a session. Defaults to a short en-US clock time. */
  formatTime?: (date: Date) => string
  /** Called with the full settings state after any change. */
  onStateChange?: (state: QuickSettingsState) => void
  /** Accessible name of the panel. */
  label?: string
  /** Extra class on the panel. */
  className?: string
}) {
  const reduced = useReducedMotion()
  const uid = useId()
  const [container, setContainer] = useState<HTMLElement | null>(null)
  const [focus, setFocus] = useState<QuickSettingsState['focus']>(null)
  const [notifications, setNotifications] = useState(true)
  const [chan, setChan] = useState<Record<string, boolean>>(() => Object.fromEntries(channels.map((c) => [c.id, !!c.defaultOn])))
  const [presenting, setPresenting] = useState(false)
  const [volume, setVolume] = useState(defaultVolume)
  const [textSize, setTextSize] = useState(defaultTextSize)
  const [detail, setDetail] = useState<Detail>(null)
  const [draft, setDraft] = useState({ mode: focusModes[0]?.id ?? '', minutes: focusModes[0]?.defaultMinutes ?? 30 })
  const triggers = useRef<Record<string, HTMLButtonElement | null>>({})
  const first = useRef(true)

  const notify = useRef(onStateChange)
  useEffect(() => { notify.current = onStateChange })
  useEffect(() => {
    if (first.current) { first.current = false; return }
    notify.current?.({ focus, notifications, channels: chan, presenting, volume, textSize })
  }, [focus, notifications, chan, presenting, volume, textSize])

  const startSession = (mode: string, minutes: number) => setFocus({ mode, minutes, until: formatTime(new Date(Date.now() + minutes * 60000)) })
  const toggleFocus = () => {
    if (focus) setFocus(null)
    else if (focusModes[0]) startSession(focusModes[0].id, focusModes[0].defaultMinutes)
  }
  const openDetail = (d: Exclude<Detail, null>) => {
    if (d === 'focus') {
      const m = focusModes.find((f) => f.id === focus?.mode) ?? focusModes[0]
      setDraft({ mode: m?.id ?? '', minutes: focus?.minutes ?? m?.defaultMinutes ?? 30 })
    }
    setDetail(d)
  }
  const enabled = channels.filter((c) => chan[c.id]).length
  const activeMode = focusModes.find((f) => f.id === focus?.mode)
  const shift = reduced ? transitions.instant : transitions.layout

  const status = (key: string, text: string) => (
    <AnimatePresence initial={false} mode="popLayout">
      <motion.span key={key + text} className={css.status} initial={reduced ? false : { opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={transitions.instant}>{text}</motion.span>
    </AnimatePresence>
  )
  const surface = (kind: string, on: boolean) => (detail === kind ? null : <motion.span layoutId={`${uid}-${kind}`} className={cx(css.surface, on && css.surfaceOn)} transition={shift} style={{ borderRadius: 'var(--radius-panel)' }} />)

  const closeDetail = () => { const d = detail; setDetail(null); if (d) requestAnimationFrame(() => triggers.current[d]?.focus()) }

  return (
    <section ref={setContainer} className={cx(css.panel, className)} aria-label={label}>
      <div className={css.grid} inert={detail !== null}>
        <div className={cx(css.tile, css.wide)}>
          {surface('focus', !!focus)}
          <button type="button" className={css.tileMain} aria-pressed={!!focus} onClick={toggleFocus}>
            <span className={cx(css.badge, focus && css.badgeOn)} aria-hidden="true"><Headphones size={20} /></span>
            <span className={css.tileText}>
              <span className={css.tileTitle}>{activeMode?.label ?? 'Focus'}</span>
              <span className={css.tileSub}>{status('focus', focus ? `Until ${focus.until}` : 'Off')}</span>
            </span>
          </button>
          <button ref={(el) => { triggers.current.focus = el }} type="button" className={css.chevron} aria-label="Focus options" aria-haspopup="dialog" onClick={() => openDetail('focus')}><ChevronRight size={16} /></button>
        </div>
        <div className={css.tile}>
          {surface('notifications', notifications)}
          <button type="button" className={cx(css.tileMain, css.stacked)} aria-pressed={notifications} onClick={() => setNotifications(!notifications)}>
            <span className={cx(css.badge, notifications && css.badgeOn)} aria-hidden="true"><Bell size={20} /></span>
            <span className={css.tileText}>
              <span className={css.tileTitle}>Notifications</span>
              <span className={css.tileSub}>{status('notes', notifications ? `${enabled} of ${channels.length} channels` : 'Off')}</span>
            </span>
          </button>
          <button ref={(el) => { triggers.current.notifications = el }} type="button" className={cx(css.chevron, css.corner)} aria-label="Notification options" aria-haspopup="dialog" onClick={() => openDetail('notifications')}><ChevronRight size={16} /></button>
        </div>
        <div className={css.tile}>
          {surface('presenting', presenting)}
          <button type="button" className={cx(css.tileMain, css.stacked)} aria-pressed={presenting} onClick={() => setPresenting(!presenting)}>
            <span className={cx(css.badge, presenting && css.badgeOn)} aria-hidden="true"><Presentation size={20} /></span>
            <span className={css.tileText}>
              <span className={css.tileTitle}>Presenting</span>
              <span className={css.tileSub}>{status('present', presenting ? 'On' : 'Off')}</span>
            </span>
          </button>
        </div>
      </div>

      <div className={css.meters} inert={detail !== null}>
        <Meter label="Alert volume" icon={<Volume2 size={16} />} value={volume} min={0} max={100} step={1} onChange={setVolume} text={`${volume}%`} valueText={`${volume} percent`} />
        <Meter label="Text size" icon={<span className={css.aa}>Aa</span>} value={textSize} min={85} max={130} step={5} onChange={setTextSize} text={<><span className={css.aaScaled} style={{ fontSize: `calc(var(--text-base) * ${textSize / 100})` }}>Aa</span>{textSize}%</>} valueText={`${textSize} percent`} />
      </div>

      <Dialog.Root open={detail !== null} onOpenChange={(o) => { if (!o) closeDetail() }}>
        <AnimatePresence>
          {detail !== null && (
            <Dialog.Portal forceMount container={container}>
              <Dialog.Overlay asChild forceMount>
                <motion.div className={css.scrim} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={transitions.enter} />
              </Dialog.Overlay>
              <Dialog.Content asChild forceMount onCloseAutoFocus={(e) => e.preventDefault()}>
                <motion.div layoutId={`${uid}-${detail}`} className={css.detail} transition={shift} style={{ borderRadius: 'var(--radius-panel)' }}>
                  <motion.div className={css.detailBody} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={reduced ? transitions.instant : { ...transitions.enter, delay: 0.08 }}>
                    <div className={css.detailHead}>
                      <Dialog.Title className={css.detailTitle}>{detail === 'focus' ? 'Focus' : 'Notifications'}</Dialog.Title>
                      <Dialog.Close className={css.close} aria-label="Close"><X size={16} /></Dialog.Close>
                    </div>
                    <Dialog.Description className={css.sr}>{detail === 'focus' ? 'Choose a focus mode and how long it lasts.' : 'Choose which channels can notify you.'}</Dialog.Description>
                    {detail === 'focus' ? (
                      <>
                        <div className={css.modes} role="radiogroup" aria-label="Focus mode">
                          {focusModes.map((f) => (
                            <button
                              key={f.id}
                              type="button"
                              role="radio"
                              aria-checked={draft.mode === f.id}
                              className={cx(css.mode, draft.mode === f.id && css.modeOn)}
                              onClick={() => setDraft({ mode: f.id, minutes: f.defaultMinutes })}
                              title={f.description}
                            >
                              <f.icon size={16} aria-hidden="true" />{f.label}
                            </button>
                          ))}
                        </div>
                        <p className={css.hint}>{focusModes.find((f) => f.id === draft.mode)?.description}</p>
                        {people.length > 0 && (
                          <div className={css.people} aria-label="Can still reach you" role="group">
                            {people.map((p) => <img key={p.id} src={p.avatar} alt={p.name} className={css.avatar} />)}
                          </div>
                        )}
                        <Dial minutes={draft.minutes} onChange={(minutes) => setDraft((d) => ({ ...d, minutes }))} />
                        <div className={css.actions}>
                          {focus && <button type="button" className={css.ghost} onClick={() => { setFocus(null); closeDetail() }}>End session</button>}
                          <button type="button" className={css.primary} onClick={() => { startSession(draft.mode, draft.minutes); closeDetail() }}>{focus ? 'Update session' : 'Start session'}</button>
                        </div>
                      </>
                    ) : (
                      <ul className={css.channels}>
                        {channels.map((c) => (
                          <li key={c.id} className={css.channel}>
                            <span className={css.channelText}><span id={`${uid}-${c.id}`} className={css.tileTitle}>{c.label}</span>{c.description && <span className={css.tileSub}>{c.description}</span>}</span>
                            <button type="button" role="switch" aria-checked={!!chan[c.id]} aria-labelledby={`${uid}-${c.id}`} className={css.switch} onClick={() => setChan((s) => ({ ...s, [c.id]: !s[c.id] }))}>
                              <motion.span className={css.knobSwitch} animate={{ x: chan[c.id] ? '100%' : '0%' }} transition={reduced ? transitions.instant : transitions.press} />
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </motion.div>
                </motion.div>
              </Dialog.Content>
            </Dialog.Portal>
          )}
        </AnimatePresence>
      </Dialog.Root>
    </section>
  )
}
