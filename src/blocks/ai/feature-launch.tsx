'use client'
import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { AlertCircle, Check, Clock, FileText, Link2, ListChecks, Loader2, Quote, Search, ShieldCheck, Sparkles, Undo2, Wand2 } from 'lucide-react'
import { useInterval } from '../../hooks/use-timers'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { Switch } from '../../components/inputs/switch/switch'
import { cx } from '../../utilities/cx'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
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
  /** The preview in the stage. A function gets the loop time in milliseconds and should be pure. */
  demo?: ReactNode | ((time: number) => ReactNode)
  /** Loop time shown as a still frame with reduced motion. */
  posterTime?: number
}

export interface AiFeatureLaunchProps {
  /** Tour steps. The card is as tall as its tallest step. */
  steps?: LaunchStep[]
  /** Controlled step index. */
  step?: number
  /** Starting step when uncontrolled. */
  defaultStep?: number
  /** Called when the step changes from the dots, the arrow keys or autoplay. */
  onStepChange?: (index: number) => void
  /** Advance after each preview loop. Stops for good on any interaction and waits while the pointer is over the card. */
  autoPlay?: boolean
  /** Length of one preview loop in milliseconds. */
  stepDuration?: number
  /** Workspace named in the announcements. */
  workspaceName?: string
  /** Members the setting applies to. */
  memberCount?: number
  /** When false the switch is disabled and the note says only admins can change it. */
  canManage?: boolean
  /** Controlled workspace setting. */
  enabled?: boolean
  /** Starting setting when uncontrolled. */
  defaultEnabled?: boolean
  /** Saves the setting. Toggling again aborts the signal and reverts; a rejection reverts and shows an error. Simulated when omitted. */
  onEnabledChange?: (enabled: boolean, signal: AbortSignal) => Promise<void> | void
  /** Primary action. The button shows a spinner while the promise runs. Simulated when omitted. */
  onTry?: (signal: AbortSignal) => Promise<void> | void
  /** Secondary action. Simulated when omitted. */
  onLearnMore?: () => void
  /** Model credited in the footer. */
  modelName?: string
  /** 14px mark before the model name. */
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

const original = "The pricing page is nearly done. Could someone double-check the numbers before Friday's launch?"
const rewritten = "The pricing page is almost ready. Can someone verify the numbers before Friday's launch?"

function RewriteDemo({ t }: { t: number }) {
  const selecting = t >= 1200 && t < 2400
  const thinking = t >= 2400 && t < 3200
  const writing = t >= 3200 && t < 6000
  return (
    <div className={styles.doc}>
      <div className={styles.docHead}>
        <span className={styles.docName}><FileText size={14} aria-hidden="true" /> Q4 launch notes</span>
        <span className={styles.docMeta}>Edited just now</span>
      </div>
      <p className={styles.docBody}>
        {writing ? streamed(rewritten, t, 3200, 160) : thinking ? <span className={styles.working}>Rewriting</span> : selecting ? <mark className={styles.sel}>{original}</mark> : original}
      </p>
      <span className={styles.tool} data-show={(t >= 1900 && t < 2400) || undefined}><Sparkles size={12} aria-hidden="true" /> Rewrite</span>
    </div>
  )
}

const thread = [
  { who: 'Maya Chen', text: 'Pricing numbers need one more check.' },
  { who: 'Leo Park', text: 'Launch is moving to Friday.' },
  { who: 'Ana Ruiz', text: 'I can own the final copy.' },
]
const summary = 'Launch moves to Friday. Pricing needs a check. Ana owns the final copy.'

function SummarizeDemo({ t }: { t: number }) {
  return (
    <div className={styles.doc}>
      <div className={styles.docHead}>
        <span className={styles.docName}><Quote size={14} aria-hidden="true" /> Launch thread</span>
        <span className={styles.chipBtn} data-on={t >= 2000 || undefined}>Summarize</span>
      </div>
      <ul className={styles.thread}>
        {thread.map((m, i) => (
          <li key={m.who} data-show={t >= 200 + i * 500 || undefined}>
            <img src={v2Avatar(m.who)} alt="" width={20} height={20} /> <b>{m.who.split(' ')[0]}</b> {m.text}
          </li>
        ))}
      </ul>
      <p className={styles.sum}>{t >= 2600 && t < 3200 ? <span className={styles.working}>Summarizing</span> : streamed(summary, t, 3200, 160)}</p>
    </div>
  )
}

const question = 'When does the launch happen?'
const answer = 'The launch is on Friday. Pricing numbers still need a check.'

function AskDemo({ t }: { t: number }) {
  return (
    <div className={styles.doc}>
      <div className={styles.docHead}>
        <span className={styles.docName}><Search size={14} aria-hidden="true" /> {typed(question, t, 300, 55) || 'Ask a question'}</span>
      </div>
      <p className={styles.docBody}>{t >= 2300 && t < 3000 ? <span className={styles.working}>Reading docs</span> : streamed(answer, t, 3000, 160)}</p>
      <span className={styles.source} data-show={t >= 4600 || undefined}><FileText size={12} aria-hidden="true" /> Q4 launch notes</span>
    </div>
  )
}

export const sampleLaunchSteps: LaunchStep[] = [
  {
    id: 'rewrite',
    title: 'Rewrite anything in place',
    description: "Rewrite selected text in your team's voice.",
    benefits: [
      { icon: Wand2, label: 'Fixes tone, clarity and grammar' },
      { icon: Link2, label: 'Keeps your links and formatting' },
      { icon: Undo2, label: 'Undo any change in one keystroke' },
    ],
    demo: (t) => <RewriteDemo t={t} />,
    posterTime: 0,
  },
  {
    id: 'summarize',
    title: 'Catch up on any thread',
    description: 'Summarize long threads into decisions and owners.',
    benefits: [
      { icon: ListChecks, label: 'Pulls out decisions and owners' },
      { icon: Clock, label: 'Cuts reading time to under a minute' },
      { icon: Quote, label: 'Links each point to its message' },
    ],
    demo: (t) => <SummarizeDemo t={t} />,
    posterTime: 5200,
  },
  {
    id: 'ask',
    title: 'Ask your workspace',
    description: 'Get answers from your docs, with sources.',
    benefits: [
      { icon: Search, label: 'Searches docs and threads together' },
      { icon: FileText, label: 'Cites the pages it used' },
      { icon: ShieldCheck, label: "Respects each person's access" },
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

const ClaudeMark = () => (
  <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
    <path d="M8 1.5v13M1.5 8h13M3.4 3.4l9.2 9.2M12.6 3.4l-9.2 9.2" />
  </svg>
)

/** An in product launch card: a looping mini demo, a three step tour, a workspace switch and two actions. Everything is simulated until you connect callbacks. */
export function AiFeatureLaunch({
  steps = sampleLaunchSteps,
  step,
  defaultStep = 0,
  onStepChange,
  autoPlay = true,
  stepDuration = 6400,
  workspaceName = 'Halcyon',
  memberCount = 48,
  canManage = true,
  enabled,
  defaultEnabled = false,
  onEnabledChange,
  onTry,
  onLearnMore,
  modelName = 'Claude Sonnet 5.5',
  modelMark,
  enableLabel = 'Enable for my workspace',
  tryLabel = 'Try it now',
  learnMoreLabel = 'Learn more',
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

  const dotKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const to = e.key === 'ArrowRight' ? (at + 1) % steps.length : e.key === 'ArrowLeft' ? (at + steps.length - 1) % steps.length : e.key === 'Home' ? 0 : e.key === 'End' ? steps.length - 1 : -1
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
      setMessage(next ? `AI is on for all ${memberCount} members of ${workspaceName}${onEnabledChange ? '' : ' (simulated)'}.` : `AI is off for ${workspaceName}${onEnabledChange ? '' : ' (simulated)'}.`)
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
      if (!ctl.signal.aborted) setMessage(onTry ? 'Opened.' : 'Simulated: the editor would open here.')
    } catch {
      if (!ctl.signal.aborted) setMessage('Could not open. Try again.')
    } finally {
      if (!ctl.signal.aborted) setTrying(false)
    }
  }
  const learn = () => {
    if (onLearnMore) onLearnMore()
    else setMessage('Simulated: the docs would open here.')
  }

  const note = !canManage
    ? `Only admins can change this. Turns on AI for all ${memberCount} members.`
    : pending !== null
      ? 'Saving'
      : noteState === 'saved'
        ? shown
          ? `On for all ${memberCount} members`
          : 'Off for your workspace'
        : noteState === 'error'
          ? 'Could not save. Try again.'
          : `Admins only. Turns on AI for all ${memberCount} members.`
  const noteId = `${uid}-note`
  const labelId = `${uid}-label`
  const stage = steps[at].demo
  const current = steps[at]

  return (
    <section ref={root} className={cx(styles.root, className)} aria-label={current.title} onPointerEnter={() => setHover(true)} onPointerLeave={() => setHover(false)} onKeyDownCapture={() => setTouched(true)}>
      <div className={styles.card}>
        <div className={styles.stageWrap}>
        <div className={styles.stage} aria-hidden="true">
          <div key={current.id} className={styles.demo}>
            {typeof stage === 'function' ? stage(clock) : stage}
          </div>
        </div>
        <div className={styles.dots} role="group" aria-label="Tour" onKeyDown={dotKey}>
          {steps.map((s, i) => (
            <button key={s.id} type="button" className={styles.dot} data-on={i === at || undefined} aria-label={`Step ${i + 1} of ${steps.length}: ${s.title}`} aria-current={i === at ? 'step' : undefined} tabIndex={i === at ? 0 : -1} onClick={() => go(i, true)}>
              <span className={styles.bead}>
                <span className={styles.beadFill} style={{ transform: `scaleX(${i === at ? progress : 0})` }} />
              </span>
            </button>
          ))}
        </div>
        </div>

        <div className={styles.copy}>
          {steps.map((s, i) => (
            <div key={s.id} className={styles.stepCopy} data-on={i === at || undefined} aria-hidden={i !== at} inert={i !== at}>
              <h3 className={styles.title}>{s.title}</h3>
              <p className={styles.desc}>{s.description}</p>
              <ul className={styles.benefits}>
                {s.benefits.map((b) => (
                  <li key={b.label}>
                    <b.icon size={16} aria-hidden={true} />
                    {b.label}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className={styles.setting}>
          <div className={styles.settingRow}>
            <span id={labelId} className={styles.settingLabel}>{enableLabel}</span>
            <Switch checked={shown} disabled={!canManage} aria-labelledby={labelId} aria-describedby={noteId} onCheckedChange={(v) => void toggle(v)} />
          </div>
          <p id={noteId} className={styles.note} data-state={pending !== null ? 'saving' : noteState} data-busy={pending !== null || undefined}>
            {noteState === 'saved' && pending === null && <Check size={13} aria-hidden="true" />}
            {noteState === 'error' && pending === null && <AlertCircle size={13} aria-hidden="true" />}
            {note}
          </p>
        </div>

        <div className={styles.foot}>
          <span className={styles.credit}>
            <span className={styles.creditMark}>{modelMark ?? <ClaudeMark />}</span>
            Runs on {modelName}
          </span>
          <span className={styles.actions}>
            <button type="button" className={styles.ghost} onClick={learn}>{learnMoreLabel}</button>
            <button type="button" className={styles.primary} onClick={() => void tryIt()} aria-busy={trying}>
              {trying && <Loader2 size={14} className={styles.spin} aria-hidden="true" />}
              {tryLabel}
            </button>
          </span>
        </div>
        <p className={styles.status} role="status" aria-live="polite">{message}</p>
      </div>
    </section>
  )
}

/** The launch card with an `isAdmin` prop, kept for existing imports. */
export function FeatureLaunch({ isAdmin = true, canManage, ...rest }: FeatureLaunchProps) {
  return <AiFeatureLaunch canManage={canManage ?? isAdmin} {...rest} />
}
