'use client'
import { iconSize } from '../../design-system/tokens/tokens'
import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { AlertCircle, Check, FileText, Gauge, History, Layers, ListChecks, Lock, MapPin, Quote, Ruler, Search, Sparkles, Tag } from 'lucide-react'
import { useInterval } from '../../hooks/use-timers'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { Switch } from '../../components/inputs/switch/switch'
import { Button } from '../../components/actions/button/button'
import { cx } from '../../utilities/cx'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import { cutSlice, streakMark, strewnField } from './feature-launch-art'
import styles from './feature-launch.module.css'

export interface LaunchBenefit {
  icon: LucideIcon
  label: string
}

export interface LaunchStep {
  id: string
  title: string
  description: string
  benefits: LaunchBenefit[]
  /** The preview beside the index. A function gets the loop time in milliseconds and should be pure. */
  demo?: ReactNode | ((time: number) => ReactNode)
  /** Loop time shown as a still frame with reduced motion. */
  posterTime?: number
}

export interface AiFeatureLaunchProps {
  /** Tour steps. The text area is as tall as its tallest step. */
  steps?: LaunchStep[]
  /** Controlled step index. */
  step?: number
  /** Starting step when uncontrolled. */
  defaultStep?: number
  /** Called when the step changes from the index, the arrow keys or autoplay. */
  onStepChange?: (index: number) => void
  /** Advance after each preview loop. Stops for good on any interaction and waits while the pointer is over the card. */
  autoPlay?: boolean
  /** Length of one preview loop in milliseconds. */
  stepDuration?: number
  /** Society named in the announcements. */
  workspaceName?: string
  /** Members the setting applies to. */
  memberCount?: number
  /** When false the switch is disabled and the note says only stewards can change it. */
  canManage?: boolean
  /** Controlled society setting. */
  enabled?: boolean
  /** Starting setting when uncontrolled. */
  defaultEnabled?: boolean
  /** Saves the setting. Toggling again aborts the signal and reverts; a rejection reverts and shows an error. Simulated when omitted. */
  onEnabledChange?: (enabled: boolean, signal: AbortSignal) => Promise<void> | void
  /** Primary action. The button shows a spinner while the promise runs. Simulated when omitted. */
  onTry?: (signal: AbortSignal) => Promise<void> | void
  /** Secondary action. Simulated when omitted. */
  onLearnMore?: () => void
  /** Reader model credited in the footer. */
  modelName?: string
  /** Small mark before the model name. */
  modelMark?: ReactNode
  /** Switch label. */
  enableLabel?: string
  /** Primary action label. */
  tryLabel?: string
  /** Secondary action label. */
  learnMoreLabel?: string
  /** Extra class on the root card. */
  className?: string
}

export interface FeatureLaunchProps extends AiFeatureLaunchProps {
  /** Alias of canManage. */
  isAdmin?: boolean
}

const typed = (text: string, t: number, start: number, per: number) => text.slice(0, Math.max(0, Math.min(text.length, Math.floor((t - start) / per))))
const streamed = (text: string, t: number, start: number, per: number) => text.split(' ').slice(0, Math.max(0, Math.floor((t - start) / per) * 3)).join(' ')

const original = 'Dark stone, fist sized, found by the dry creek bed. Heavy for its size and a magnet sticks hard. Crust looks fresh, maybe from the spring fall?'
const rewritten = 'Fist-sized dark stone, found by the dry creek bed. Dense for its size and strongly magnetic. A thin fusion crust suggests a recent fall.'

function TidyDemo({ t }: { t: number }) {
  const selecting = t >= 1200 && t < 2400
  const thinking = t >= 2400 && t < 3200
  const writing = t >= 3200 && t < 6000
  return (
    <div className={styles.doc}>
      <div className={styles.docHead}>
        <span className={styles.docName}><FileText size={iconSize.sm} aria-hidden="true" /> Field note 0417</span>
        <span className={styles.docMeta}>Saved 4 min ago</span>
      </div>
      <div className={styles.noteRow}>
        <span className={styles.slice} aria-hidden="true" dangerouslySetInnerHTML={{ __html: cutSlice }} />
        <p className={styles.docBody}>
          {writing ? streamed(rewritten, t, 3200, 160) : thinking ? <span className={styles.working}>Tidying the note</span> : selecting ? <mark className={styles.sel}>{original}</mark> : original}
        </p>
      </div>
      <span className={styles.tool} data-show={(t >= 1900 && t < 2400) || undefined}><Sparkles size={iconSize.xs} aria-hidden="true" /> Tidy</span>
    </div>
  )
}

