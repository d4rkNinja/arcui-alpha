'use client'
import { iconSize } from '../../design-system/tokens/tokens'
import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import type { LucideIcon } from 'lucide-react'
import { AlertCircle, Check, Hash, Languages, Link2, ListChecks, Lock, MessagesSquare, Pause, Play, Search, ShieldCheck, Sparkles, Undo2, Users, Wand2 } from 'lucide-react'
import { useInterval } from '../../hooks/use-timers'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { transitions } from '../../design-system/motion/presets'
import { Switch } from '../../components/inputs/switch/switch'
import { Button } from '../../components/actions/button/button'
import { TextShimmer } from '../../components/typography/text-shimmer/text-shimmer'
import { cx } from '../../utilities/cx'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import { ProviderMark } from './agent-approvals-marks'
import { FeatureTry, hasTrial } from './feature-launch-try'
import { useKeepFocus } from '../../components/ai/sim/sim'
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
  /** The preview above the copy. A function gets the loop time in milliseconds and should be pure. */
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
  /** Called when the step changes from the dots, a swipe, the arrow keys or autoplay. */
  onStepChange?: (index: number) => void
  /** Advance after each preview loop. Stops for good on any interaction and waits while the pointer is over the card. The preview itself keeps looping. */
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

const original = 'hey all, the export thing is mostly done, we still need to check big files tho and maybe ship thursday?'
const rewritten = 'The export work is mostly done. We still need to test large files, and we plan to ship on Thursday.'

function RewriteDemo({ t }: { t: number }) {
  const selecting = t >= 1000 && t < 2200
  const thinking = t >= 2200 && t < 3000
  return (
    <div className={styles.doc}>
      <div className={styles.docHead}>
        <span className={styles.docName}>Weekly update</span>
        <span className={styles.pill} data-on={(t >= 1600 && t < 3000) || undefined}><Wand2 size={iconSize.sm} aria-hidden="true" />Rewrite</span>
      </div>
      <p className={styles.docBody}>
        {t >= 3000 ? streamed(rewritten, t, 3000, 160) : thinking ? <TextShimmer>Rewriting your draft</TextShimmer> : selecting ? <mark className={styles.sel}>{original}</mark> : original}
      </p>
    </div>
  )
}

const thread = [
  { who: 'Maya Chen', text: 'Can we move the launch to Tuesday?' },
  { who: 'Leo Park', text: 'Tuesday works. I will update the notes.' },
  { who: 'Priya Raman', text: 'Are we offering the annual discount?' },
]
const summary = 'Launch moves to Tuesday. Leo updates the notes. The annual discount is still open.'

