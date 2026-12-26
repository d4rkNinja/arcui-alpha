'use client'
import { AnimatePresence, animate, motion, useMotionValue, useTransform } from 'motion/react'
import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { BookOpen, Briefcase, CalendarCheck, Check, ChevronDown, Eye, GitBranch, KeyRound, Layers, Mail, RotateCw, Sparkle, TriangleAlert, Users, type LucideIcon } from 'lucide-react'
import { Button } from '../../components/actions/button/button'
import { collapse, fade, transitions } from '../../design-system/motion/presets'
import { duration, easing, stagger } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useTimeout } from '../../hooks/use-timers'
import { cx } from '../../utilities/cx'
import s from './lead-scoring.module.css'

export type LeadSort = 'score' | 'newest'
export type LeadCrmId = 'hubspot' | 'salesforce'
export type LeadCompanyMarkId = 'vercel' | 'ramp' | 'linear' | 'notion' | 'retool' | 'figma'
export type LeadSignalKind = 'pricing' | 'team' | 'hiring' | 'email' | 'demo' | 'stack' | 'docs' | 'repo' | 'security'

export interface LeadBreakdownItem {
  id: string
  label: string
  /** 0 to 100. */
  value: number
  /** Weights of all items add up to 1. */
  weight: number
}

/** One inbound lead. */
export interface Lead {
  /** Stable id, used as the React key and for push state. */
  id: string
  /** Person's name. */
  name: string
  /** Job title. Hidden in the row on narrow cards. */
  title: string
  /** Company name. */
  company: string
  /** A built in mark id or your own 20px logo node. Falls back to a monogram. */
  mark?: LeadCompanyMarkId | ReactNode
  /** Arrival time, already formatted. */
  received: string
  /** The model's one line reason for the score. */
  reason: string
  /** Chips in the open row. */
  signals?: { kind: LeadSignalKind; label: string }[]
  /** Score factors that add up to the score. */
  breakdown?: LeadBreakdownItem[]
  /** 0 to 100. Overrides the breakdown sum. */
  score?: number
  /** Still being scored: the ring spins and the reason pulses. */
  scoring?: boolean
  /** CRMs the lead already lives in. */
  pushedTo?: LeadCrmId[]
}

const factors = (a: number, b: number, c: number, d: number): LeadBreakdownItem[] => [
  { id: 'fit', label: 'Company fit', value: a, weight: 0.35 },
  { id: 'intent', label: 'Buying intent', value: b, weight: 0.3 },
  { id: 'engagement', label: 'Engagement', value: c, weight: 0.2 },
  { id: 'timing', label: 'Timing', value: d, weight: 0.15 },
]

/** Sample leads, newest first. */
export const leadScoringSamples: Lead[] = [
  { id: 'alex', name: 'Alex Kim', title: 'Product designer', company: 'Figma', mark: 'figma', received: '2m ago', reason: 'Single seat, downloaded the free kit only', breakdown: factors(51, 47, 44, 42), signals: [{ kind: 'docs', label: 'Free kit download' }, { kind: 'pricing', label: 'Viewed pricing once' }] },
  { id: 'sofia', name: 'Sofia Lindqvist', title: 'Engineering manager', company: 'Retool', mark: 'retool', received: '6m ago', reason: 'Series C, 40 engineers, visited pricing 3x', breakdown: factors(90, 88, 86, 85), signals: [{ kind: 'pricing', label: 'Visited pricing 3x' }, { kind: 'team', label: '40 engineers' }, { kind: 'hiring', label: 'Hiring platform roles' }] },
  { id: 'tomas', name: 'Tomás Herrera', title: 'Design engineer', company: 'Linear', mark: 'linear', received: '14m ago', reason: 'Starred the repo, opened 2 of 3 emails', breakdown: factors(66, 62, 60, 60), signals: [{ kind: 'repo', label: 'Starred the repo' }, { kind: 'email', label: 'Opened 2 of 3 emails' }] },
  { id: 'daniel', name: 'Daniel Okafor', title: 'Staff engineer', company: 'Notion', mark: 'notion', received: '38m ago', reason: 'Read 6 docs pages, asked about SAML', breakdown: factors(74, 72, 70, 68), signals: [{ kind: 'docs', label: 'Read 6 docs pages' }, { kind: 'security', label: 'Asked about SAML' }] },
  { id: 'priya', name: 'Priya Nair', title: 'Director of platform', company: 'Vercel', mark: 'vercel', received: '1h ago', reason: 'Enterprise page twice, 3 teammates signed up', breakdown: factors(84, 82, 80, 78), signals: [{ kind: 'pricing', label: 'Enterprise page twice' }, { kind: 'team', label: '3 teammates signed up' }] },
  { id: 'maya', name: 'Maya Chen', title: 'VP of Engineering', company: 'Ramp', mark: 'ramp', received: '3h ago', reason: 'Booked a demo, 120 engineers, contract ends Dec', breakdown: factors(96, 95, 92, 90), signals: [{ kind: 'demo', label: 'Demo booked Oct 29' }, { kind: 'pricing', label: 'Compared plans' }, { kind: 'team', label: '12 trial seats' }, { kind: 'security', label: 'Asked about SSO' }] },
]

