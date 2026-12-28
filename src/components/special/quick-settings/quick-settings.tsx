'use client'
import { iconSize } from '../../../design-system/tokens/tokens'
import { animate, AnimatePresence, motion, useMotionValue, useMotionValueEvent, useTransform } from 'motion/react'
import { ChevronDown, Package, Sprout, Store, Volume2, type LucideIcon } from 'lucide-react'
import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { clamp, cx } from '../../../utilities/cx'
import { v2Avatar } from '../../../utilities/arc/v2-avatars'
import { seedRow } from './quick-settings-art'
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
  { id: 'desk', label: 'Front desk', icon: Store, description: 'Only walk in visitors and packet requests get through', defaultMinutes: 60 },
  { id: 'pack', label: 'Packing', icon: Package, description: 'Holds swap offers until the batch is sealed', defaultMinutes: 40 },
  { id: 'sort', label: 'Sorting', icon: Sprout, description: 'Mutes every alert while you sort returned seed', defaultMinutes: 25 },
]
const sampleChannels: Channel[] = [
  { id: 'requests', label: 'Packet requests', description: 'When a member asks for seed', defaultOn: true },
  { id: 'swaps', label: 'Swap offers', description: 'When someone lists seed to trade', defaultOn: true },
  { id: 'rota', label: 'Rota changes', description: 'Shift swaps and cover calls' },
]
const samplePeople: Person[] = [
  { id: 'wenna', name: 'Wenna Treloar', avatar: v2Avatar('Wenna Treloar') },
  { id: 'hesper', name: 'Hesper Quill', avatar: v2Avatar('Hesper Quill') },
]

const defaultTime = (d: Date) => new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' }).format(d)
const MIN_SESSION = 5
const MAX_SESSION = 120
const SESSION_TICKS = [15, 30, 45, 60, 75, 90, 105]

/** A switch with a sliding knob. Named by the element whose id is passed as labelledBy. */
function Toggle({ checked, labelledBy, onChange, reduced }: { checked: boolean; labelledBy: string; onChange: () => void; reduced: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-labelledby={labelledBy} className={css.switch} onClick={onChange}>
      <motion.span className={css.knob} animate={{ x: checked ? '100%' : '0%' }} transition={reduced ? transitions.instant : transitions.press} />
    </button>
  )
}

/** A thin rail that follows the pointer 1:1, rubber-bands at its edges and swells its handle while held. */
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
  const handleAt = useTransform(p, (v) => `${clamp(v, 0, 1) * 100}%`)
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
        onKeyDown={onKey}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); dragging.current = true; setHeld(true); apply(e) }}
        onPointerMove={(e) => { if (dragging.current) apply(e) }}
        onPointerUp={() => { dragging.current = false; setHeld(false); animate(stretch, 1, transitions.press); animate(p, last.current, transitions.press) }}
        onPointerCancel={() => { dragging.current = false; setHeld(false); stretch.set(1); p.set(last.current) }}
      >
        <span className={css.rail} aria-hidden="true">
          <motion.span className={css.railFill} style={{ scaleX: p }} />
        </span>
        <motion.span className={css.handle} aria-hidden="true" style={{ left: handleAt }} animate={{ scale: held && !reduced ? 1.2 : 1 }} transition={transitions.press} />
      </motion.div>
    </div>
  )
}

