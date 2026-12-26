'use client'
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowRight, Bell, Check, GitBranch, Minus, Plus, Search, UserPlus } from 'lucide-react'
import { Button } from '../../components/actions/button/button'
import { transitions } from '../../design-system/motion/presets'
import { duration } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useTimeout } from '../../hooks/use-timers'
import { clamp, cx } from '../../utilities/cx'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import s from './onboarding-tour.module.css'

export interface TourStep {
  id: string
  title: string
  /** One or two sentences about the outcome. */
  body: string
  /** Value of the data-tour attribute on the element to highlight. */
  target: string
  /** Already finished before the tour loads. */
  done?: boolean
}

export const tourSteps: TourStep[] = [
  { id: 'workspace', title: 'Set up your workspace', body: 'Your workspace name and logo are set.', target: 'brand', done: true },
  { id: 'project', title: 'Create a project', body: 'Projects hold tasks, files and the people working on them. Start one from here.', target: 'create' },
  { id: 'invite', title: 'Invite your team', body: 'Teammates see the same projects and can pick up tasks right away.', target: 'invite' },
  { id: 'github', title: 'Connect GitHub', body: 'Link pull requests to tasks so status updates itself.', target: 'github' },
  { id: 'notifications', title: 'Tune notifications', body: 'Choose which updates reach you, and which stay quiet.', target: 'notifications' },
]

export interface OnboardingTourProps {
  /** Steps in order: id, title, body, target (a data-tour value) and done. */
  steps?: TourStep[]
  /** Ids finished before the tour loads, on top of steps marked done. */
  defaultCompleted?: string[]
  /** Called with the finished ids whenever a step completes. */
  onProgress?: (completed: string[]) => void
  /** Called when someone skips, with the step they left on. */
  onSkip?: (stepId: string) => void
  /** Class on the root. */
  className?: string
}

interface Project {
  id: string
  title: string
  status: 'On track' | 'At risk' | 'Planning'
  due: string
  team: string[]
}
const initialProjects: Project[] = [
  { id: 'p1', title: 'Website refresh', status: 'On track', due: 'Oct 14', team: ['Emma Collins', 'Marcus Johnson', 'Jasmine Brooks'] },
  { id: 'p2', title: 'Atlas mobile 2.0', status: 'At risk', due: 'Nov 2', team: ['Olivia Bennett', 'Sofia Ramirez'] },
  { id: 'p3', title: 'Q4 pricing test', status: 'Planning', due: 'Dec 1', team: ['Ryan Sullivan', 'Hannah Walsh', 'Chloe Nguyen'] },
]
const invitees = ['Ava Mitchell', 'Jordan Reyes', 'Mateo Alvarez', 'Tyler Hayes']
const PAD = 4

interface Rect {
  x: number
  y: number
  w: number
  h: number
}

function Face({ name, size }: { name: string; size: number }) {
  return <img className={s.face} src={v2Avatar(name)} alt="" width={size} height={size} style={{ width: size, height: size }} />
}

function Ring({ value, max }: { value: number; max: number }) {
  const reduced = useReducedMotion()
  return (
    <svg className={s.ring} viewBox="0 0 40 40" aria-hidden>
      <circle cx="20" cy="20" r="16" className={s.ringTrack} />
      <motion.circle cx="20" cy="20" r="16" className={s.ringFill} initial={false} animate={{ pathLength: max ? value / max : 0 }} transition={reduced ? { duration: 0 } : transitions.spring} />
    </svg>
  )
}