const crmNames: Record<LeadCrmId, string> = { hubspot: 'HubSpot', salesforce: 'Salesforce' }
const signalIcons: Record<LeadSignalKind, LucideIcon> = { pricing: Eye, team: Users, hiring: Briefcase, email: Mail, demo: CalendarCheck, stack: Layers, docs: BookOpen, repo: GitBranch, security: KeyRound }

/** Weighted sum of the breakdown, or the explicit score. */
function leadScore(lead: Lead) {
  if (typeof lead.score === 'number') return Math.round(lead.score)
  if (!lead.breakdown?.length) return 0
  return Math.round(lead.breakdown.reduce((sum, f) => sum + f.value * f.weight, 0))
}
const band = (score: number) => (score >= 80 ? 'Strong fit' : score >= 60 ? 'Good fit' : 'Weak fit')
const bandColor = (score: number) => (score >= 80 ? 'var(--success)' : score >= 60 ? 'var(--warning)' : 'var(--text-muted)')

/** Generated company artwork, simple shapes in the current text color. */
function CompanyMark({ lead }: { lead: Lead }) {
  const mark = lead.mark
  if (mark && typeof mark !== 'string') return <>{mark}</>
  const common = { width: 20, height: 20, viewBox: '0 0 20 20', 'aria-hidden': true, fill: 'currentColor' } as const
  switch (mark) {
    case 'vercel':
      return <svg {...common}><path d="M10 3 18 16H2z" /></svg>
    case 'ramp':
      return <svg {...common} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M3 15c6 0 11-4 13-11" /><path d="M7 15c3-1 6-3 8-6" /></svg>
    case 'retool':
      return <svg {...common}><rect x="2" y="3" width="13" height="4" rx="1.5" /><rect x="5" y="8.5" width="13" height="3.5" rx="1.5" /><rect x="2" y="14" width="7" height="3" rx="1.5" /></svg>
    case 'notion':
      return <svg {...common}><rect x="3" y="3" width="14" height="14" rx="3" fill="none" stroke="currentColor" strokeWidth="1.8" /><path d="M7 14V6l6 8V6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" /></svg>
    case 'linear':
      return (
        <svg {...common}>
          <circle cx="10" cy="10" r="8" fill="var(--tone-violet)" />
          <path d="M4 13 7 16M3.5 10 10 16.5M5.5 7 13 14.5M8 4.5 15.5 12" stroke="white" strokeWidth="1.2" strokeLinecap="round" fill="none" />
        </svg>
      )
    case 'figma':
      return (
        <svg {...common}>
          <circle cx="7" cy="4.5" r="2.7" fill="var(--tone-rose)" />
          <circle cx="13" cy="4.5" r="2.7" fill="var(--tone-amber)" />
          <circle cx="7" cy="10" r="2.7" fill="var(--tone-orchid)" />
          <circle cx="13" cy="10" r="2.7" fill="var(--tone-sky)" />
          <circle cx="7" cy="15.5" r="2.7" fill="var(--tone-teal)" />
        </svg>
      )
    default:
      return <span aria-hidden="true" style={{ fontSize: 'var(--text-base)', fontWeight: 500 }}>{lead.company.slice(0, 1)}</span>
  }
}

