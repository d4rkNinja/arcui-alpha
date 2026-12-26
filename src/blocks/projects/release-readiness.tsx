'use client'
import { useId, useState } from 'react'
import type { ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowRight, CalendarCheck, Check, FileText, FlaskConical, UserCheck } from 'lucide-react'
import { Checkbox } from '../../components/inputs/checkbox/checkbox'
import { Switch } from '../../components/inputs/switch/switch'
import { Button } from '../../components/actions/button/button'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useAsyncAction } from '../../hooks/use-timers'
import { transitions } from '../../design-system/motion/presets'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import styles from './release-readiness.module.css'

/** One prerequisite in the checklist. */
export interface ReleaseCheck {
  /** Stable id, also used as the React key. */
  id: string
  /** Main line. */
  title: string
  /** Supporting line under the title. */
  detail?: string
  /** Whether the check starts completed. */
  done?: boolean
  /** Leading icon. */
  icon?: ReactNode
}

const sampleChecks: ReleaseCheck[] = [
  { id: 'brief', title: 'Product brief approved', detail: 'Scope confirmed', done: true, icon: <FileText size={16} /> },
  { id: 'quality', title: 'Quality checks passed', detail: 'Build 2.4.0-rc.3', icon: <FlaskConical size={16} /> },
  { id: 'changelog', title: 'Changelog is ready', detail: 'Customer notes drafted', icon: <CalendarCheck size={16} /> },
  { id: 'owner', title: 'Release owner on call', detail: 'Handoff confirmed', icon: <UserCheck size={16} /> },
]

const owners = ['Mara Ellis', 'Dev Patel']

export interface ReleaseReadinessProps {
  /** Checks to complete. Plain strings are accepted and become titles. */
  items?: (string | ReleaseCheck)[]
  /** Release name shown in the title. */
  version?: string
  /** Line under the title. */
  subtitle?: string
  /** Label of the notify switch. */
  notifyLabel?: string
  /** Whether the notify switch starts on. */
  notifyDefault?: boolean
  /** Called when the release starts. Awaited; a thrown error shows an inline alert. */
  onShip?: () => void | Promise<void>
  /** Alias of onShip. */
  onRelease?: () => void | Promise<void>
}

function normalise(items: (string | ReleaseCheck)[]): ReleaseCheck[] {
  return items.map((item, index) => (typeof item === 'string' ? { id: `${index}-${item}`, title: item } : item))
}

/** Text that rises 5px and fades when its value changes. */
function Swap({ id, children }: { id: string; children: ReactNode }) {
  const reduced = useReducedMotion()
  return (
    <span className={styles.swap}>
      <AnimatePresence initial={false} mode="popLayout">
        <motion.span
          key={id}
          initial={reduced ? false : { opacity: 0, y: 5 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduced ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, y: -5, transition: transitions.exit }}
          transition={reduced ? { duration: 0 } : transitions.enter}
        >
          {children}
        </motion.span>
      </AnimatePresence>
    </span>
  )
}

/** A launch checklist that keeps prerequisites, progress and the final action together. */
export function ReleaseReadiness({
  items = sampleChecks,
  version = '2.4',
  subtitle = 'Atlas · Thursday · Simulation',
  notifyLabel = 'Notify #releases',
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

  const toggle = (id: string, value: boolean) => setDone((now) => (value ? [...now.filter((x) => x !== id), id] : now.filter((x) => x !== id)))
  const summary = ready ? 'Ready to release' : `${left} ${left === 1 ? 'check' : 'checks'} left`

  return (
    <section className={styles.card} aria-labelledby={`${baseId}-title`}>
      <header className={styles.head}>
        <div className={styles.headTop}>
          <div className={styles.titles}>
            <h3 id={`${baseId}-title`} className={styles.title}>Release {version}</h3>
            <p className={styles.sub}>{subtitle}</p>
          </div>
          <div className={styles.owners} aria-hidden="true">
            {owners.map((name) => <img key={name} className={styles.owner} src={v2Avatar(name)} alt="" width={26} height={26} />)}
          </div>
        </div>
        <div className={styles.summary}>
          <span aria-live="polite"><Swap id={summary}>{summary}</Swap></span>
          <span className={styles.fraction}><Swap id={`${count}`}>{count} of {total}</Swap></span>
        </div>
        <div
          className={styles.track}
          role="progressbar"
          aria-label="Readiness"
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={count}
        >
          <motion.div
            className={ready ? `${styles.bar} ${styles.barReady}` : styles.bar}
            initial={false}
            animate={{ scaleX: total ? count / total : 0 }}
            transition={reduced ? { duration: 0 } : transitions.number}
          />
        </div>
      </header>

      <ul className={styles.list}>
        {list.map((check) => {
          const on = done.includes(check.id)
          const titleId = `${baseId}-${check.id}`
          return (
            <li key={check.id} className={on ? `${styles.row} ${styles.rowDone}` : styles.row}>
              {check.icon ? <span className={styles.icon} aria-hidden="true">{check.icon}</span> : null}
              <div className={styles.copy}>
                <span id={titleId} className={styles.rowTitle}>{check.title}</span>
                {check.detail ? <span className={styles.rowDetail}>{check.detail}</span> : null}
              </div>
              <Checkbox
                aria-labelledby={titleId}
                checked={on}
                disabled={locked}
                onCheckedChange={(value) => toggle(check.id, value === true)}
              />
            </li>
          )
        })}
      </ul>

      <footer className={styles.foot}>
        <Switch label={notifyLabel} checked={notify} onCheckedChange={setNotify} disabled={locked} />
        <Button
          className={styles.go}
          disabled={!ready || action.state === 'done'}
          loading={action.state === 'pending'}
          onClick={() => void action.run()}
        >
          {action.state === 'done' ? <>Released <Check size={16} aria-hidden="true" /></> : <>Ship release <ArrowRight size={16} aria-hidden="true" /></>}
        </Button>
      </footer>
      <div className={styles.status} aria-live="polite">
        {action.state === 'done' ? <span role="status">Release {version} started{notify ? ` and ${notifyLabel.replace('Notify ', '')} notified` : ''}.</span> : null}
        {action.state === 'error' ? <span role="alert" className={styles.error}>The release could not start. Try again.</span> : null}
      </div>
    </section>
  )
}