function CheckDot({ done }: { done: boolean }) {
  const reduced = useReducedMotion()
  return (
    <span className={cx(s.dot, done && s.dotDone)} aria-hidden>
      {done && (
        <svg viewBox="0 0 16 16" width="16" height="16">
          <motion.path d="M4 8.5l2.5 2.5L12 5.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" initial={reduced ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={reduced ? { duration: 0 } : { duration: duration.considered }} />
        </svg>
      )}
    </span>
  )
}

/** A corner checklist that flies to each part of the app and becomes the tour tooltip, with a progress ring and resume. */
export function OnboardingTour({ steps = tourSteps, defaultCompleted = [], onProgress, onSkip, className }: OnboardingTourProps) {
  const uid = useId()
  const reduced = useReducedMotion()
  const later = useTimeout()
  const frame = useRef<HTMLDivElement>(null)
  const primary = useRef<HTMLButtonElement>(null)
  const [completed, setCompleted] = useState<string[]>(() => [...new Set([...steps.filter((x) => x.done).map((x) => x.id), ...defaultCompleted])])
  const [active, setActive] = useState<number | null>(null)
  const [single, setSingle] = useState(false)
  const [justDone, setJustDone] = useState(false)
  const [minimized, setMinimized] = useState(false)
  const [resume, setResume] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const [size, setSize] = useState({ w: 0, h: 0 })
  const [rect, setRect] = useState<Rect | null>(null)
  const [projects, setProjects] = useState(initialProjects)
  const [team, setTeam] = useState<string[]>(['Emma Collins', 'Marcus Johnson', 'Jasmine Brooks'])
  const [github, setGithub] = useState(false)
  const [quiet, setQuiet] = useState(false)

  const step = active !== null ? steps[active] : null
  const total = steps.length
  const doneCount = steps.filter((x) => completed.includes(x.id)).length

  const measure = useCallback(() => {
    const f = frame.current
    if (!f) return
    setSize((p) => (p.w === f.clientWidth && p.h === f.clientHeight ? p : { w: f.clientWidth, h: f.clientHeight }))
    if (!step) return setRect(null)
    const el = f.querySelector(`[data-tour="${typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(step.target) : step.target}"]`)
    if (!el) return setRect(null)
    const fr = f.getBoundingClientRect()
    const r = el.getBoundingClientRect()
    setRect({ x: r.left - fr.left, y: r.top - fr.top, w: r.width, h: r.height })
  }, [step])
  useLayoutEffect(() => measure(), [measure, projects.length, team.length, github])
  useEffect(() => {
    const f = frame.current
    if (!f || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => measure())
    ro.observe(f)
    return () => ro.disconnect()
  }, [measure])
  useEffect(() => {
    if (step) primary.current?.focus({ preventScroll: true })
  }, [step])

  const advance = (from: number, done: string[], one: boolean) => {
    setJustDone(false)
    const next = one ? -1 : steps.findIndex((x, i) => i > from && !done.includes(x.id))
    if (next >= 0) {
      setActive(next)
      setNote(`${steps[next].title}. ${steps[next].body}`)
    } else {
      setActive(null)
      setSingle(false)
      setResume(null)
      setNote(done.length >= total ? 'Tour finished. Every step is done.' : 'Tour finished.')
    }
  }
  const complete = (id: string) => {
    const already = completed.includes(id)
    const nextDone = already ? completed : [...completed, id]
    if (!already) {
      setCompleted(nextDone)
      onProgress?.(nextDone)
      setNote(`${steps.find((x) => x.id === id)?.title ?? id} done. ${nextDone.length} of ${total} done.`)
    }
    if (active !== null && steps[active].id === id) {
      if (already) advance(active, nextDone, single)
      else {
        setJustDone(true)
        later(() => advance(active, nextDone, single), duration.considered * 1000 * 2)
      }
    }
  }
  const start = (index: number, one = false) => {
    setSingle(one)
    setJustDone(false)
    setMinimized(false)
    setActive(index)
    setNote(`${steps[index].title}. ${steps[index].body}`)
  }
  const skip = () => {
    if (!step) return
    onSkip?.(step.id)
    setResume(step.id)
    setActive(null)
    setSingle(false)
    setJustDone(false)
    setNote('Tour skipped. Resume from the checklist.')
  }
  const startTour = () => {
    const resumeAt = resume ? steps.findIndex((x) => x.id === resume) : -1
    const open = steps.findIndex((x) => !completed.includes(x.id))
    start(resumeAt >= 0 ? resumeAt : open >= 0 ? open : 0)
  }
  const act = (target: string) => {
    const hit = steps.find((x) => x.target === target)
    if (hit) complete(hit.id)
  }

  const shellKeys = (e: KeyboardEvent) => {
    if (step && e.key === 'Escape') {
      e.stopPropagation()
      skip()
    }
  }

  const tw = Math.min(280, Math.max(size.w - 24, 0))
  let place: { left?: number; top?: number; bottom?: number; width: number } | null = null
  if (step && rect && size.w) {
    const below = rect.y + rect.h + 12 + 176 <= size.h
    place = { left: clamp(rect.x + rect.w / 2 - tw / 2, 12, Math.max(12, size.w - tw - 12)), width: tw, ...(below ? { top: rect.y + rect.h + 12 } : { bottom: size.h - rect.y + 12 }) }
  }
  const mode = step && place ? 'tip' : minimized ? 'pill' : 'card'
  const cta = doneCount >= total ? 'Replay tour' : resume ? 'Resume tour' : 'Start tour'
  const morph = reduced ? { duration: 0 } : transitions.morph
  const fade = reduced ? { duration: 0 } : transitions.enter
  const shellStyle = mode === 'tip' && place ? place : undefined

  return (
    <div className={cx(s.frame, className)} ref={frame}>
      <header className={s.top}>
        <span className={s.brand} data-tour="brand">
          <span className={s.logo} aria-hidden />
          <span className={s.brandName}>Northwind</span>
        </span>
        <label className={s.search}>
          <Search size={16} aria-hidden />
          <input type="search" placeholder="Search" aria-label="Search projects" />
        </label>
        <span className={s.grow} />
        <button type="button" className={s.bell} data-tour="notifications" aria-label={quiet ? 'Notifications tuned' : 'Notifications, 1 unread'} aria-pressed={quiet} onClick={() => { setQuiet(!quiet); act('notifications') }}>
          <Bell size={18} aria-hidden />
          {!quiet && <span className={s.unread} aria-hidden />}
        </button>
        <button type="button" className={s.invite} data-tour="invite" aria-label="Invite" onClick={() => { setTeam((t) => (t.length < 3 + invitees.length ? [...t, invitees[t.length - 3]] : t)); act('invite') }}>
          <span className={s.faces}>{team.slice(0, 4).map((n) => <Face key={n} name={n} size={24} />)}</span>
          <UserPlus size={16} aria-hidden />
          <span className={s.inviteLabel}>Invite</span>
        </button>
        <button type="button" className={s.create} data-tour="create" aria-label="New project" onClick={() => { setProjects((p) => [...p, { id: `p${p.length + 1}`, title: `Untitled project ${p.length - 2}`, status: 'Planning', due: 'Jan 5', team: ['Emma Collins'] }]); act('project') }}>
          <Plus size={16} aria-hidden />
          <span className={s.createLabel}>New project</span>
        </button>
      </header>
      <main className={s.body}>
        <h2 className={s.heading}>Projects <span className={s.muted}>{projects.length} active</span></h2>
        <div className={s.grid}>
          <AnimatePresence initial={false}>
            {projects.map((p) => (
              <motion.article key={p.id} className={s.project} layout={!reduced} initial={reduced ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={reduced ? { duration: 0 } : transitions.spring}>
                <h3 className={s.projectTitle}>{p.title}</h3>
                <div className={s.statusRow}>
                  <span className={s.status}><i className={cx(s.statusDot, p.status === 'On track' ? s.ok : p.status === 'At risk' ? s.risk : s.plan)} aria-hidden />{p.status}</span>
                  <span className={s.muted}>Due {p.due}</span>
                </div>
                <span className={s.faces}>{p.team.map((n) => <Face key={n} name={n} size={24} />)}</span>
              </motion.article>
            ))}
          </AnimatePresence>
        </div>
        <button type="button" className={cx(s.github, github && s.githubOn)} data-tour="github" aria-pressed={github} onClick={() => { setGithub(!github); if (!github) act('github') }}>
          <GitBranch size={20} aria-hidden />
          <span>
            <span className={s.githubTitle}>GitHub{github ? ' connected' : ''}</span>
            <span className={s.muted}>{github ? 'Pull requests now link to tasks' : 'Link pull requests to tasks'}</span>
          </span>
        </button>
      </main>

      <AnimatePresence>
        {step && rect && size.w > 0 && (
          <motion.div
            key="iris"
            className={s.spot}
            aria-hidden
            initial={{ x: 0, y: 0, width: size.w, height: size.h }}
            animate={{ x: rect.x - PAD, y: rect.y - PAD, width: rect.w + PAD * 2, height: rect.h + PAD * 2 }}
            exit={{ x: 0, y: 0, width: size.w, height: size.h }}
            transition={morph}
          />
        )}
      </AnimatePresence>

      <motion.section
        layout
        transition={morph}
        className={cx(s.shell, mode === 'card' && s.cardMode, mode === 'pill' && s.pillMode, mode === 'tip' && s.tipMode)}
        style={shellStyle}
        role={mode === 'tip' ? 'dialog' : 'region'}
        aria-modal={mode === 'tip' ? false : undefined}
        aria-label={mode === 'tip' && step ? step.title : 'Get started'}
        onKeyDown={shellKeys}
      >
        {mode === 'tip' && step ? (
          <motion.div key="tip" className={s.tip} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={fade}>
            <p className={s.tipCount}>{(active ?? 0) + 1} of {total}</p>
            <h3 className={s.tipTitle}>{step.title}</h3>
            <p className={s.tipBody}>{step.body}</p>
            <div className={s.tipActions}>
              <button type="button" className={s.skip} onClick={skip}>Skip</button>
              <Button ref={primary} size="sm" onClick={() => complete(step.id)}>
                {justDone ? <><Check size={14} aria-hidden /> Done</> : single || (active ?? 0) === total - 1 ? 'Finish' : 'Next'}
              </Button>
            </div>
          </motion.div>
        ) : mode === 'pill' ? (
          <motion.button key="pill" type="button" className={s.pillButton} onClick={() => setMinimized(false)} aria-label={`Open checklist, ${doneCount} of ${total} done`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={fade}>
            <Ring value={doneCount} max={total} />
            <span>{doneCount} of {total} done</span>
          </motion.button>
        ) : (
          <motion.div key="card" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={fade}>
            <div className={s.cardHead}>
              <Ring value={doneCount} max={total} />
              <div className={s.cardTitles}>
                <h3 className={s.cardTitle} id={`${uid}-t`}>Get started</h3>
                <p className={s.muted}>{doneCount} of {total} done</p>
              </div>
              <button type="button" className={s.minimize} aria-label="Minimize checklist" onClick={() => setMinimized(true)}><Minus size={16} aria-hidden /></button>
            </div>
            <ul className={s.list} aria-labelledby={`${uid}-t`}>
              {steps.map((x, i) => {
                const done = completed.includes(x.id)
                return (
                  <li key={x.id} className={s.item}>
                    <CheckDot done={done} />
                    <span className={cx(s.itemTitle, done && s.itemDone)}>{x.title}<span className={s.sr}>{done ? ', done' : ''}</span></span>
                    {!done && (
                      <button type="button" className={s.show} aria-label={`Show me: ${x.title}`} onClick={() => start(i, true)}>
                        Show me <ArrowRight size={14} aria-hidden />
                      </button>
                    )}
                  </li>
                )
              })}
            </ul>
            <Button className={s.cta} onClick={startTour}>{cta}</Button>
          </motion.div>
        )}
      </motion.section>
      <p className={s.sr} role="status" aria-live="polite">{note}</p>
    </div>
  )
}

export default OnboardingTour