function CrmGlyph({ crm, size = 16 }: { crm: LeadCrmId; size?: number }) {
  if (crm === 'salesforce') {
    return (
      <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden="true" fill="var(--tone-sky)">
        <path d="M8 5.5a3.6 3.6 0 0 1 6.2 1.2A3.2 3.2 0 0 1 16 12.8 3 3 0 0 1 12.2 14 3.6 3.6 0 0 1 6.6 13.600 3.200 3.200 0 0 1 4.200 8.300 3.600 3.600 0 0 1 8 5.500z" />
      </svg>
    )
  }
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="var(--tone-amber)" strokeWidth="1.8" strokeLinecap="round">
      <circle cx="11" cy="11.500" r="3.200" />
      <path d="M11 8.300V4.500M7.800 6.500 9.500 8.800M14 14.700 16 16.500" />
      <circle cx="11" cy="3.500" r="1.200" fill="var(--tone-amber)" stroke="none" />
      <circle cx="16.500" cy="17" r="1.200" fill="var(--tone-amber)" stroke="none" />
      <path d="M7.800 11.500H4.800" />
    </svg>
  )
}

/** Ring and number share one motion value, so they count up together. */
function ScoreRing({ score, scoring, replay, reduced }: { score: number; scoring: boolean; replay: number; reduced: boolean }) {
  const value = useMotionValue(score)
  const arc = useTransform(value, (v) => v / 100)
  const visible = useTransform(value, (v) => (v > 0.5 ? 1 : 0))
  const label = useRef<HTMLSpanElement>(null)
  const seen = useRef<number | null>(null)

  useEffect(() => {
    const write = (v: number) => {
      if (label.current) label.current.textContent = scoring ? '' : String(Math.round(v))
    }
    write(value.get())
    return value.on('change', write)
  }, [value, scoring])

  useEffect(() => {
    if (scoring) return
    if (reduced) {
      value.set(score)
      return
    }
    if (seen.current !== replay) {
      value.jump(0)
      seen.current = replay
    }
    const controls = animate(value, score, transitions.number)
    return () => controls.stop()
  }, [score, scoring, replay, reduced, value])

  const color = bandColor(score)
  return (
    <span className={s.ringWrap} aria-hidden="true">
      <svg className={s.ring} viewBox="0 0 36 36">
        <circle cx="18" cy="18" r="15" fill="none" stroke="var(--border)" strokeWidth="3" />
        {scoring ? (
          <circle className={s.ringSpin} cx="18" cy="18" r="15" fill="none" stroke="var(--text-muted)" strokeWidth="3" strokeLinecap="round" strokeDasharray="22 100" />
        ) : (
          <motion.circle cx="18" cy="18" r="15" fill="none" stroke={color} strokeWidth="3" strokeLinecap="round" transform="rotate(-90 18 18)" style={{ pathLength: arc, opacity: visible }} />
        )}
      </svg>
      <span ref={label} className={s.ringNum} />
    </span>
  )
}

type PushStatus = 'pending' | 'done' | 'error'

const simulate = (signal: AbortSignal, ms: number) =>
  new Promise<void>((resolve, reject) => {
    const id = window.setTimeout(resolve, ms)
    signal.addEventListener('abort', () => {
      window.clearTimeout(id)
      reject(new DOMException('Aborted', 'AbortError'))
    })
  })

function SortControl({ value, onChange }: { value: LeadSort; onChange: (sort: LeadSort) => void }) {
  const id = useId()
  const reduced = useReducedMotion()
  const options: { id: LeadSort; label: string }[] = [{ id: 'score', label: 'Score' }, { id: 'newest', label: 'Newest' }]
  const onKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0
    if (!step) return
    event.preventDefault()
    const next = options[(options.findIndex((o) => o.id === value) + step + options.length) % options.length]
    onChange(next.id)
    const host = event.currentTarget
    window.requestAnimationFrame(() => host.querySelector<HTMLElement>(`[data-sort="${next.id}"]`)?.focus())
  }
  return (
    <div className={s.segment} role="radiogroup" aria-label="Sort leads" onKeyDown={onKey}>
      {options.map((o) => (
        <button key={o.id} type="button" role="radio" aria-checked={value === o.id} tabIndex={value === o.id ? 0 : -1} data-sort={o.id} className={s.segmentItem} onClick={() => onChange(o.id)}>
          {value === o.id && <motion.span layoutId={`${id}-pill`} className={s.segmentPill} transition={reduced ? { duration: 0 } : transitions.layout} />}
          {o.label}
        </button>
      ))}
    </div>
  )
}