/** A horizontal track for the session length: counts minutes as the handle travels, resists past the ends and snaps to 5 minutes on release. */
function SessionTrack({ minutes, onChange }: { minutes: number; onChange: (m: number) => void }) {
  const reduced = useReducedMotion()
  const m = useMotionValue(minutes)
  const [shown, setShown] = useState(minutes)
  const [held, setHeld] = useState(false)
  const dragging = useRef(false)
  const track = useRef(minutes)
  useMotionValueEvent(m, 'change', (v) => setShown(Math.round(clamp(v, MIN_SESSION, MAX_SESSION))))
  useEffect(() => {
    if (dragging.current) return
    track.current = minutes
    if (reduced) { m.set(minutes); return }
    const run = animate(m, minutes, transitions.gesture)
    return () => run.stop()
  }, [minutes, m, reduced])
  const share = (v: number) => (clamp(v, MIN_SESSION, MAX_SESSION) - MIN_SESSION) / (MAX_SESSION - MIN_SESSION)
  const fill = useTransform(m, share)
  const handleAt = useTransform(m, (v) => `${share(v) * 100}%`)
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const f = (e.clientX - r.left) / r.width
    track.current = clamp(MIN_SESSION + f * (MAX_SESSION - MIN_SESSION), MIN_SESSION - 6, MAX_SESSION + 6)
    m.set(track.current)
  }
  const end = () => {
    if (!dragging.current) return
    dragging.current = false
    setHeld(false)
    const snapped = clamp(Math.round(track.current / 5) * 5, MIN_SESSION, MAX_SESSION)
    track.current = snapped
    onChange(snapped)
    if (snapped === minutes) { if (reduced) m.set(snapped); else animate(m, snapped, transitions.gesture) }
  }
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const d = { ArrowRight: 5, ArrowUp: 5, ArrowLeft: -5, ArrowDown: -5, PageUp: 15, PageDown: -15 }[e.key]
    if (d !== undefined) { e.preventDefault(); const v = clamp(minutes + d, MIN_SESSION, MAX_SESSION); track.current = v; onChange(v) }
    else if (e.key === 'Home') { e.preventDefault(); track.current = MIN_SESSION; onChange(MIN_SESSION) }
    else if (e.key === 'End') { e.preventDefault(); track.current = MAX_SESSION; onChange(MAX_SESSION) }
  }
  return (
    <div className={css.session}>
      <div className={css.meterHead}>
        <span className={css.meterLabel}>Session length</span>
        <span className={css.meterValue} aria-hidden="true">{shown} min</span>
      </div>
      <div
        className={css.track}
        role="slider"
        tabIndex={0}
        aria-label="Session length"
        aria-valuemin={MIN_SESSION}
        aria-valuemax={MAX_SESSION}
        aria-valuenow={minutes}
        aria-valuetext={`${minutes} minutes`}
        onKeyDown={onKey}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); dragging.current = true; setHeld(true); move(e) }}
        onPointerMove={(e) => { if (dragging.current) move(e) }}
        onPointerUp={end}
        onPointerCancel={end}
      >
        <span className={css.rail} aria-hidden="true">
          <motion.span className={css.railFill} style={{ scaleX: fill }} />
        </span>
        {SESSION_TICKS.map((t) => <span key={t} className={css.tick} aria-hidden="true" style={{ left: `${share(t) * 100}%` }} />)}
        <motion.span className={css.handle} aria-hidden="true" style={{ left: handleAt }} animate={{ scale: held && !reduced ? 1.2 : 1 }} transition={transitions.press} />
      </div>
      <div className={css.ends} aria-hidden="true"><span>{MIN_SESSION} min</span><span>{MAX_SESSION} min</span></div>
    </div>
  )
}

type Detail = 'focus' | 'notifications' | null

