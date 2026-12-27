'use client'
import { iconSize } from '../../design-system/tokens/tokens'
import { useId, useState } from 'react'
import type { ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowRight, Camera, Check, Gauge, Lock, Users, Zap } from 'lucide-react'
import { Checkbox } from '../../components/inputs/checkbox/checkbox'
import { Switch } from '../../components/inputs/switch/switch'
import { Button } from '../../components/actions/button/button'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useAsyncAction } from '../../hooks/use-timers'
import { transitions } from '../../design-system/motion/presets'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import { powerPathArt } from './release-readiness-art'
import styles from './release-readiness.module.css'

/** One thing the crew confirms before the array is switched on. */
export interface ReleaseCheck {
  /** Stable id, also used as the React key. */
  id: string
  /** Main line of the check. */
  title: string
  /** Supporting line under the title. */
  detail?: string
  /** Whether the check starts as confirmed. */
  done?: boolean
  /** Icon shown beside the title. */
  icon?: ReactNode
}

const sampleChecks: ReleaseCheck[] = [
  { id: 'polarity', title: 'Polarity confirmed on each string', detail: 'Three readings written on the job sheet', icon: <Zap size={iconSize.md} /> },
  { id: 'insulation', title: 'Cable insulation tested', detail: 'Result above the limit on the long run to the shed', icon: <Gauge size={iconSize.md} /> },
  { id: 'lockout', title: 'Isolator lock and label fitted', detail: 'Photo of the padlock saved to the job file', icon: <Lock size={iconSize.md} /> },
  { id: 'photos', title: 'Array photographed from the gate', detail: 'One wide shot and one close up of the rail', icon: <Camera size={iconSize.md} />, done: true },
  { id: 'owner', title: 'Farm owner shown the shutdown', detail: 'Walked from the meter box to the inverter screen', icon: <Users size={iconSize.md} /> },
]

const crew = [
  { name: 'Odalys Treharne', role: 'Wiring lead' },
  { name: 'Piers Okafor-Lund', role: 'Rail fitter' },
]

export interface ReleaseReadinessProps {
  /** Checks to confirm. Plain strings are accepted and become titles. */
  items?: (string | ReleaseCheck)[]
  /** Name of the site being switched on, shown in the title. */
  version?: string
  /** Line under the title. */
  subtitle?: string
  /** Label of the switch that sends a notice to the network operator. */
  notifyLabel?: string
  /** Whether that switch starts on. */
  notifyDefault?: boolean
  /** Called when switch-on starts. Awaited; a thrown error shows an inline alert. */
  onShip?: () => void | Promise<void>
  /** Alias of onShip. */
  onRelease?: () => void | Promise<void>
}

function normalise(items: (string | ReleaseCheck)[]): ReleaseCheck[] {
  return items.map((item, index) => (typeof item === 'string' ? { id: `${index}-${item}`, title: item } : item))
}

