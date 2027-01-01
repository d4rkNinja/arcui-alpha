'use client'
import { AnimatePresence, LayoutGroup, motion, useMotionValue, useSpring, useTransform } from 'motion/react'
import { AArrowUp, Bell, ChevronLeft, ChevronRight, Code2, Headphones, Presentation, Users, Volume2, type LucideIcon, PenLine } from 'lucide-react'
import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { fade, pressIcon, transitions } from '../../../design-system/motion/presets'
import { duration, iconSize, spring } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { clamp, cx } from '../../../utilities/cx'
import { v2Avatar } from '../../../utilities/arc/v2-avatars'
import { Button } from '../../actions/button/button'
import AnimatedCounter from '../../data-display/animated-counter/animated-counter'
import { Switch } from '../../inputs/switch/switch'
import css from './quick-settings.module.css'

export type FocusMode = {
  id: string
  label: string
  icon: LucideIcon
  description: string
  /** Seeds the session length track. */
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
  { id: 'deep', label: 'Deep work', icon: Code2, description: 'Only direct mentions get through', defaultMinutes: 60 },
  { id: 'meet', label: 'Meeting', icon: Users, description: 'Messages wait until the call ends', defaultMinutes: 30 },
  { id: 'write', label: 'Writing', icon: PenLine, description: 'Everything is muted', defaultMinutes: 45 },
]
const sampleChannels: Channel[] = [
  { id: 'mentions', label: 'Mentions', description: 'When someone tags you', defaultOn: true },
  { id: 'deploys', label: 'Deploys', description: 'Failed and finished releases', defaultOn: true },
  { id: 'support', label: 'Support tickets', description: 'New tickets in your queue' },
]
const samplePeople: Person[] = [
  { id: 'priya', name: 'Priya Raman', avatar: v2Avatar('Priya Raman') },
  { id: 'jonas', name: 'Jonas Weber', avatar: v2Avatar('Jonas Weber') },
]

const defaultTime = (d: Date) => new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' }).format(d)
const MIN_SESSION = 5
const MAX_SESSION = 120

/** A thick bar that follows the pointer one to one, stretches a little past its ends and springs back. */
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
  const stretch = useMotionValue(1)
  const springy = useSpring(stretch, spring.responsive)
  const [origin, setOrigin] = useState<'left' | 'right'>('left')
  const [dragging, setDragging] = useState(false)
  const snap = (v: number) => clamp(Math.round(v / step) * step, min, max)
  const apply = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const raw = (e.clientX - r.left) / r.width
    onChange(snap(min + clamp(raw, 0, 1) * (max - min)))
    const over = raw > 1 ? raw - 1 : raw < 0 ? -raw : 0
    if (over && !reduced) setOrigin(raw > 1 ? 'left' : 'right')
    stretch.set(over && !reduced ? 1 + Math.min(0.04, over * 0.2) : 1)
  }
  const release = () => { setDragging(false); stretch.set(1) }
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const d = { ArrowRight: step, ArrowUp: step, ArrowLeft: -step, ArrowDown: -step, PageUp: step * 4, PageDown: -step * 4 }[e.key]
    if (d !== undefined) { e.preventDefault(); onChange(snap(value + d)) }
    else if (e.key === 'Home') { e.preventDefault(); onChange(min) }
    else if (e.key === 'End') { e.preventDefault(); onChange(max) }
  }
  return (
    <motion.div
      className={css.meter}
      data-dragging={dragging || undefined}
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      aria-valuetext={valueText}
      style={{ scaleX: springy, transformOrigin: origin }}
      onKeyDown={onKey}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); setDragging(true); apply(e) }}
      onPointerMove={(e) => { if (dragging) apply(e) }}
      onPointerUp={release}
      onPointerCancel={release}
    >
      <span className={css.fill} aria-hidden="true" style={{ transform: `scaleX(${frac})` }} />
      <span className={css.meterLabel} aria-hidden="true">{icon}{label}</span>
      <span className={css.meterValue} aria-hidden="true">{text}</span>
    </motion.div>
  )
}