const thread = [
  { who: 'Orla Venn', text: 'The Karoo piece needs a second cut for typing.' },
  { who: 'Tobias Lindqvist', text: 'The lab slot moves to Thursday.' },
  { who: 'Idris Okafor', text: 'I can write up the weights.' },
]
const summary = 'Lab slot moves to Thursday. Karoo piece needs a second cut. Idris writes up the weights.'

function DigestDemo({ t }: { t: number }) {
  return (
    <div className={styles.doc}>
      <div className={styles.docHead}>
        <span className={styles.docName}><Quote size={iconSize.sm} aria-hidden="true" /> Typing committee thread</span>
        <span className={styles.chipBtn} data-on={t >= 2000 || undefined}>Digest</span>
      </div>
      <ul className={styles.thread}>
        {thread.map((m, i) => (
          <li key={m.who} data-show={t >= 200 + i * 500 || undefined}>
            <img src={v2Avatar(m.who)} alt="" width={20} height={20} /> <b>{m.who.split(' ')[0]}</b> {m.text}
          </li>
        ))}
      </ul>
      <p className={styles.sum}>{t >= 2600 && t < 3200 ? <span className={styles.working}>Writing the digest</span> : streamed(summary, t, 3200, 160)}</p>
    </div>
  )
}

const question = 'Where was the heaviest find logged?'
const answer = 'The heaviest find is a 14.2 kg stone from Ebbwater Flats, logged in March. Its class is still pending.'

function AskDemo({ t }: { t: number }) {
  return (
    <div className={styles.doc}>
      <div className={styles.docHead}>
        <span className={styles.docName}><Search size={iconSize.sm} aria-hidden="true" /> {typed(question, t, 300, 55) || 'Ask the register'}</span>
      </div>
      <p className={styles.docBody}>{t >= 2300 && t < 3000 ? <span className={styles.working}>Reading the register</span> : streamed(answer, t, 3000, 160)}</p>
      <span className={styles.source} data-show={t >= 4600 || undefined}>
        <span className={styles.field} aria-hidden="true" dangerouslySetInnerHTML={{ __html: strewnField }} />
        Entry 0212
      </span>
    </div>
  )
}

export const sampleLaunchSteps: LaunchStep[] = [
  {
    id: 'tidy',
    title: 'Tidy a field note',
    description: 'Select rough notes and the reader rewrites them in the society style.',
    benefits: [
      { icon: Ruler, label: 'Converts mixed units to metric' },
      { icon: MapPin, label: 'Keeps the find spot and its grid reference' },
      { icon: History, label: 'Every rewrite stays in the note history' },
    ],
    demo: (t) => <TidyDemo t={t} />,
    posterTime: 0,
  },
  {
    id: 'digest',
    title: 'Digest a committee thread',
    description: 'Long typing threads become decisions and owners.',
    benefits: [
      { icon: ListChecks, label: 'Lists decisions and who owns them' },
      { icon: Gauge, label: 'Shrinks forty messages to five lines' },
      { icon: Quote, label: 'Links each line to its message' },
    ],
    demo: (t) => <DigestDemo t={t} />,
    posterTime: 5200,
  },
  {
    id: 'ask',
    title: 'Ask the register',
    description: 'Get answers from past finds and lab reports, with the entry cited.',
    benefits: [
      { icon: Layers, label: 'Reads finds and lab reports together' },
      { icon: Tag, label: 'Names the register entries it used' },
      { icon: Lock, label: 'Skips finds the owner marked private' },
    ],
    demo: (t) => <AskDemo t={t} />,
    posterTime: 5200,
  },
]

function wait(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const id = window.setTimeout(resolve, ms)
    signal.addEventListener('abort', () => {
      window.clearTimeout(id)
      reject(new DOMException('Aborted', 'AbortError'))
    })
  })
}

const StreakMark = () => <span className={styles.markSvg} aria-hidden="true" dangerouslySetInnerHTML={{ __html: streakMark }} />