/** Text that drops in a few pixels and fades when its value changes. */
function Swap({ id, children }: { id: string; children: ReactNode }) {
  const reduced = useReducedMotion()
  return (
    <span className={styles.swap}>
      <AnimatePresence initial={false} mode="popLayout">
        <motion.span
          key={id}
          initial={reduced ? false : { opacity: 0, y: 5 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduced ? { opacity: 0, transition: transitions.instant } : { opacity: 0, y: -5, transition: transitions.exit }}
          transition={reduced ? transitions.instant : transitions.enter}
        >
          {children}
        </motion.span>
      </AnimatePresence>
    </span>
  )
}

/** A hand-over timeline for a ground array: crew checks run down a vertical rail, sign-off facts sit in a column on the right, and the switch-on button waits in the footer. */
export function ReleaseReadiness({
  items = sampleChecks,
  version = 'Harrow Barn',
  subtitle = 'Crew C · 9.6 kW ground array · Sample job',
  notifyLabel = 'Notify the network operator',
  notifyDefault = true,
  onShip,
  onRelease,
}: ReleaseReadinessProps) {
  const reduced = useReducedMotion()
  const baseId = useId()
  const list = normalise(items)
  const [done, setDone] = useState<string[]>(() => list.filter((c) => c.done).map((c) => c.id))
  const [notify, setNotify] = useState(notifyDefault)
  const callback = onShip ?? onRelease
  const action = useAsyncAction(callback ? async () => { await callback() } : undefined)
  const total = list.length
  const count = list.filter((c) => done.includes(c.id)).length
  const left = total - count
  const ready = total > 0 && left === 0
  const locked = action.state === 'pending' || action.state === 'done'
  const target = notifyLabel.replace(/^Notify /, '')

  const toggle = (id: string, value: boolean) => setDone((now) => (value ? [...now.filter((x) => x !== id), id] : now.filter((x) => x !== id)))
  const summary = ready ? 'Clear to switch on' : `${left} ${left === 1 ? 'check' : 'checks'} still open`

  return (
    <section className={styles.card} data-house aria-labelledby={`${baseId}-title`}>
      <header className={styles.head}>
        <h3 id={`${baseId}-title`} className={styles.title}>Handover: {version}</h3>
        <p className={styles.sub}>{subtitle}</p>
      </header>

      <div className={styles.body}>
        <div className={styles.main}>
          <img className={styles.art} src={powerPathArt} alt="" width={480} height={96} />
          <ol className={styles.list}>
            {list.map((check, index) => {
              const on = done.includes(check.id)
              const titleId = `${baseId}-${check.id}`
              return (
                <li key={check.id} className={on ? `${styles.row} ${styles.rowDone}` : styles.row}>
                  <span className={styles.rail}>
                    <Checkbox
                      aria-labelledby={titleId}
                      checked={on}
                      disabled={locked}
                      onCheckedChange={(value) => toggle(check.id, value === true)}
                    />
                    {index < total - 1 ? (
                      <span className={styles.wire} aria-hidden="true">
                        <motion.span
                          className={styles.wireFill}
                          initial={false}
                          animate={{ scaleY: on ? 1 : 0 }}
                          transition={reduced ? transitions.instant : transitions.number}
                        />
                      </span>
                    ) : null}
                  </span>
                  <div className={styles.copy}>
                    <span className={styles.rowHead}>
                      <span className={styles.num} aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
                      {check.icon ? <span className={styles.icon} aria-hidden="true">{check.icon}</span> : null}
                      <span id={titleId} className={styles.rowTitle}>{check.title}</span>
                    </span>
                    {check.detail ? <span className={styles.rowDetail}>{check.detail}</span> : null}
                  </div>
                </li>
              )
            })}
          </ol>
        </div>

        <aside className={styles.side} aria-label="Sign-off">
          <p className={styles.fraction}><Swap id={`${count}`}>{count} of {total}</Swap></p>
          <p className={styles.summary} aria-live="polite"><Swap id={summary}>{summary}</Swap></p>
          <div
            className={styles.track}
            data-ready={ready || undefined}
            role="progressbar"
            aria-label="Checks confirmed"
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuenow={count}
          >
            <motion.span
              className={styles.fill}
              initial={false}
              animate={{ scaleX: total ? count / total : 0 }}
              transition={reduced ? transitions.instant : transitions.number}
            />
          </div>
          <ul className={styles.crew} aria-label="Crew on site">
            {crew.map((member) => (
              <li key={member.name} className={styles.person}>
                <img className={styles.face} src={v2Avatar(member.name)} alt="" width={24} height={24} />
                <span className={styles.personCopy}>
                  <span>{member.name}</span>
                  <span className={styles.role}>{member.role}</span>
                </span>
              </li>
            ))}
          </ul>
          <Switch label={notifyLabel} checked={notify} onCheckedChange={setNotify} disabled={locked} />
        </aside>
      </div>

      <footer className={styles.foot}>
        <div className={styles.status} aria-live="polite">
          {action.state === 'done' ? <span role="status">Switch-on for {version} started{notify ? `. Notice sent to ${target}` : ''}.</span> : null}
          {action.state === 'error' ? <span role="alert" className={styles.error}>The switch-on did not start. Try again.</span> : null}
          {action.state !== 'done' && action.state !== 'error' ? <span className={styles.hint}>The button unlocks when every check is confirmed.</span> : null}
        </div>
        <Button
          className={styles.go}
          disabled={!ready || action.state === 'done'}
          loading={action.state === 'pending'}
          onClick={() => void action.run()}
        >
          {action.state === 'done' ? <>Released <Check size={iconSize.md} aria-hidden="true" /></> : <>Ship release <ArrowRight size={iconSize.md} aria-hidden="true" /></>}
        </Button>
      </footer>
    </section>
  )
}