function CrmPicker({ crms, value, onChange, label }: { crms: LeadCrmId[]; value: LeadCrmId; onChange: (crm: LeadCrmId) => void; label: string }) {
  const onKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
    if (!step) return
    event.preventDefault()
    const next = crms[(crms.indexOf(value) + step + crms.length) % crms.length]
    onChange(next)
    const host = event.currentTarget
    window.requestAnimationFrame(() => host.querySelector<HTMLElement>(`[data-crm="${next}"]`)?.focus())
  }
  return (
    <div className={s.crmGroup} role="radiogroup" aria-label={label} onKeyDown={onKey}>
      {crms.map((crm) => (
        <button key={crm} type="button" role="radio" aria-checked={value === crm} aria-label={crmNames[crm]} data-crm={crm} tabIndex={value === crm ? 0 : -1} className={s.crmOpt} onClick={() => onChange(crm)}>
          <CrmGlyph crm={crm} />
        </button>
      ))}
    </div>
  )
}

export interface LeadScoringProps {
  /** Leads to show, newest first. */
  leads?: Lead[]
  /** Card title. */
  title?: string
  /** Line under the title. Defaults to the number of new leads. */
  description?: ReactNode
  /** Controlled sort. Newest keeps the array order. */
  sort?: LeadSort
  /** Starting sort when uncontrolled. */
  defaultSort?: LeadSort
  /** Called when the sort control changes. */
  onSortChange?: (sort: LeadSort) => void
  /** CRMs a lead can be pushed to. The first is the default destination; one entry hides the picker. */
  crms?: LeadCrmId[]
  /** Creates the contact and deal. Resolve for done, reject for the error state with a retry. Without it pushes are simulated. */
  onPush?: (lead: Lead, crm: LeadCrmId, signal: AbortSignal) => Promise<void>
  /** Shows a rescore button. Mark leads scoring while you rescore them. The sample card rescores on its own. */
  onRescore?: () => void
  /** Plays the intro once when the card scrolls into view: scores land, the top lead opens and is pushed. */
  autoPlay?: boolean
  /** Lead open on first render. */
  defaultExpandedId?: string | null
  /** Class on the card. */
  className?: string
}

