'use client'
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowRight, Bell, BellRing, GitBranch, Minus, Plus, UserPlus } from 'lucide-react'
import { Button } from '../../components/actions/button/button'
import { SearchField } from '../../components/inputs/search-field/search-field'
import { InlineCounter } from '../../components/kit/kit'
import { GlideHighlight } from '../../design-system/motion/indicator'
import { defocus, draw, transitions } from '../../design-system/motion/presets'
import { blur, distance, duration, iconSize } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useTimeout } from '../../hooks/use-timers'
import { clamp, cx } from '../../utilities/cx'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import { brandMark } from './onboarding-tour-art'
import s from './onboarding-tour.module.css'

export interface TourStep {
  id: string
  title: string
  /** One or two sentences shown in the tooltip. */
  body: string
  /** Value of the data-tour attribute on the element to point at. */
  target: string
  /** Already finished before the tour loads. */
  done?: boolean
}

export const tourSteps: TourStep[] = [
  { id: 'workspace', title: 'Set up your workspace', body: 'Your workspace name and address are ready.', target: 'workspace', done: true },
  { id: 'project', title: 'Create a project', body: 'Projects hold tasks, files and due dates. Press New to add one.', target: 'project' },
  { id: 'invite', title: 'Invite your team', body: 'Teammates you invite can comment and pick up tasks.', target: 'invite' },
  { id: 'repo', title: 'Connect a repository', body: 'Linked pull requests update their tasks as they merge.', target: 'repo' },
  { id: 'notify', title: 'Turn on notifications', body: 'Hear about mentions and due dates without checking in.', target: 'notify' },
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
  /** Heading of the setup checklist. */
  title?: string
  /** Class on the root. */
  className?: string
}

interface Project {
  name: string
  status: 'On track' | 'At risk' | 'Planning'
  due: string
  people: string[]
}
const initialProjects: Project[] = [
  { name: 'Billing revamp', status: 'On track', due: 'Due Apr 18', people: ['Amara Osei', 'Jonas Weber', 'Priya Nair'] },
  { name: 'Mobile sign in', status: 'At risk', due: 'Due May 2', people: ['Luis Ortega', 'Hana Suzuki'] },
  { name: 'Help centre', status: 'Planning', due: 'Due Jun 9', people: ['Nia Clarke'] },
]
const newProjects = ['API usage page', 'Audit log export', 'Status page']
const startMembers = ['Amara Osei', 'Jonas Weber']
const newcomers = ['Priya Nair', 'Luis Ortega', 'Hana Suzuki']
const PAD = 4
const GAP = 12

interface Rect {
  x: number
  y: number
  w: number
  h: number
}

function Faces({ names }: { names: string[] }) {
  return (
    <span className={s.faces} aria-hidden="true">
      {names.map((name) => <img key={name} className={s.face} src={v2Avatar(name)} alt="" />)}
    </span>
  )
}

/** Progress as a ring that fills, then turns into a tick. */
function Ring({ done, total }: { done: number; total: number }) {
  const reduced = useReducedMotion()
  const complete = done >= total
  return (
    <span className={cx(s.ring, complete && s.ringDone)} aria-hidden="true">
      <svg viewBox="0 0 32 32">
        <circle className={s.ringTrack} cx="16" cy="16" r="13" />
        <motion.circle className={s.ringFill} cx="16" cy="16" r="13" initial={false} animate={{ pathLength: total ? done / total : 0, opacity: done ? 1 : 0 }} transition={reduced ? transitions.instant : transitions.spring} />
        {complete && <motion.path className={s.ringTick} d="M10.5 16.5l4 4 7-8" {...(reduced ? {} : draw)} />}
      </svg>
    </span>
  )
}

function StepDot({ done }: { done: boolean }) {
  const reduced = useReducedMotion()
  return (
    <span className={cx(s.dot, done && s.dotDone)} aria-hidden="true">
      {done && (
        <svg viewBox="0 0 24 24">
          <motion.path d="M6 12.5l4 4 8-9" {...(reduced ? {} : draw)} />
        </svg>
      )}
    </span>
  )
}