/** A launch card for the society register: a numbered tour with the society switch on the left, a looping mini demo and its benefits on the right, one action in the header and a second in the footer. Everything is simulated until you connect callbacks. */
export function AiFeatureLaunch({
  steps = sampleLaunchSteps,
  step,
  defaultStep = 0,
  onStepChange,
  autoPlay = true,
  stepDuration = 6400,
  workspaceName = 'Cinder Hollow Society',
  memberCount = 62,
  canManage = true,
  enabled,
  defaultEnabled = false,
  onEnabledChange,
  onTry,
  onLearnMore,
  modelName = 'Perihelion Reader 2',
  modelMark,
  enableLabel = 'Let members use the reader',
  tryLabel = 'Start with a field note',
  learnMoreLabel = 'Compare sample results',
  className,
}: AiFeatureLaunchProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const root = useRef<HTMLElement>(null)
  const [inner, setInner] = useState(defaultStep)
  const at = Math.min(step ?? inner, steps.length - 1)
  const [time, setTime] = useState(0)
  const [visible, setVisible] = useState(true)
  const [hover, setHover] = useState(false)
  const [touched, setTouched] = useState(false)
  const [saved, setSaved] = useState(defaultEnabled)
  const [pending, setPending] = useState<boolean | null>(null)
  const [noteState, setNoteState] = useState<'idle' | 'saved' | 'error'>('idle')
  const [trying, setTrying] = useState(false)
  const [message, setMessage] = useState('')
  const saving = useRef<AbortController | null>(null)
  const trial = useRef<AbortController | null>(null)
  const on = enabled ?? saved
  const shown = pending ?? on
  const running = visible && !hover && !reduced

  useEffect(() => {
    const node = root.current
    if (!node || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting))
    io.observe(node)
    return () => io.disconnect()
  }, [])
  useEffect(() => () => {
    saving.current?.abort()
    trial.current?.abort()
  }, [])

  const go = useCallback(
    (to: number, byUser: boolean) => {
      if (byUser) setTouched(true)
      setTime(0)
      if (step === undefined) setInner(to)
      onStepChange?.(to)
    },
    [step, onStepChange],
  )

  useInterval(() => {
    const next = time + 40
    if (next < stepDuration) setTime(next)
    else if (autoPlay && !touched && steps.length > 1) go((at + 1) % steps.length, false)
    else setTime(0)
  }, running ? 40 : null)

  const clock = reduced ? (steps[at].posterTime ?? stepDuration * 0.6) : time
  const progress = reduced || touched || !autoPlay ? 0 : time / stepDuration

  const indexKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const next = e.key === 'ArrowRight' || e.key === 'ArrowDown'
    const prev = e.key === 'ArrowLeft' || e.key === 'ArrowUp'
    const to = next ? (at + 1) % steps.length : prev ? (at + steps.length - 1) % steps.length : e.key === 'Home' ? 0 : e.key === 'End' ? steps.length - 1 : -1
    if (to < 0) return
    e.preventDefault()
    go(to, true)
    e.currentTarget.querySelectorAll<HTMLButtonElement>('button')[to]?.focus()
  }

  const toggle = async (next: boolean) => {
    if (pending !== null) {
      saving.current?.abort()
      setPending(null)
      setNoteState('idle')
      setMessage('Save cancelled.')
      return
    }
    const ctl = new AbortController()
    saving.current = ctl
    setPending(next)
    setNoteState('idle')
    setMessage(onEnabledChange ? 'Saving.' : 'Saving. This is simulated, nothing is stored.')
    try {
      if (onEnabledChange) await onEnabledChange(next, ctl.signal)
      else await wait(900, ctl.signal)
      if (ctl.signal.aborted) return
      setSaved(next)
      setPending(null)
      setNoteState('saved')
      setMessage(next ? `The reader is on for all ${memberCount} members of ${workspaceName}${onEnabledChange ? '' : ' (simulated)'}.` : `The reader is off for ${workspaceName}${onEnabledChange ? '' : ' (simulated)'}.`)
    } catch {
      if (ctl.signal.aborted) return
      setPending(null)
      setNoteState('error')
      setMessage('Could not save. The setting was not changed.')
    }
  }

  const tryIt = async () => {
    trial.current?.abort()
    const ctl = new AbortController()
    trial.current = ctl
    setTrying(true)
    try {
      if (onTry) await onTry(ctl.signal)
      else await wait(800, ctl.signal)
      if (!ctl.signal.aborted) setMessage(onTry ? 'Opened.' : 'Simulated: the field note editor would open here.')
    } catch {
      if (!ctl.signal.aborted) setMessage('Could not open. Try again.')
    } finally {
      if (!ctl.signal.aborted) setTrying(false)
    }
  }
  const learn = () => {
    if (onLearnMore) onLearnMore()
    else setMessage('Simulated: the sample comparison would open here.')
  }

  const note = !canManage
    ? 'Only stewards can change this setting.'
    : pending !== null
      ? 'Saving'
      : noteState === 'saved'
        ? shown
          ? 'Switched on for everyone'
          : 'Switched off'
        : noteState === 'error'
          ? 'Could not save. Try again.'
          : 'Stewards only. Applies to the whole society.'
  const noteId = `${uid}-note`
  const labelId = `${uid}-label`
  const stage = steps[at].demo
  const current = steps[at]

  return (
    <section ref={root} data-house className={cx(styles.root, className)} aria-label={current.title} onPointerEnter={() => setHover(true)} onPointerLeave={() => setHover(false)} onKeyDownCapture={() => setTouched(true)}>
      <div className={styles.card}>
        <header className={styles.head}>
          <h3 className={styles.heading}>New in the register</h3>
          <span className={styles.actions}>
            <Button type="button" variant="primary" onClick={() => void tryIt()} loading={trying}>
              {tryLabel}
            </Button>
          </span>
        </header>

        <div className={styles.body}>
          <div className={styles.side}>
          <div className={styles.index} role="group" aria-label="Tour" onKeyDown={indexKey}>
            {steps.map((s, i) => (
              // reuse-ok: each tour step is a full-width row with its own autoplay progress rule, all one hit area
              <button key={s.id} type="button" className={styles.entry} data-on={i === at || undefined} aria-label={`${i + 1} ${s.title}, step ${i + 1} of ${steps.length}`} aria-current={i === at ? 'step' : undefined} tabIndex={i === at ? 0 : -1} onClick={() => go(i, true)}>
                <span className={styles.rule} aria-hidden="true">
                  <span className={styles.ruleFill} style={{ transform: `scaleY(${i === at ? progress : 0})` }} />
                </span>
                <span className={styles.num} aria-hidden="true">{i + 1}</span>{' '}
                <span className={styles.entryTitle} aria-hidden="true">{s.title}</span>
              </button>
            ))}
          </div>
          <div className={styles.setting}>
            <span id={labelId} className={styles.settingLabel}>{enableLabel}</span>
            <Switch checked={shown} disabled={!canManage} aria-labelledby={labelId} aria-describedby={noteId} onCheckedChange={(v) => void toggle(v)} />
            <p id={noteId} className={styles.note} data-state={pending !== null ? 'saving' : noteState} data-busy={pending !== null || undefined}>
              {noteState === 'saved' && pending === null && <Check size={iconSize.sm} aria-hidden="true" />}
              {noteState === 'error' && pending === null && <AlertCircle size={iconSize.sm} aria-hidden="true" />}
              {note}
            </p>
          </div>
          </div>

          <div className={styles.main}>
            <div className={styles.stage} aria-hidden="true">
              <div key={current.id} className={styles.demo}>
                {typeof stage === 'function' ? stage(clock) : stage}
              </div>
            </div>
            <div className={styles.copy}>
              {steps.map((s, i) => (
                <div key={s.id} className={styles.stepCopy} data-on={i === at || undefined} aria-hidden={i !== at} inert={i !== at}>
                  <h4 className={styles.title}>{s.title}</h4>
                  <p className={styles.desc}>{s.description}</p>
                  <ul className={styles.benefits}>
                    {s.benefits.map((b) => (
                      <li key={b.label}>
                        <b.icon size={iconSize.md} aria-hidden={true} />
                        {b.label}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </div>

        <footer className={styles.foot}>
          <span className={styles.credit}>
            <span className={styles.creditMark}>{modelMark ?? <StreakMark />}</span>
            Read by {modelName}
          </span>
          <Button type="button" variant="ghost" size="sm" className={styles.learn} onClick={learn}>{learnMoreLabel}</Button>
          <p className={styles.status} role="status" aria-live="polite">{message}</p>
        </footer>
      </div>
    </section>
  )
}

/** The launch card with an `isAdmin` prop, kept for existing imports. */
export function FeatureLaunch({ isAdmin = true, canManage, ...rest }: FeatureLaunchProps) {
  return <AiFeatureLaunch canManage={canManage ?? isAdmin} {...rest} />
}