/** Settings for a volunteer's shift at the seed library desk: a timed desk session, which alerts ring, open day mode, bell volume and label size. Each row opens its options inline. */
export function QuickSettings({
  focusModes = sampleModes,
  channels = sampleChannels,
  people = samplePeople,
  defaultVolume = 60,
  defaultTextSize = 100,
  formatTime = defaultTime,
  onStateChange,
  label = 'Desk settings',
  className,
}: {
  /** Session modes offered in the session options. */
  focusModes?: FocusMode[]
  /** Alert channels toggled in the alert options. */
  channels?: Channel[]
  /** People who can still reach you during a session. */
  people?: Person[]
  /** Initial bell volume, 0 to 100. */
  defaultVolume?: number
  /** Initial label size as a percent of the base, 85 to 130. */
  defaultTextSize?: number
  /** Formats the end of a session. Defaults to a short en-US clock time. */
  formatTime?: (date: Date) => string
  /** Called with the full settings state after any change. */
  onStateChange?: (state: QuickSettingsState) => void
  /** Heading in the header band, also the panel's accessible name. */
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
  const [note, setNote] = useState('')
  const triggers = useRef<Record<string, HTMLButtonElement | null>>({})
  const first = useRef(true)

  const notify = useRef(onStateChange)
  useEffect(() => { notify.current = onStateChange })
  useEffect(() => {
    if (first.current) { first.current = false; return }
    notify.current?.({ focus, notifications, channels: chan, presenting, volume, textSize })
  }, [focus, notifications, chan, presenting, volume, textSize])

  const startSession = (mode: string, minutes: number) => {
    const until = formatTime(new Date(Date.now() + minutes * 60000))
    setFocus({ mode, minutes, until })
    setNote(`Session started until ${until}.`)
  }
  const endSession = () => { setFocus(null); setNote('Session ended.') }
  const toggleFocus = () => {
    if (focus) endSession()
    else if (focusModes[0]) startSession(focusModes[0].id, focusModes[0].defaultMinutes)
  }
  const toggleDetail = (d: Exclude<Detail, null>) => {
    if (detail === d) { setDetail(null); return }
    if (d === 'focus') {
      const m = focusModes.find((f) => f.id === focus?.mode) ?? focusModes[0]
      setDraft({ mode: m?.id ?? '', minutes: focus?.minutes ?? m?.defaultMinutes ?? 30 })
    }
    setDetail(d)
  }
  const closeDetail = (refocus = true) => {
    const d = detail
    setDetail(null)
    if (d && refocus) requestAnimationFrame(() => triggers.current[d]?.focus())
  }
  const enabled = channels.filter((c) => chan[c.id]).length
  const activeMode = focusModes.find((f) => f.id === focus?.mode)
  const shift = reduced ? transitions.instant : transitions.enter

  const disclosure = (kind: Exclude<Detail, null>, name: string, children: ReactNode) => (
    <AnimatePresence initial={false}>
      {detail === kind && (
        <motion.div
          key={kind}
          id={`${uid}-${kind}-panel`}
          className={css.drawer}
          role="region"
          aria-label={name}
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={shift}
        >
          <div className={css.drawerBody}>{children}</div>
        </motion.div>
      )}
    </AnimatePresence>
  )
  const status = (key: string, text: string) => (
    <AnimatePresence initial={false} mode="popLayout">
      <motion.span key={key + text} className={css.status} initial={reduced ? false : { opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={transitions.instant}>{text}</motion.span>
    </AnimatePresence>
  )
  const optionsButton = (kind: Exclude<Detail, null>, name: string) => (
    <button
      ref={(el) => { triggers.current[kind] = el }}
      type="button"
      className={css.options}
      aria-label={name}
      aria-expanded={detail === kind}
      aria-controls={`${uid}-${kind}-panel`}
      onClick={() => toggleDetail(kind)}
    >
      Options
      <motion.span className={css.chevron} aria-hidden="true" animate={{ rotate: detail === kind ? 180 : 0 }} transition={reduced ? transitions.instant : transitions.press}><ChevronDown size={iconSize.md} /></motion.span>
    </button>
  )
  const onRowKey = (kind: Exclude<Detail, null>) => (e: KeyboardEvent<HTMLLIElement>) => {
    if (e.key === 'Escape' && detail === kind) { e.preventDefault(); e.stopPropagation(); closeDetail() }
  }

  return (
    <section data-house className={cx(css.panel, className)} aria-label={label}>
      <div className={css.band}>
        <h2 className={css.bandTitle}>{label}</h2>
        <span className={css.bandArt} aria-hidden="true" style={{ backgroundImage: seedRow }} />
      </div>

      <ul className={css.rows}>
        <li className={css.row} onKeyDown={onRowKey('focus')}>
          <div className={css.line}>
            <span className={css.text}>
              <span id={`${uid}-focus`} className={css.rowTitle}>{activeMode ? `Desk session, ${activeMode.label}` : 'Desk session'}</span>
              <span className={css.rowSub}>{status('focus', focus ? `Until ${focus.until}` : 'Not running')}</span>
            </span>
            {optionsButton('focus', 'Session options')}
            <Toggle checked={!!focus} labelledBy={`${uid}-focus`} onChange={toggleFocus} reduced={reduced} />
          </div>
          {disclosure('focus', 'Session options', (
            <>
              <div className={css.modes} role="radiogroup" aria-label="Session mode">
                {focusModes.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    role="radio"
                    aria-checked={draft.mode === f.id}
                    className={cx(css.mode, draft.mode === f.id && css.modeOn)}
                    onClick={() => setDraft({ mode: f.id, minutes: f.defaultMinutes })}
                  >
                    <f.icon size={iconSize.md} aria-hidden="true" />
                    <span className={css.modeText}><span className={css.rowTitle}>{f.label}</span><span className={css.rowSub}>{f.description}</span></span>
                  </button>
                ))}
              </div>
              {people.length > 0 && (
                <div className={css.people} role="group" aria-label="Can still reach you">
                  <span className={css.rowSub}>Can still reach you</span>
                  <span className={css.faces}>{people.map((p) => <img key={p.id} src={p.avatar} alt={p.name} className={css.avatar} />)}</span>
                </div>
              )}
              <SessionTrack minutes={draft.minutes} onChange={(minutes) => setDraft((d) => ({ ...d, minutes }))} />
              <div className={css.actions}>
                {focus && <button type="button" className={css.ghost} onClick={() => { endSession(); closeDetail() }}>End session</button>}
                <button type="button" className={css.primary} onClick={() => { startSession(draft.mode, draft.minutes); closeDetail() }}>{focus ? 'Update session' : 'Start session'}</button>
              </div>
            </>
          ))}
        </li>

        <li className={css.row} onKeyDown={onRowKey('notifications')}>
          <div className={css.line}>
            <span className={css.text}>
              <span id={`${uid}-alerts`} className={css.rowTitle}>Desk alerts</span>
              <span className={css.rowSub}>{status('notes', notifications ? `${enabled} of ${channels.length} kinds ringing` : 'Muted')}</span>
            </span>
            {optionsButton('notifications', 'Alert options')}
            <Toggle checked={notifications} labelledBy={`${uid}-alerts`} onChange={() => { setNotifications(!notifications); setNote(notifications ? 'Desk alerts muted.' : 'Desk alerts on.') }} reduced={reduced} />
          </div>
          {disclosure('notifications', 'Alert options', (
            <ul className={css.channels}>
              {channels.map((c) => (
                <li key={c.id} className={css.channel}>
                  <span className={css.text}><span id={`${uid}-${c.id}`} className={css.rowTitle}>{c.label}</span>{c.description && <span className={css.rowSub}>{c.description}</span>}</span>
                  <Toggle checked={!!chan[c.id]} labelledBy={`${uid}-${c.id}`} onChange={() => setChan((s) => ({ ...s, [c.id]: !s[c.id] }))} reduced={reduced} />
                </li>
              ))}
            </ul>
          ))}
        </li>

        <li className={css.row}>
          <div className={css.line}>
            <span className={css.text}>
              <span id={`${uid}-open`} className={css.rowTitle}>Open day mode</span>
              <span className={css.rowSub}>{status('open', presenting ? 'On' : 'Off')}</span>
            </span>
            <Toggle checked={presenting} labelledBy={`${uid}-open`} onChange={() => { setPresenting(!presenting); setNote(presenting ? 'Open day mode off.' : 'Open day mode on.') }} reduced={reduced} />
          </div>
        </li>
      </ul>

      <div className={css.meters}>
        <Meter label="Bell volume" icon={<Volume2 size={iconSize.md} />} value={volume} min={0} max={100} step={1} onChange={setVolume} text={`${volume}%`} valueText={`${volume} percent`} />
        <Meter label="Label size" icon={<span className={css.aa}>Aa</span>} value={textSize} min={85} max={130} step={5} onChange={setTextSize} text={<><span className={css.aaScaled} style={{ fontSize: `calc(var(--text-base) * ${textSize / 100})` }}>Aa</span>{textSize}%</>} valueText={`${textSize} percent`} />
      </div>
      <span className={css.sr} role="status" aria-live="polite">{note}</span>
    </section>
  )
}

/** A seed library desk shift with the settings panel in place. Every control is live; nothing starts on its own. */
export function QuickSettingsDemo() {
  return (
    <div data-house className={css.demo}>
      <div className={css.demoContext}>
        <p className={css.demoPlace}>Seed library desk</p>
        <p className={css.demoMetaText}>Saturday shift · sample workspace</p>
      </div>
      <QuickSettings />
      <p className={css.demoNote}>Sample settings. Changes stay in this preview.</p>
    </div>
  )
}