/** A dial for the session length: drag around the ring or use the arrow keys. Snaps to 5 minutes. */
function SessionDial({ minutes, onChange }: { minutes: number; onChange: (m: number) => void }) {
  const [dragging, setDragging] = useState(false)
  const reduced = useReducedMotion()
  const turn = useMotionValue(minutes / MAX_SESSION)
  const smooth = useSpring(turn, spring.responsive)
  useEffect(() => { turn.set(minutes / MAX_SESSION) }, [minutes, turn])
  const amount = reduced ? turn : smooth
  const rotate = useTransform(amount, (v) => v * 360)
  const snap = (v: number) => clamp(Math.round(v / 5) * 5, MIN_SESSION, MAX_SESSION)
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const angle = Math.atan2(e.clientX - (r.left + r.width / 2), r.top + r.height / 2 - e.clientY)
    let next = snap((((angle / (Math.PI * 2)) + 1) % 1) * MAX_SESSION)
    // The ends do not wrap: past the top the dial stays full, or stays at the minimum.
    if (dragging && minutes > MAX_SESSION * 0.75 && next < MAX_SESSION * 0.25) next = MAX_SESSION
    if (dragging && minutes < MAX_SESSION * 0.25 && next > MAX_SESSION * 0.75) next = MIN_SESSION
    onChange(next)
  }
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const d = { ArrowRight: 5, ArrowUp: 5, ArrowLeft: -5, ArrowDown: -5, PageUp: 15, PageDown: -15 }[e.key]
    if (d !== undefined) { e.preventDefault(); onChange(snap(minutes + d)) }
    else if (e.key === 'Home') { e.preventDefault(); onChange(MIN_SESSION) }
    else if (e.key === 'End') { e.preventDefault(); onChange(MAX_SESSION) }
  }
  return (
    <div
      className={css.dial}
      role="slider"
      tabIndex={0}
      aria-label="Session length"
      aria-valuemin={MIN_SESSION}
      aria-valuemax={MAX_SESSION}
      aria-valuenow={minutes}
      aria-valuetext={`${minutes} minutes`}
      onKeyDown={onKey}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); move(e); setDragging(true) }}
      onPointerMove={(e) => { if (dragging) move(e) }}
      onPointerUp={() => setDragging(false)}
      onPointerCancel={() => setDragging(false)}
    >
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle className={css.dialTrack} cx="50" cy="50" r="43" />
        <motion.circle className={css.dialArc} cx="50" cy="50" r="43" transform="rotate(-90 50 50)" style={{ pathLength: amount }} />
      </svg>
      <motion.span className={css.dialHand} style={{ rotate }} aria-hidden="true"><span /></motion.span>
      <span className={css.dialValue} aria-hidden="true">
        <AnimatedCounter value={minutes} transition={transitions.press} />
        <span>minutes</span>
      </span>
    </div>
  )
}

type Detail = 'focus' | 'notifications' | null