/** Inbound leads ranked by fit score with reasons, a weighted breakdown and a push to a CRM. Sample data, simulated pushes. */
export function LeadScoring({ leads: leadsProp, title = 'Inbound leads', description, sort: sortProp, defaultSort = 'score', onSortChange, crms = ['hubspot', 'salesforce'], onPush, onRescore, autoPlay, defaultExpandedId = null, className }: LeadScoringProps) {
  const sample = !leadsProp
  const leads = leadsProp ?? leadScoringSamples
  const play = autoPlay ?? sample
  const reduced = useReducedMotion()
  const baseId = useId()
  const later = useTimeout()
  const cardRef = useRef<HTMLElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const touched = useRef(false)
  const controller = useRef<AbortController | null>(null)

  const [innerSort, setInnerSort] = useState<LeadSort>(defaultSort)
  const sort = sortProp ?? innerSort
  const [openId, setOpenId] = useState<string | null>(defaultExpandedId)
  const [pushes, setPushes] = useState<Record<string, PushStatus>>({})
  const [picked, setPicked] = useState<Record<string, LeadCrmId>>({})
  const [rescoring, setRescoring] = useState(false)
  const [replay, setReplay] = useState(0)
  const [note, setNote] = useState('')

  useEffect(() => {
    controller.current = new AbortController()
    const current = controller.current
    return () => current.abort()
  }, [])

  const ordered = useMemo(() => (sort === 'score' ? [...leads].sort((a, b) => leadScore(b) - leadScore(a)) : leads), [leads, sort])
  const crmOf = (lead: Lead) => picked[lead.id] ?? crms[0]
  const statusOf = (lead: Lead, crm: LeadCrmId): PushStatus | 'idle' => pushes[`${lead.id}:${crm}`] ?? (lead.pushedTo?.includes(crm) ? 'done' : 'idle')

  const push = useCallback(
    async (lead: Lead, crm: LeadCrmId) => {
      const key = `${lead.id}:${crm}`
      const signal = (controller.current ??= new AbortController()).signal
      setPushes((p) => ({ ...p, [key]: 'pending' }))
      setNote(`Pushing ${lead.name} to ${crmNames[crm]}`)
      try {
        if (onPush) await onPush(lead, crm, signal)
        else await simulate(signal, 900)
        if (signal.aborted) return
        setPushes((p) => ({ ...p, [key]: 'done' }))
        setNote(`${lead.name} pushed to ${crmNames[crm]}${onPush ? '' : ' (simulated)'}`)
      } catch {
        if (signal.aborted) return
        setPushes((p) => ({ ...p, [key]: 'error' }))
        setNote(`Push to ${crmNames[crm]} failed for ${lead.name}. Try again.`)
      }
    },
    [onPush],
  )
  const pushRef = useRef(push)
  useEffect(() => {
    pushRef.current = push
  })

  // Intro: once the card is on screen, the top lead opens and is pushed to the first CRM, unless the user got there first.
  useEffect(() => {
    if (!play || !cardRef.current) return
    const top = [...leads].sort((a, b) => leadScore(b) - leadScore(a))[0]
    if (!top) return
    let started = false
    const run = () => {
      if (started) return
      started = true
      later(() => {
        if (touched.current) return
        setOpenId(top.id)
        later(() => {
          if (!touched.current && !top.pushedTo?.includes(crms[0])) void pushRef.current(top, crms[0])
        }, 700)
      }, 900)
    }
    if (typeof IntersectionObserver === 'undefined') {
      run()
      return
    }
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        run()
        observer.disconnect()
      }
    })
    observer.observe(cardRef.current)
    return () => observer.disconnect()
    // The intro is meant to run once for the first set of leads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [play])

  const changeSort = (next: LeadSort) => {
    touched.current = true
    setInnerSort(next)
    onSortChange?.(next)
  }
  const toggle = (id: string) => {
    touched.current = true
    setOpenId((cur) => (cur === id ? null : id))
  }
  const rescore = () => {
    touched.current = true
    if (onRescore) {
      onRescore()
      setNote('Rescoring leads')
      return
    }
    setRescoring(true)
    setNote('Rescoring leads')
    later(() => {
      setRescoring(false)
      setReplay((n) => n + 1)
      setNote('Scores updated')
    }, 1400)
  }

  const onListKey = (event: KeyboardEvent<HTMLUListElement>) => {
    const target = event.target as HTMLElement
    if (!target.hasAttribute('data-lead-trigger')) return
    const triggers = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('[data-lead-trigger]'))
    const at = triggers.indexOf(target)
    const next = event.key === 'ArrowDown' ? at + 1 : event.key === 'ArrowUp' ? at - 1 : event.key === 'Home' ? 0 : event.key === 'End' ? triggers.length - 1 : -1
    if (next < 0 || next >= triggers.length) return
    event.preventDefault()
    triggers[next].focus()
  }

  const showRescore = Boolean(onRescore) || sample
  const spinTransition = reduced ? { duration: 0 } : transitions.collapse

  return (
    <section ref={cardRef} className={cx(s.card, className)} aria-label={title}>
      <header className={s.header}>
        <div className={s.headText}>
          <h3 className={s.title}>{title}</h3>
          <p className={s.description}>
            {description ?? (
              <>
                <Sparkle size={14} className={s.descIcon} aria-hidden="true" fill="currentColor" />
                {leads.length} new today
              </>
            )}
          </p>
        </div>
        <SortControl value={sort} onChange={changeSort} />
        {showRescore && (
          <button type="button" className={s.iconBtn} aria-label="Rescore leads" onClick={rescore}>
            <RotateCw size={16} className={rescoring && !reduced ? s.spin : undefined} aria-hidden="true" />
          </button>
        )}
      </header>

      <ul ref={listRef} className={s.list} onKeyDown={onListKey}>
        {ordered.map((lead) => {
          const score = leadScore(lead)
          const open = openId === lead.id
          const crm = crmOf(lead)
          const status = statusOf(lead, crm)
          const synced = crms.some((c) => statusOf(lead, c) === 'done') || Boolean(lead.pushedTo?.length)
          const scoring = Boolean(lead.scoring) || rescoring
          const panelId = `${baseId}-${lead.id}`
          return (
            <motion.li key={lead.id} className={s.item} data-open={open} layout={reduced ? false : 'position'} transition={reduced ? { duration: 0 } : transitions.layout}>
              <button
                type="button"
                className={s.row}
                data-lead-trigger=""
                aria-expanded={open}
                aria-controls={panelId}
                onClick={() => toggle(lead.id)}
              >
                <span className={s.mark}><CompanyMark lead={lead} /></span>
                <span className={s.head}>
                  <span className={s.name}>{lead.name}</span>{' '}
                  <span className={s.role}>{lead.title}, {lead.company}</span>
                </span>{' '}
                <span className={s.reason} data-scoring={scoring}>{lead.reason}</span>{' '}
                <span className={s.time}>
                  <AnimatePresence mode="popLayout" initial={false}>
                    <motion.span key={synced ? 'synced' : 'time'} className={cx(s.timeSwap, synced && s.synced)} {...fade} transition={reduced ? { duration: 0 } : fade.transition}>
                      {synced ? (
                        <>
                          <CrmGlyph crm={crms.find((c) => statusOf(lead, c) === 'done') ?? lead.pushedTo?.[0] ?? crms[0]} size={14} />
                          Synced
                        </>
                      ) : (
                        lead.received
                      )}
                    </motion.span>
                  </AnimatePresence>
                </span>
                <ScoreRing score={score} scoring={scoring} replay={replay} reduced={reduced} />
                <span className={s.srOnly}> {scoring ? 'Scoring' : `Score ${score}, ${band(score)}`}</span>
                <ChevronDown className={s.chev} size={16} aria-hidden="true" />
              </button>

              <AnimatePresence initial={false}>
                {open && (
                  <motion.div id={panelId} role="region" aria-label={`${lead.name} score details`} className={s.details} {...collapse} transition={spinTransition}>
                    <div className={s.detailsInner}>
                      {lead.signals && lead.signals.length > 0 && (
                        <ul className={s.chips} aria-label="Signals">
                          {lead.signals.map((signal, i) => {
                            const Icon = signalIcons[signal.kind]
                            return (
                              <motion.li key={signal.label} className={s.chip} initial={reduced ? false : { opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={reduced ? { duration: 0 } : { duration: duration.standard, ease: easing.enter, delay: i * stagger.item }}>
                                <Icon size={14} aria-hidden="true" />
                                {signal.label}
                              </motion.li>
                            )
                          })}
                        </ul>
                      )}
                      {lead.breakdown && (
                        <ul className={s.bars} aria-label={`Score breakdown, ${score} of 100, ${band(score)}`}>
                          {lead.breakdown.map((f, i) => (
                            <li key={f.id} className={s.bar}>
                              <span>{f.label}</span>
                              <span className={s.barTrack} role="meter" aria-label={f.label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={f.value}>
                                <motion.span className={s.barFill} style={{ display: 'block' }} initial={reduced ? false : { scaleX: 0 }} animate={{ scaleX: f.value / 100 }} transition={reduced ? { duration: 0 } : { ...transitions.spring, delay: i * 0.03 }} />
                              </span>
                              <span className={s.barValue}>{f.value}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                      <div className={s.foot}>
                        <span className={s.status}>
                          <AnimatePresence mode="wait" initial={false}>
                            <motion.span key={status} style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--space-2)', minWidth: 0 }} {...fade} transition={reduced ? { duration: 0 } : fade.transition}>
                              {status === 'done' && <Check size={14} className={s.ok} aria-hidden="true" />}
                              {status === 'error' && <TriangleAlert size={14} className={s.bad} aria-hidden="true" />}
                              <span>
                                {status === 'done' && `Contact and deal created in ${crmNames[crm]}`}
                                {status === 'pending' && `Creating contact and deal in ${crmNames[crm]}`}
                                {status === 'error' && `Push to ${crmNames[crm]} failed`}
                                {status === 'idle' && `Create a contact and deal in ${crmNames[crm]}`}
                              </span>
                            </motion.span>
                          </AnimatePresence>
                        </span>
                        {crms.length > 1 && <CrmPicker crms={crms} value={crm} label={`CRM for ${lead.name}`} onChange={(c) => setPicked((p) => ({ ...p, [lead.id]: c }))} />}
                        <Button
                          size="sm"
                          variant={status === 'done' ? 'secondary' : 'primary'}
                          className={cx(s.pushBtn, status === 'done' && s.doneBtn)}
                          loading={status === 'pending'}
                          disabled={status === 'done'}
                          onClick={() => {
                            touched.current = true
                            void push(lead, crm)
                          }}
                        >
                          {status === 'done' ? (
                            <>
                              <Check size={14} aria-hidden="true" /> In {crmNames[crm]}
                            </>
                          ) : status === 'error' ? (
                            'Retry'
                          ) : (
                            `Push to ${crmNames[crm]}`
                          )}
                        </Button>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.li>
          )
        })}
      </ul>
      <span className={s.srOnly} role="status" aria-live="polite">{note}</span>
    </section>
  )
}
