'use client'
import { iconSize } from '../../design-system/tokens/tokens'
import { useId, useState } from 'react'
import type { ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowRight, Check, Circle, FileCheck2, FlaskConical, NotebookPen, UserCheck } from 'lucide-react'
import { Button } from '../../components/actions/button/button'
import { AnimatedCounter } from '../../components/data-display/animated-counter/animated-counter'
import { Fit } from '../../components/kit/fit'
import { Checkbox } from '../../components/inputs/checkbox/checkbox'
import { Switch } from '../../components/inputs/switch/switch'
import { collapse, draw, enter, pop, swap, transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useAsyncAction } from '../../hooks/use-timers'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import styles from './release-readiness.module.css'

/** One thing to confirm before the release can start. */
export interface ReleaseCheck {
  /** Stable id, also used as the React key. */
  id: string
  /** Main line of the check. */
  title: string
  /** Supporting line under the title. */
  detail?: string
  /** Whether the check starts as confirmed. */
  done?: boolean
  /** Icon shown before the title. */
  icon?: ReactNode
}

const sampleChecks: ReleaseCheck[] = [
  { id: 'scope', title: 'Scope signed off', detail: 'Product brief approved', icon: <FileCheck2 size={iconSize.md} />, done: true },
  { id: 'tests', title: 'Tests passed', detail: 'Build 2.4.0-rc.2', icon: <FlaskConical size={iconSize.md} /> },
  { id: 'notes', title: 'Changelog written', detail: 'Customer notes drafted', icon: <NotebookPen size={iconSize.md} /> },
  { id: 'owner', title: 'On-call owner set', detail: 'Handover confirmed', icon: <UserCheck size={iconSize.md} /> },
]

const team = ['Amara Okafor', 'Daniel Ferreira']

export interface ReleaseReadinessProps {
  /** Checks to confirm. Plain strings are accepted and become titles. */
  items?: (string | ReleaseCheck)[]
  /** Name of the release, shown as the title. */
  version?: string
  /** Line under the title. */
  subtitle?: string
  /** Label of the switch that sends a notice when the release starts. */
  notifyLabel?: string
  /** Whether that switch starts on. */
  notifyDefault?: boolean
  /** Called when the release starts. Awaited; a thrown error shows an inline alert. */
  onShip?: () => void | Promise<void>
  /** Alias of onShip. */
  onRelease?: () => void | Promise<void>
}

function normalise(items: (string | ReleaseCheck)[]): ReleaseCheck[] {
  return items.map((item, index) => (typeof item === 'string' ? { id: `${index}-${item}`, title: item } : item))
}