/** A corner checklist that flies to each part of the app and becomes the tour tooltip. It keeps a progress ring, folds to a pill and resumes where you left. */
export function OnboardingTour({ steps = tourSteps, defaultCompleted = [], onProgress, onSkip, title = 'Get started', className }: OnboardingTourProps) {
  const uid = useId()
  const reduced = useReducedMotion()
  const later = useTimeout()
  const frame = useRef<HTMLDivElement>(null)
  const shell = useRef<HTMLElement>(null)
  const primary = useRef<HTMLButtonElement>(null)
  const cta = useRef<HTMLButtonElement>(null)
  const cardHeight = useRef(0)
  const returnFocus = useRef(false)
  const [completed, setCompleted] = useState<string[]>(() => [...new Set([...steps.filter((x) => x.done).map((x) => x.id), ...defaultCompleted])])
  const [active, setActive] = useState<number | null>(null)
  const [single, setSingle] = useState(false)
  const [minimized, setMinimized] = useState(false)
  const [resume, setResume] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const [spot, setSpot] = useState<{ rect: Rect; frame: { w: number; h: number }; tip: number } | null>(null)
  const [projects, setProjects] = useState(initialProjects)
  const [members, setMembers] = useState(startMembers)
  const [repo, setRepo] = useState(false)
  const [alerts, setAlerts] = useState(false)
  const [query, setQuery] = useState('')

  const step = active !== null ? steps[active] : null
  const total = steps.length
  const doneCount = steps.filter((x) => completed.includes(x.id)).length
  const allDone = doneCount >= total
  const shown = projects.filter((p) => p.name.toLowerCase().includes(query.trim().toLowerCase()))

  const measure = useCallback(() => {
    const f = frame.current
    if (!f || !step) return setSpot(null)
    const el = f.querySelector(`[data-tour="${step.target}"]`)
    if (!el) return setSpot(null)
    const fr = f.getBoundingClientRect()
    const r = el.getBoundingClientRect()
    setSpot({
      rect: { x: r.left - fr.left, y: r.top - fr.top, w: r.width, h: r.height },
      frame: { w: f.clientWidth, h: f.clientHeight },
      tip: shell.current?.offsetHeight ?? 0,
    })
  }, [step])
  useLayoutEffect(() => measure(), [measure, projects.length, members.length, repo, shown.length])
  // The tooltip's own height is only known once it has rendered, so place it again then.
  const placed = spot !== null
  useLayoutEffect(() => {
    if (placed) measure()
  }, [placed, measure])
  useEffect(() => {
    const f = frame.current
    if (!f || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => measure())
    ro.observe(f)
    return () => ro.disconnect()
  }, [measure])
  useEffect(() => {
    if (step && placed) primary.current?.focus({ preventScroll: true })
  }, [step, placed])
  useEffect(() => {
    if (step || !returnFocus.current) return
    returnFocus.current = false
    cta.current?.focus({ preventScroll: true })
  }, [step])

  const announce = (i: number) => setNote(`Step ${i + 1} of ${total}. ${steps[i].title}. ${steps[i].body}`)
  const close = (message: string) => {
    returnFocus.current = true
    setActive(null)
    setSingle(false)
    setSpot(null)
    setNote(message)
  }
  const show = (index: number, one = false) => {
    const card = shell.current
    if (card && active === null) cardHeight.current = card.offsetHeight
    setSingle(one)
    setMinimized(false)
    setActive(index)
    announce(index)
  }
  const advance = (from: number, done: string[]) => {
    const next = single ? -1 : steps.findIndex((x, i) => i > from && !done.includes(x.id))
    if (next >= 0) {
      setActive(next)
      announce(next)
    } else {
      setResume(null)
      close(done.length >= total ? 'Tour finished. Every step is done.' : 'Tour finished.')
    }
  }
  const complete = (id: string) => {
    if (completed.includes(id)) return
    const nextDone = [...completed, id]
    setCompleted(nextDone)
    onProgress?.(nextDone)
    setNote(`${steps.find((x) => x.id === id)?.title ?? id} done. ${nextDone.length} of ${total} steps done.`)
    // Let the tick land before moving on.
    if (active !== null && steps[active].id === id) later(() => advance(active, nextDone), duration.considered * 1000 * 2)
  }
  const act = (target: string) => {
    const hit = steps.find((x) => x.target === target)
    if (hit) complete(hit.id)
  }
  const skip = () => {
    if (!step) return
    onSkip?.(step.id)
    setResume(step.id)
    close('Tour paused. Resume it from the checklist.')
  }
  const back = () => {
    if (active === null || active === 0) return
    setActive(active - 1)
    announce(active - 1)
  }
  const startTour = () => {
    const resumeAt = resume ? steps.findIndex((x) => x.id === resume) : -1
    const open = steps.findIndex((x) => !completed.includes(x.id))
    show(resumeAt >= 0 ? resumeAt : open >= 0 ? open : 0)
  }
  const keys = (e: KeyboardEvent) => {
    if (step && e.key === 'Escape') {
      e.stopPropagation()
      skip()
    }
  }

  const tipWidth = spot ? Math.min(296, Math.max(spot.frame.w - GAP * 2, 0)) : 0
  let place: { left: number; top: number; width: number } | null = null
  let below = true
  let arrow = 0
  if (step && spot) {
    const { rect, tip } = spot
    below = rect.y + rect.h + GAP + tip <= spot.frame.h || rect.y < tip + GAP
    const left = clamp(rect.x + rect.w / 2 - tipWidth / 2, GAP, Math.max(GAP, spot.frame.w - tipWidth - GAP))
    place = { left, top: below ? rect.y + rect.h + GAP : rect.y - GAP - tip, width: tipWidth }
    arrow = clamp(rect.x + rect.w / 2 - left, GAP * 2, tipWidth - GAP * 2)
  }
  const mode = step ? 'tip' : minimized ? 'pill' : 'card'
  const ctaLabel = allDone ? 'Replay tour' : resume ? 'Resume tour' : 'Start tour'
  const morph = reduced ? transitions.instant : transitions.morph
  const fade = reduced ? transitions.instant : transitions.enter
  const isLast = active !== null && (single || active === total - 1)
  const stepDone = step ? completed.includes(step.id) : false

  return (
    <div data-house="" className={cx(s.frame, className)} ref={frame}>
      <div className={s.app}>
        <header className={s.top}>
          <span className={s.logo} data-tour="workspace" role="img" aria-label="Sample workspace" dangerouslySetInnerHTML={{ __html: brandMark }} />
          <div className={s.search}>
            <SearchField label="Search projects" placeholder="Search" value={query} onValueChange={setQuery} />
          </div>
          <div className={s.tools}>
            <Button type="button" variant="ghost" iconOnly data-tour="notify" aria-label="Notifications" aria-pressed={alerts} onClick={() => { setAlerts(!alerts); if (!alerts) act('notify') }}>
              {alerts ? <BellRing size={iconSize.md} aria-hidden /> : <Bell size={iconSize.md} aria-hidden />}
            </Button>
            <div className={s.team} data-tour="invite">
              <Faces names={members} />
              <Button type="button" variant="ghost" size="sm" iconOnly aria-label={`Invite a teammate. ${members.length} members`} onClick={() => { setMembers((m) => (m.length < startMembers.length + newcomers.length ? [...m, newcomers[m.length - startMembers.length]] : m)); act('invite') }}>
                <UserPlus size={iconSize.md} aria-hidden />
              </Button>
            </div>
            <Button type="button" variant="soft" data-tour="project" aria-label="New project" onClick={() => { setQuery(''); setProjects((p) => (p.length < initialProjects.length + newProjects.length ? [...p, { name: newProjects[p.length - initialProjects.length], status: 'Planning', due: 'No due date', people: ['Amara Osei'] }] : p)); act('project') }}>
              <Plus size={iconSize.md} aria-hidden />
              <span className={s.newLabel}>New</span>
            </Button>
          </div>
        </header>

        <div className={s.body}>
          <h2 className={s.heading}>Projects <span className={s.muted}><InlineCounter value={projects.length} /> active</span></h2>
          <ul className={s.grid}>
            <AnimatePresence initial={false}>
              {shown.map((p) => (
                <motion.li key={p.name} className={s.project} initial={reduced ? false : { opacity: 0, y: distance.md }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: reduced ? transitions.instant : transitions.exit }} transition={fade}>
                  <h3 className={s.projectName}>{p.name}</h3>
                  <p className={s.projectMeta}>
                    <span className={s.status} data-status={p.status}>{p.status}</span>
                    <span>{p.due}</span>
                  </p>
                  <Faces names={p.people} />
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
          {shown.length === 0 && <p className={s.empty}>No project matches “{query}”.</p>}
          <div className={s.repo} data-tour="repo">
            <GitBranch size={iconSize.lg} aria-hidden />
            <span className={s.repoText}>
              <span className={s.repoName}>{repo ? 'acme/web connected' : 'Repository'}</span>
              <span className={s.muted}>{repo ? 'Sample connection' : 'Link pull requests to tasks'}</span>
            </span>
            <Button type="button" variant="secondary" size="sm" aria-pressed={repo} onClick={() => { setRepo(!repo); if (!repo) act('repo') }}>
              {repo ? 'Disconnect' : 'Connect'}
            </Button>
          </div>
        </div>
      </div>

      <AnimatePresence>
        {step && spot && (
          <motion.div
            key="spot"
            className={s.spot}
            aria-hidden="true"
            initial={{ opacity: 0, x: spot.rect.x - PAD, y: spot.rect.y - PAD, width: spot.rect.w + PAD * 2, height: spot.rect.h + PAD * 2 }}
            animate={{ opacity: 1, x: spot.rect.x - PAD, y: spot.rect.y - PAD, width: spot.rect.w + PAD * 2, height: spot.rect.h + PAD * 2 }}
            exit={{ opacity: 0 }}
            transition={morph}
          />
        )}
      </AnimatePresence>

      {/* Keeps the page from jumping while the checklist is away on the tour (narrow layouts, where it sits in flow). */}
      {mode === 'tip' && <div className={s.hold} style={{ height: cardHeight.current }} aria-hidden="true" />}

      <motion.section
        ref={shell}
        layout={!reduced}
        transition={morph}
        className={cx(s.shell, mode === 'card' && s.cardMode, mode === 'pill' && s.pillMode, mode === 'tip' && s.tipMode)}
        style={mode === 'tip' ? place ?? { visibility: 'hidden' } : undefined}
        role={mode === 'tip' ? 'dialog' : 'region'}
        aria-modal={mode === 'tip' ? false : undefined}
        aria-label={step ? step.title : title}
        onKeyDown={keys}
      >
        {step ? (
          <motion.div key="tip" layout={reduced ? false : 'position'} className={s.tip} initial={{ opacity: 0, filter: defocus(blur.soft) }} animate={{ opacity: 1, filter: 'blur(0px)', transitionEnd: { filter: 'none' } }} transition={fade}>
            <span className={s.arrow} data-side={below ? 'top' : 'bottom'} style={{ left: arrow }} aria-hidden="true" />
            <div className={s.tipHead}>
              <StepDot done={stepDone} />
              <h3 className={s.tipTitle}>{step.title}</h3>
            </div>
            <p className={s.tipBody}>{step.body}</p>
            <div className={s.tipActions}>
              <span className={s.tipCount}><InlineCounter value={(active ?? 0) + 1} /> of {total}</span>
              <Button type="button" variant="ghost" size="sm" onClick={skip}>Skip</Button>
              {!single && (active ?? 0) > 0 && <Button type="button" variant="secondary" size="sm" onClick={back}>Back</Button>}
              <Button ref={primary} type="button" size="sm" onClick={() => advance(active ?? 0, completed)}>
                {isLast ? 'Finish' : 'Next'}
              </Button>
            </div>
          </motion.div>
        ) : mode === 'pill' ? (
          <motion.button key="pill" layout={reduced ? false : 'position'} type="button" className={s.pill} onClick={() => setMinimized(false)} aria-label={`Open ${title}, ${doneCount} of ${total} steps done`} initial={{ opacity: 0, filter: defocus(blur.soft) }} animate={{ opacity: 1, filter: 'blur(0px)', transitionEnd: { filter: 'none' } }} transition={fade}>
            <Ring done={doneCount} total={total} />
            <span>{title}</span>
            <span className={s.muted}>{doneCount}/{total}</span>
          </motion.button>
        ) : (
          <motion.div key="card" layout={reduced ? false : 'position'} className={s.card} initial={{ opacity: 0, filter: defocus(blur.soft) }} animate={{ opacity: 1, filter: 'blur(0px)', transitionEnd: { filter: 'none' } }} transition={fade}>
            <div className={s.cardHead}>
              <Ring done={doneCount} total={total} />
              <div className={s.cardTitles}>
                <h3 className={s.cardTitle} id={`${uid}-t`}>{allDone ? 'You are set up' : title}</h3>
                <p className={s.muted}><InlineCounter value={doneCount} /> of {total} done</p>
              </div>
              <Button type="button" variant="ghost" size="sm" iconOnly aria-label="Minimize the checklist" onClick={() => setMinimized(true)}><Minus size={iconSize.md} aria-hidden /></Button>
            </div>
            <ol className={s.list} aria-labelledby={`${uid}-t`}>
              <GlideHighlight hover="li" className={s.glide} />
              {steps.map((x, i) => {
                const done = completed.includes(x.id)
                return (
                  <li key={x.id} className={s.item}>
                    <StepDot done={done} />
                    <span className={cx(s.itemTitle, done && s.itemDone)}>{x.title}<span className={s.sr}>{done ? ', done' : ''}</span></span>
                    {!done && (
                      <Button type="button" variant="ghost" size="sm" className={s.show} aria-label={`Show me: ${x.title}`} onClick={() => show(i, true)}>
                        Show me <ArrowRight size={iconSize.sm} aria-hidden />
                      </Button>
                    )}
                  </li>
                )
              })}
            </ol>
            <Button ref={cta} type="button" className={s.cta} onClick={startTour}>{ctaLabel}</Button>
          </motion.div>
        )}
      </motion.section>
      <p className={s.sr} role="status" aria-live="polite">{note}</p>
    </div>
  )
}

export default OnboardingTour