function DigestDemo({ t }: { t: number }) {
  return (
    <div className={styles.doc}>
      <div className={styles.docHead}>
        <span className={styles.docName}><Hash size={iconSize.sm} aria-hidden="true" />launch<span className={styles.docMeta}>42 replies</span></span>
        <span className={styles.pill} data-on={(t >= 2000 && t < 3200) || undefined}><Sparkles size={iconSize.sm} aria-hidden="true" />Summarize</span>
      </div>
      {t < 2600 ? (
        <ul className={styles.thread}>
          {thread.map((m, i) => (
            <li key={m.who} data-show={t >= 100 + i * 400 || undefined}>
              <img src={v2Avatar(m.who)} alt="" width={20} height={20} /><b>{m.who.split(' ')[0]}</b><span>{m.text}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className={styles.docBody}>{t < 3200 ? <TextShimmer>Reading the thread</TextShimmer> : streamed(summary, t, 3200, 160)}</p>
      )}
    </div>
  )
}

const question = 'When does the Northwind contract renew?'
const answer = 'It renews on June 30. Priya owns the renewal and the draft quote is in review.'

function AskDemo({ t }: { t: number }) {
  return (
    <div className={styles.doc}>
      <div className={styles.docHead}>
        <span className={styles.docName}><Search size={iconSize.sm} aria-hidden="true" /><span>{typed(question, t, 200, 45) || 'Ask your workspace'}</span></span>
      </div>
      <p className={styles.docBody}>{t >= 2200 && t < 2900 ? <TextShimmer>Searching the workspace</TextShimmer> : streamed(answer, t, 2900, 160)}</p>
      <span className={styles.source} data-show={t >= 4600 || undefined}><Link2 size={iconSize.sm} aria-hidden="true" />Renewals tracker</span>
    </div>
  )
}

export const sampleLaunchSteps: LaunchStep[] = [
  {
    id: 'rewrite',
    title: 'Rewrite in place',
    description: 'Select a rough draft and get a clear version where you wrote it.',
    benefits: [
      { icon: Wand2, label: 'Shorten, clarify or change the tone' },
      { icon: Languages, label: 'Translate without leaving the page' },
      { icon: Undo2, label: 'Undo brings your words straight back' },
    ],
    demo: (t) => <RewriteDemo t={t} />,
    posterTime: 0,
  },
  {
    id: 'digest',
    title: 'Catch up on a thread',
    description: 'See the decisions and open questions without reading every reply.',
    benefits: [
      { icon: MessagesSquare, label: 'Turns a long thread into a few lines' },
      { icon: ListChecks, label: 'Names decisions, owners and dates' },
      { icon: Link2, label: 'Each point links to its message' },
    ],
    demo: (t) => <DigestDemo t={t} />,
    posterTime: 5800,
  },
  {
    id: 'ask',
    title: 'Ask your workspace',
    description: 'Get an answer from your docs and projects, with the source.',
    benefits: [
      { icon: Users, label: 'Reads docs, projects and threads' },
      { icon: ShieldCheck, label: 'Shows which pages it used' },
      { icon: Lock, label: 'Only sees what you can already open' },
    ],
    demo: (t) => <AskDemo t={t} />,
    posterTime: 5800,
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


/** A launch card for an AI feature: a looping mini demo above a short tour, benefit rows, a workspace switch and two actions. Everything is simulated until you connect callbacks. */
export function AiFeatureLaunch({
  steps = sampleLaunchSteps,
  step,
  defaultStep = 0,
  onStepChange,
  autoPlay = true,
  stepDuration = 6400,
  workspaceName = 'Northwind',
  memberCount = 24,
  canManage = true,
  enabled,
  defaultEnabled = false,
  onEnabledChange,
  onTry,
  onLearnMore,
  modelName = 'Atlas Large',
  modelMark,
  enableLabel = 'Enable for my workspace',
  tryLabel = 'Try it now',
  learnMoreLabel = 'Learn more',
  className,
}: AiFeatureLaunchProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const root = useRef<HTMLElement>(null)
  const hold = useKeepFocus<HTMLElement>()
  const setRoot = useCallback((el: HTMLElement | null) => {
    root.current = el
    hold(el)
  }, [hold])
  const [inner, setInner] = useState(defaultStep)
  const at = Math.min(step ?? inner, steps.length - 1)
  const [time, setTime] = useState(0)
  const [visible, setVisible] = useState(true)
  const [hover, setHover] = useState(false)
  const [dir, setDir] = useState(1)
  const [touched, setTouched] = useState(false)
  const [saved, setSaved] = useState(defaultEnabled)
  const [pending, setPending] = useState<boolean | null>(null)
  const [noteState, setNoteState] = useState<'idle' | 'saved' | 'error'>('idle')
  const [trying, setTrying] = useState(false)
  // The looping preview can be held still, and swapped for a trial the visitor drives.
  const [held, setHeld] = useState(false)
  const [live, setLive] = useState(false)
  const [message, setMessage] = useState('')
  const saving = useRef<AbortController | null>(null)
  const trial = useRef<AbortController | null>(null)
  const on = enabled ?? saved
  const shown = pending ?? on
  const running = visible && !reduced && !held && !live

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
      setMessage('')
      setDir(to > at || (at === steps.length - 1 && to === 0) ? 1 : -1)
      if (step === undefined) setInner(to)
      onStepChange?.(to)
    },
    [step, onStepChange, at, steps.length],
  )

  useInterval(() => {
    const next = time + 40
    if (next < stepDuration) setTime(next)
    else if (autoPlay && !touched && !hover && steps.length > 1) go((at + 1) % steps.length, false)
    else setTime(0)
  }, running ? 40 : null)

  const clock = reduced ? (steps[at].posterTime ?? stepDuration * 0.6) : time
  const progress = reduced || touched || hover || !autoPlay ? 0 : time / stepDuration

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
      setMessage(next ? `AI is on for all ${memberCount} members of ${workspaceName}${onEnabledChange ? '' : ' (simulated)'}.` : `AI is off for ${workspaceName}${onEnabledChange ? '' : ' (simulated)'}.`)
    } catch {
      if (ctl.signal.aborted) return
      setPending(null)
      setNoteState('error')
      setMessage('Could not save. The setting was not changed.')
    }
  }

  const tryIt = async () => {
    // Without a handler of its own, the card lets the visitor try the tool right here.
    if (!onTry && hasTrial(steps[at].id)) {
      setTouched(true)
      setLive(!live)
      setMessage(live ? 'Trial closed.' : `Try it: ${steps[at].title}. Sample only, no model is called.`)
      return
    }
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
    else setMessage('Simulated: the help page would open here.')
  }

  const note = !canManage
    ? 'Only admins can change this setting.'
    : pending !== null
      ? 'Saving'
      : noteState === 'saved'
        ? shown
          ? `On for all ${memberCount} members`
          : 'Off for this workspace'
        : noteState === 'error'
          ? 'Could not save. Try again.'
          : `Admins only. Turns on AI for all ${memberCount} members.`
  const noteId = `${uid}-note`
  const labelId = `${uid}-label`
  const stage = steps[at].demo
  const current = steps[at]

  const swipe = (offset: number) => {
    if (Math.abs(offset) < 40) return
    const to = at + (offset < 0 ? 1 : -1)
    if (to >= 0 && to < steps.length) go(to, true)
  }

  return (
    <section ref={setRoot} data-house className={cx(styles.root, className)} aria-label={current.title} onPointerEnter={() => setHover(true)} onPointerLeave={() => setHover(false)} onKeyDownCapture={() => setTouched(true)}>
      {live && hasTrial(current.id) ? (
        <div className={styles.trial} role="group" aria-label={`Try ${current.title}`}><FeatureTry id={current.id} /></div>
      ) : (
      <motion.div className={styles.stage} aria-hidden="true" drag={reduced ? false : 'x'} dragConstraints={{ left: 0, right: 0 }} dragElastic={0.2} onDragEnd={(_, info) => swipe(info.offset.x)}>
        <AnimatePresence mode="popLayout" initial={false} custom={dir}>
          <motion.div key={current.id} className={styles.demo} initial={reduced ? false : { opacity: 0, x: 32 * dir }} animate={{ opacity: 1, x: 0 }} exit={reduced ? { opacity: 0 } : { opacity: 0, x: -32 * dir }} transition={reduced ? transitions.instant : transitions.enter}>
            {typeof stage === 'function' ? stage(clock) : stage}
          </motion.div>
        </AnimatePresence>
      </motion.div>
      )}

      <div className={styles.dots} role="group" aria-label="Tour" onKeyDown={indexKey}>
        {steps.map((s, i) => (
          // reuse-ok: a tour dot that stretches into its own progress bar
          <button key={s.id} type="button" className={styles.dot} data-on={i === at || undefined} aria-label={`${s.title}, step ${i + 1} of ${steps.length}`} aria-current={i === at ? 'step' : undefined} tabIndex={i === at ? 0 : -1} onClick={() => go(i, true)}>
            <span><i style={{ transform: `scaleX(${i !== at ? 0 : progress || 1})` }} /></span>
          </button>
        ))}
        {!reduced && !live && (
          <Button type="button" variant="ghost" size="sm" iconOnly className={styles.hold} aria-label={held ? 'Play preview' : 'Pause preview'} onClick={() => setHeld(!held)}>
            {held ? <Play size={iconSize.sm} aria-hidden="true" /> : <Pause size={iconSize.sm} aria-hidden="true" />}
          </Button>
        )}
      </div>

      <div className={styles.copy}>
        {steps.map((s, i) => (
          <div key={s.id} className={styles.stepCopy} data-on={i === at || undefined} aria-hidden={i !== at} inert={i !== at}>
            <h3 className={styles.title}>{s.title}</h3>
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

      <div className={styles.setting}>
        <span id={labelId} className={styles.settingLabel}>{enableLabel}</span>
        <Switch checked={shown} disabled={!canManage} aria-labelledby={labelId} aria-describedby={noteId} onCheckedChange={(v) => void toggle(v)} />
        <p id={noteId} className={styles.note} data-state={pending !== null ? 'saving' : noteState}>
          {noteState === 'saved' && pending === null && <Check size={iconSize.sm} aria-hidden="true" />}
          {noteState === 'error' && pending === null && <AlertCircle size={iconSize.sm} aria-hidden="true" />}
          {pending !== null ? <TextShimmer>Saving</TextShimmer> : note}
        </p>
      </div>

      <footer className={styles.foot}>
        <span className={styles.credit}>{modelMark ?? <ProviderMark provider="anthropic" size="sm" />}Runs on {modelName}</span>
        <span className={styles.actions}>
          <Button type="button" variant="secondary" onClick={learn}>{learnMoreLabel}</Button>
          <Button type="button" variant={live ? 'secondary' : 'primary'} onClick={() => void tryIt()} loading={trying}>{live ? 'Back to preview' : tryLabel}</Button>
        </span>
        <p className={styles.status} role="status" aria-live="polite">{message}</p>
      </footer>
    </section>
  )
}

/** The launch card with an `isAdmin` prop, kept for existing imports. */
export function FeatureLaunch({ isAdmin = true, canManage, ...rest }: FeatureLaunchProps) {
  return <AiFeatureLaunch canManage={canManage ?? isAdmin} {...rest} />
}