/** Workspace quick settings: tiles for focus, notifications and presenting that morph into their detail, a session dial, and two rubber-banded meters. */
export function QuickSettings({
  focusModes = sampleModes,
  channels = sampleChannels,
  people = samplePeople,
  defaultVolume = 60,
  defaultTextSize = 100,
  formatTime = defaultTime,
  onStateChange,
  label = 'Quick settings',
  className,
}: {
  /** Modes offered in the focus detail. */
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
  /** Heading of the panel, also its accessible name. */
  label?: string
  /** Extra class on the panel. */
  className?: string
}) {
  const reduced = useReducedMotion()
  const uid = useId()
  const [focus, setFocus] = useState<QuickSettingsState['focus']>(null)
  const [notifications, setNotifications] = useState(true)
  const [chan, setChan] = useState<Record<string, boolean>>(() => Object.fromEntries(channels.map((c) => [c.id, !!c.defaultOn])))
  const [presenting, setPresenting] = useState(false)
  const [volume, setVolume] = useState(defaultVolume)
  const [textSize, setTextSize] = useState(defaultTextSize)
  const [detail, setDetail] = useState<Detail>(null)
  const [draft, setDraft] = useState({ mode: focusModes[0]?.id ?? '', minutes: focusModes[0]?.defaultMinutes ?? 30 })
  const triggers = useRef<Record<string, HTMLButtonElement | null>>({})
  const back = useRef<HTMLButtonElement>(null)
  const returnTo = useRef<Detail>(null)
  const first = useRef(true)

  const notify = useRef(onStateChange)
  useEffect(() => { notify.current = onStateChange })
  useEffect(() => {
    if (first.current) { first.current = false; return }
    notify.current?.({ focus, notifications, channels: chan, presenting, volume, textSize })
  }, [focus, notifications, chan, presenting, volume, textSize])

  // Focus follows the morph: into the detail on open, back to the tile on close.
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      if (detail) back.current?.focus({ preventScroll: true })
      else if (returnTo.current) { triggers.current[returnTo.current]?.focus({ preventScroll: true }); returnTo.current = null }
    })
    return () => cancelAnimationFrame(frame)
  }, [detail])

  const startSession = (mode: string, minutes: number) => {
    setFocus({ mode, minutes, until: formatTime(new Date(Date.now() + minutes * 60000)) })
  }
  const toggleFocus = () => {
    if (focus) setFocus(null)
    else if (focusModes[0]) startSession(draft.mode || focusModes[0].id, draft.minutes)
  }
  const openDetail = (d: Exclude<Detail, null>) => {
    if (d === 'focus' && focus) setDraft({ mode: focus.mode, minutes: focus.minutes })
    setDetail(d)
  }
  const close = () => { returnTo.current = detail; setDetail(null) }
  const enabled = channels.filter((c) => chan[c.id]).length
  const activeMode = focusModes.find((f) => f.id === focus?.mode)
  const morph = reduced ? transitions.instant : transitions.morph
  // The view being left clears first; the next one fades up as the surface opens, so controls never print over tiles.
  const leave = { duration: reduced ? 0 : duration.instant }
  // The new face starts as the old one leaves, so the panel is never blank between them.
  const arrive = reduced ? transitions.instant : transitions.enter
  const surface = (key: string) => <motion.span layoutId={reduced ? undefined : `${uid}-${key}`} className={css.surface} style={{ borderRadius: 'var(--radius-panel)' }} transition={morph} aria-hidden="true" />

  const tile = (kind: 'focus' | 'notifications' | 'presenting', title: string, state: string, on: boolean, Icon: LucideIcon, toggle: () => void, wide = false) => {
    const detailKind = kind === 'presenting' ? null : kind
    return (
      <div className={css.tile} data-on={on || undefined} data-wide={wide || undefined}>
        {surface(kind)}
        {detailKind ? (
          <button ref={(el) => { triggers.current[detailKind] = el }} type="button" className={css.hit} aria-label={`${title} options`} aria-expanded={false} onClick={() => openDetail(detailKind)} />
        ) : (
          <button type="button" className={css.hit} tabIndex={-1} aria-hidden="true" onClick={toggle} />
        )}
        <motion.button type="button" role="switch" aria-checked={on} aria-label={title} className={css.orb} onClick={toggle} {...pressIcon}>
          <Icon size={iconSize.lg} aria-hidden="true" />
        </motion.button>
        <span className={css.tileText}>
          <span className={css.tileTitle}>{title}</span>
          <AnimatePresence initial={false} mode="popLayout">
            <motion.span key={state} className={css.tileState} {...fade}>{state}</motion.span>
          </AnimatePresence>
        </span>
        {detailKind && <ChevronRight className={css.more} size={iconSize.md} aria-hidden="true" />}
      </div>
    )
  }

  const detailHead = (title: string, control: ReactNode) => (
    <div className={css.detailHead}>
      <Button ref={back} variant="ghost" iconOnly aria-label="Back to quick settings" onClick={close}><ChevronLeft size={iconSize.lg} /></Button>
      <h3 className={css.detailTitle}>{title}</h3>
      {control}
    </div>
  )

  return (
    <section
      data-house
      className={cx(css.panel, className)}
      aria-label={label}
      onKeyDown={(e) => { if (e.key === 'Escape' && detail) { e.preventDefault(); e.stopPropagation(); close() } }}
    >
      <h2 className={css.title}>{label}</h2>
      <LayoutGroup id={uid}>
        <div className={css.board}>
          <AnimatePresence initial={false} mode="popLayout">
            {detail === null ? (
              <motion.div key="tiles" className={css.tiles} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: leave }} transition={arrive}>
                {tile('focus', 'Focus', focus ? `${activeMode?.label ?? 'On'} until ${focus.until}` : 'Off', !!focus, Headphones, toggleFocus, true)}
                {tile('notifications', 'Notifications', notifications ? `${enabled} of ${channels.length} channels` : 'Muted', notifications, Bell, () => setNotifications((v) => !v))}
                {tile('presenting', 'Presenting', presenting ? 'Previews hidden' : 'Off', presenting, Presentation, () => setPresenting((v) => !v))}
                <div className={css.meters}>
                  <Meter label="Alert volume" icon={<Volume2 size={iconSize.md} />} value={volume} min={0} max={100} step={1} onChange={setVolume} text={`${volume}%`} valueText={`${volume} percent`} />
                  <Meter label="Text size" icon={<AArrowUp size={iconSize.md} />} value={textSize} min={85} max={130} step={5} onChange={setTextSize} text={`${textSize}%`} valueText={`${textSize} percent`} />
                </div>
              </motion.div>
            ) : (
              <motion.div key={detail} className={css.detail} role="region" aria-label={detail === 'focus' ? 'Focus options' : 'Notification options'} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: leave }} transition={arrive}>
                {surface(detail)}
                {detail === 'focus' ? (
                  <>
                    {detailHead('Focus', null)}
                    <div className={css.modes} role="radiogroup" aria-label="Focus mode">
                      {focusModes.map((f) => (
                        <button key={f.id} type="button" role="radio" aria-checked={draft.mode === f.id} className={css.mode} onClick={() => setDraft({ mode: f.id, minutes: f.defaultMinutes })}>
                          <f.icon size={iconSize.lg} aria-hidden="true" />
                          {f.label}
                        </button>
                      ))}
                    </div>
                    <p className={css.hint}>{focusModes.find((f) => f.id === draft.mode)?.description}</p>
                    <SessionDial minutes={draft.minutes} onChange={(minutes) => setDraft((d) => ({ ...d, minutes }))} />
                    {people.length > 0 && (
                      <div className={css.people}>
                        <span className={css.faces}>{people.map((p) => <img key={p.id} src={p.avatar} alt="" className={css.avatar} />)}</span>
                        <span className={css.hint}>{people.map((p) => p.name.split(' ')[0]).join(' and ')} can still reach you</span>
                      </div>
                    )}
                    <div className={css.actions}>
                      {focus && <Button variant="ghost" onClick={() => { setFocus(null); close() }}>End session</Button>}
                      <Button className={css.grow} onClick={() => { startSession(draft.mode, draft.minutes); close() }}>{focus ? 'Update session' : 'Start session'}</Button>
                    </div>
                  </>
                ) : (
                  <>
                    {detailHead('Notifications', <Switch checked={notifications} onCheckedChange={setNotifications} aria-label="All notifications" />)}
                    <ul className={css.channels}>
                      {channels.map((c) => (
                        <li key={c.id}>
                          <Switch className={css.channel} label={c.label} description={c.description} labelPosition="start" disabled={!notifications} checked={!!chan[c.id]} onCheckedChange={(on) => setChan((s) => ({ ...s, [c.id]: on }))} />
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </LayoutGroup>
      <span className={css.sr} role="status">{`Focus ${focus ? `on until ${focus.until}` : 'off'}, notifications ${notifications ? 'on' : 'muted'}, presenting ${presenting ? 'on' : 'off'}`}</span>
    </section>
  )
}

export function QuickSettingsDemo() {
  return (
    <div data-house className={css.demo}>
      <QuickSettings />
      <p className={css.demoNote}>Sample settings. Changes stay in this preview.</p>
    </div>
  )
}