/** A release checklist: what is left, one progress segment per check, the checks and the one action they unlock. */
export function ReleaseReadiness({
  items = sampleChecks,
  version = 'Release 2.4',
  subtitle = 'Atlas, Thursday. Sample release.',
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
  const target = notifyLabel.replace(/^Notify /, '')

  const toggle = (id: string, value: boolean) => setDone((now) => (value ? [...now.filter((x) => x !== id), id] : now.filter((x) => x !== id)))
  const reset = () => { action.reset(); setDone(list.filter((c) => c.done).map((c) => c.id)) }
  const summary = action.state === 'done' ? 'Release started' : ready ? 'Ready to ship' : `${left} ${left === 1 ? 'check' : 'checks'} left`

  return (
    <section className={styles.card} data-house="" aria-labelledby={`${baseId}-title`}>
      <header className={styles.head}>
        <div className={styles.headText}>
          <h2 id={`${baseId}-title`} className={styles.title}>{version}</h2>
          <p className={styles.sub}>{subtitle}</p>
        </div>
        <span className={styles.team} role="img" aria-label={`Team: ${team.join(', ')}`}>
          {team.map((name) => <img key={name} src={v2Avatar(name)} alt="" />)}
        </span>
      </header>

      <div className={styles.progress}>
        <p className={styles.counts}>
          <span className={styles.summary} role="status">
            <AnimatePresence initial={false} mode="popLayout">
              <motion.span key={summary} {...swap(1)} transition={reduced ? transitions.instant : transitions.enter}>{summary}</motion.span>
            </AnimatePresence>
          </span>
          <span className={styles.fraction}><AnimatedCounter value={count} /> of {total}</span>
        </p>
        {/* One segment per check, in the order of the list, so it is clear which one filled. */}
        <span className={styles.track} role="progressbar" aria-label="Checks confirmed" aria-valuemin={0} aria-valuemax={total} aria-valuenow={count} data-ready={ready || undefined}>
          {list.map((check) => (
            <span key={check.id} className={styles.segment}>
              <motion.span className={styles.fill} initial={false} animate={{ scaleX: done.includes(check.id) ? 1 : 0 }} transition={reduced ? transitions.instant : transitions.spring} />
            </span>
          ))}
        </span>
      </div>

      <Fit className={styles.body}>
        <AnimatePresence initial={false} mode="popLayout">
          {action.state === 'done' ? (
            <motion.div key="released" className={styles.released} {...enter} transition={reduced ? transitions.instant : transitions.enter}>
              <svg className={styles.seal} viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <motion.circle cx="24" cy="24" r="21" {...draw} initial={reduced ? false : draw.initial} />
                <motion.path d="M15 24.5l6 6L33.5 18" {...draw} initial={reduced ? false : draw.initial} transition={{ ...draw.transition, delay: transitions.enter.duration }} />
              </svg>
              <p className={styles.note} role="status">{version} is on its way{notify ? `. Notice sent to ${target}` : ''}.</p>
              <p className={styles.sub}>{total} of {total} checks confirmed.{callback ? '' : ' Sample release, nothing was deployed.'}</p>
              <Button size="sm" variant="secondary" onClick={reset}>Start again</Button>
            </motion.div>
          ) : (
            <motion.ul key="checks" className={styles.list} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: transitions.instant }}>
              {list.map((check) => {
                const on = done.includes(check.id)
                const titleId = `${baseId}-${check.id}`
                return (
                  <li key={check.id}>
                    <label className={styles.row} data-done={on || undefined} data-locked={locked || undefined}>
                      <span className={styles.icon} aria-hidden="true">
                        <AnimatePresence initial={false} mode="popLayout">
                          <motion.span key={on ? 'done' : 'open'} {...pop}>{on ? <Check size={iconSize.md} /> : check.icon ?? <Circle size={iconSize.md} />}</motion.span>
                        </AnimatePresence>
                      </span>
                      <span className={styles.copy}>
                        <span id={titleId} className={styles.rowTitle}>{check.title}</span>
                        {check.detail && <span className={styles.rowDetail}>{check.detail}</span>}
                      </span>
                      <Checkbox aria-labelledby={titleId} checked={on} disabled={locked} onCheckedChange={(value) => toggle(check.id, value === true)} />
                    </label>
                  </li>
                )
              })}
            </motion.ul>
          )}
        </AnimatePresence>
      </Fit>

      <AnimatePresence initial={false}>
        {action.state === 'error' && (
          <motion.div key="error" className={styles.clip} {...collapse} transition={reduced ? transitions.instant : transitions.collapse}>
            <p className={`${styles.note} ${styles.error}`} role="alert">The release did not start. Try again.</p>
          </motion.div>
        )}
      </AnimatePresence>

      <footer className={styles.foot}>
        <Switch label={notifyLabel} checked={notify} onCheckedChange={setNotify} disabled={locked} />
        <Button
          className={styles.go}
          disabled={!ready}
          status={action.state === 'pending' ? 'loading' : action.state === 'done' ? 'success' : action.state === 'error' ? 'error' : 'idle'}
          successLabel="Released"
          errorLabel="Try again"
          onClick={() => { if (action.state !== 'done') void action.run() }}
        >
          Ship release <ArrowRight size={iconSize.sm} aria-hidden="true" />
        </Button>
      </footer>
    </section>
  )
}
