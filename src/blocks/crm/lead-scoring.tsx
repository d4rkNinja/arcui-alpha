'use client'
import { AnimatePresence, motion } from 'motion/react'
import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { BookOpen, Briefcase, CalendarCheck, Check, ChevronDown, Eye, GitBranch, KeyRound, Layers, Mail, RotateCw, Users, type LucideIcon } from 'lucide-react'
import { Button } from '../../components/actions/button/button'
import { GlideHighlight } from '../../design-system/motion/indicator'
import { cascade, transitions } from '../../design-system/motion/presets'
import { distance, iconSize, stagger } from '../../design-system/tokens/tokens'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { ToggleGroup, ToggleGroupItem } from '../../components/inputs/toggle-group/toggle-group'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useTimeout } from '../../hooks/use-timers'
import { cx } from '../../utilities/cx'
import { shapePaths, type LogoShape } from '../marketing/customer-logos-data'
import { leadLedgerSvg, leadMarkSvg } from './lead-scoring-art'
import { ScoreRing } from './lead-scoring-ring'
import s from './lead-scoring.module.css'

export type LeadSort = 'score' | 'newest'
/** Sample destinations a lead can be pushed to. */
export type LeadCrmId = 'relay' | 'stackline' | 'sprigbook' | 'rowledger'
/** Earlier built in marks, still accepted. */
export type LeadCompanyMarkId = 'leaf' | 'sprout' | 'tunnel' | 'drop' | 'terrace' | 'bloom'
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
  /** Contact name. */
  name: string
  /** Job title. Hidden in the row on narrow cards. */
  title: string
  /** Company name. */
  company: string
  /** A built in shape or your own 24px logo node. Falls back to a monogram. */
  mark?: LeadCompanyMarkId | LogoShape | ReactNode
  /** Arrival time, already formatted. */
  received: string
  /** The scoring model's one line reason for the score. */
  reason: string
  /** Evidence shown when the lead is open. */
  signals?: { kind: LeadSignalKind; label: string }[]
  /** Score factors that add up to the score. */
  breakdown?: LeadBreakdownItem[]
  /** 0 to 100. Overrides the breakdown sum. */
  score?: number
  /** Still being scored: the ring turns and the reason pulses. */
  scoring?: boolean
  /** Destinations the lead already lives in. */
  pushedTo?: LeadCrmId[]
}

const factors = (a: number, b: number, c: number, d: number): LeadBreakdownItem[] => [
  { id: 'fit', label: 'Company fit', value: a, weight: 0.35 },
  { id: 'intent', label: 'Buying intent', value: b, weight: 0.3 },
  { id: 'engagement', label: 'Engagement', value: c, weight: 0.2 },
  { id: 'timing', label: 'Timing', value: d, weight: 0.15 },
]

/** Sample inbound leads for a team software product, newest first. All people and companies are fictional. */
export const leadScoringSamples: Lead[] = [
  { id: 'alex', name: 'Alex Kim', title: 'Product designer', company: 'Tessera', mark: 'tiles', received: '2m ago', reason: 'One seat, downloaded the starter kit only', breakdown: factors(38, 45, 54, 62), signals: [{ kind: 'docs', label: 'Downloaded starter kit' }, { kind: 'pricing', label: 'Viewed pricing once' }] },
  { id: 'sofia', name: 'Sofia Lindqvist', title: 'Engineering manager', company: 'Halcyon', mark: 'halves', received: '6m ago', reason: '40 engineers, visited pricing three times', breakdown: factors(92, 88, 86, 82), signals: [{ kind: 'pricing', label: 'Pricing page, 3 visits' }, { kind: 'team', label: '40 engineers' }, { kind: 'hiring', label: 'Hiring platform engineers' }] },
  { id: 'tomas', name: 'Tomás Herrera', title: 'Design engineer', company: 'Meridian', mark: 'orbit', received: '14m ago', reason: 'Starred the repository, opened 2 of 3 emails', breakdown: factors(66, 60, 62, 64), signals: [{ kind: 'repo', label: 'Starred the repository' }, { kind: 'email', label: 'Opened 2 of 3 emails' }] },
  { id: 'daniel', name: 'Daniel Okafor', title: 'Staff engineer', company: 'Cobalt', mark: 'cube', received: '38m ago', reason: 'Read six docs pages, asked about single sign on', breakdown: factors(74, 72, 72, 68), signals: [{ kind: 'docs', label: 'Read 6 docs pages' }, { kind: 'security', label: 'Asked about SAML' }] },
  { id: 'priya', name: 'Priya Nair', title: 'Director of platform', company: 'Northwind', mark: 'peak', received: '1h ago', reason: 'Enterprise page twice, three teammates signed up', breakdown: factors(86, 82, 80, 76), signals: [{ kind: 'stack', label: 'Visited enterprise page' }, { kind: 'team', label: '3 teammates signed up' }] },
  { id: 'maya', name: 'Maya Chen', title: 'VP of engineering', company: 'Relayline', mark: 'chevrons', received: '3h ago', reason: 'Booked a demo, 120 engineers, contract ends in December', breakdown: factors(96, 95, 92, 90), signals: [{ kind: 'demo', label: 'Demo booked Mar 29' }, { kind: 'pricing', label: 'Compared plans' }, { kind: 'team', label: '12 trial seats' }, { kind: 'security', label: 'Asked about SSO' }] },
]

const crmNames: Record<LeadCrmId, string> = { relay: 'Relay CRM', stackline: 'Stackline', sprigbook: 'Sprigbook', rowledger: 'Rowledger' }
const signalIcons: Record<LeadSignalKind, LucideIcon> = { pricing: Eye, team: Users, hiring: Briefcase, email: Mail, demo: CalendarCheck, stack: Layers, docs: BookOpen, repo: GitBranch, security: KeyRound }
const markTones = ['tone-orchid', 'tone-amber', 'tone-violet', 'tone-blue', 'tone-teal', 'tone-rose'] as const
/** Weighted sum of the breakdown, or the explicit score. */
function leadScore(lead: Lead) {
  if (typeof lead.score === 'number') return Math.round(lead.score)
  if (!lead.breakdown?.length) return 0
  return Math.round(lead.breakdown.reduce((sum, f) => sum + f.value * f.weight, 0))
}
const band = (score: number) => (score >= 80 ? 'Strong fit' : score >= 60 ? 'Good fit' : 'Weak fit')
const bandKey = (score: number) => (score >= 80 ? 'strong' : score >= 60 ? 'good' : 'weak')

function CompanyMark({ lead }: { lead: Lead }) {
  const mark = lead.mark
  if (mark && typeof mark === 'object') return <span className={s.mark}>{mark}</span>
  const tone = { color: `var(--${markTones[[...lead.company].reduce((sum, c) => sum + c.charCodeAt(0), 0) % markTones.length]})` }
  if (typeof mark === 'string' && mark in leadMarkSvg) return <span className={s.mark} style={tone} aria-hidden="true" dangerouslySetInnerHTML={{ __html: leadMarkSvg[mark as LeadCompanyMarkId] }} />
  if (typeof mark === 'string' && mark in shapePaths) return <span className={s.mark} style={tone} aria-hidden="true"><svg viewBox="0 0 24 24"><path d={shapePaths[mark as LogoShape]} fill="currentColor" fillRule="evenodd" /></svg></span>
  return <span aria-hidden="true" className={cx(s.mark, s.monogram)}>{lead.company.slice(0, 1)}</span>
}

function CrmGlyph({ crm }: { crm: LeadCrmId }) {
  return <span className={s.glyph} aria-hidden="true" dangerouslySetInnerHTML={{ __html: leadLedgerSvg[crm] }} />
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
  return <SegmentedControl label="Order leads" value={value} onValueChange={(next) => onChange(next as LeadSort)} options={[{ value: 'score', label: 'Score' }, { value: 'newest', label: 'Newest' }]} />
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
  /** Destinations a lead can be pushed to. The first is the default; one entry hides the picker. */
  crms?: LeadCrmId[]
  /** Creates the contact and deal. Resolve for done, reject for the error state with a retry. Without it pushes are simulated. */
  onPush?: (lead: Lead, crm: LeadCrmId, signal: AbortSignal) => Promise<void>
  /** Shows a rescore button. Mark leads scoring while you rescore them. The sample list rescores on its own. */
  onRescore?: () => void
  /** Plays the intro once when the card scrolls into view: the top lead opens and is pushed. */
  autoPlay?: boolean
  /** Lead open on first render. The sample list opens its top lead. */
  defaultExpandedId?: string | null
  /** Class on the root. */
  className?: string
}

/** Inbound leads ranked by fit score, each with a ring, a one line reason, its signals and weighted breakdown, and a push to a CRM. Sample data, simulated pushes. */
export function LeadScoring({ leads: leadsProp, title = 'Inbound leads', description, sort: sortProp, defaultSort = 'score', onSortChange, crms = ['relay', 'stackline'], onPush, onRescore, autoPlay = false, defaultExpandedId, className }: LeadScoringProps) {
  const sample = !leadsProp
  const leads = leadsProp ?? leadScoringSamples
  const reduced = useReducedMotion()
  const baseId = useId()
  const later = useTimeout()
  const cardRef = useRef<HTMLElement>(null)
  const touched = useRef(false)
  const controller = useRef<AbortController | null>(null)

  const [innerSort, setInnerSort] = useState<LeadSort>(defaultSort)
  const sort = sortProp ?? innerSort
  const [openId, setOpenId] = useState<string | null>(defaultExpandedId !== undefined ? defaultExpandedId : sample ? 'maya' : null)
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

  // Intro: once the card is on screen, the top lead opens and is pushed, unless the user got there first.
  useEffect(() => {
    if (!autoPlay || !cardRef.current || typeof IntersectionObserver === 'undefined') return
    const top = [...leads].sort((a, b) => leadScore(b) - leadScore(a))[0]
    if (!top) return
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return
      observer.disconnect()
      later(() => {
        if (touched.current) return
        setOpenId(top.id)
        later(() => {
          if (!touched.current && !top.pushedTo?.includes(crms[0])) void pushRef.current(top, crms[0])
        }, 700)
      }, 900)
    })
    observer.observe(cardRef.current)
    return () => observer.disconnect()
    // The intro is meant to run once for the first set of leads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoPlay])

  /* Rows deal in only after the person asks for a new order, never on first render. */
  const [dealt, setDealt] = useState(false)
  const changeSort = (next: LeadSort) => {
    setDealt(true)
    touched.current = true
    setInnerSort(next)
    onSortChange?.(next)
  }
  const toggle = (id: string) => {
    touched.current = true
    setOpenId((cur) => (cur === id ? null : id))
  }
  const rescore = () => {
    setDealt(true)
    touched.current = true
    setNote('Rescoring leads')
    if (onRescore) {
      onRescore()
      return
    }
    setRescoring(true)
    later(() => {
      setRescoring(false)
      setReplay((n) => n + 1)
      setNote('Scores updated')
    }, 1400)
  }

  const onListKey = (event: KeyboardEvent<HTMLUListElement>) => {
    const target = event.target as HTMLElement
    if (event.key === 'Escape' && openId) {
      const trigger = event.currentTarget.querySelector<HTMLElement>('[data-lead-trigger][aria-expanded="true"]')
      setOpenId(null)
      trigger?.focus()
      return
    }
    if (!target.hasAttribute('data-lead-trigger')) return
    const triggers = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('[data-lead-trigger]'))
    const at = triggers.indexOf(target)
    const next = event.key === 'ArrowDown' ? at + 1 : event.key === 'ArrowUp' ? at - 1 : event.key === 'Home' ? 0 : event.key === 'End' ? triggers.length - 1 : -1
    if (next < 0 || next >= triggers.length) return
    event.preventDefault()
    triggers[next].focus()
  }

  const showRescore = Boolean(onRescore) || sample

  const renderDetail = (lead: Lead) => {
    const crm = crmOf(lead)
    const status = statusOf(lead, crm)
    return (
      <div className={s.detail}>
        {lead.signals && lead.signals.length > 0 && (
          <ul className={s.signals} aria-label="Signals">
            {lead.signals.map((signal, i) => {
              const Icon = signalIcons[signal.kind]
              return (
                <motion.li key={signal.label} className={s.signal} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={reduced ? transitions.instant : { ...transitions.enter, delay: i * stagger.item }}>
                  <Icon size={iconSize.sm} aria-hidden="true" />
                  {signal.label}
                </motion.li>
              )
            })}
          </ul>
        )}

        {lead.breakdown && (
          <ul className={s.bars} aria-label={`Score breakdown, ${leadScore(lead)} of 100`}>
            {lead.breakdown.map((f, i) => (
              <li key={f.id} className={s.bar}>
                <span>{f.label}</span>
                <span className={s.barTrack} role="meter" aria-label={`${f.label}, weighted ${Math.round(f.weight * 100)}%`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={f.value}>
                  <motion.span className={s.barFill} initial={reduced ? false : { scaleX: 0 }} animate={{ scaleX: f.value / 100 }} transition={reduced ? transitions.instant : { ...transitions.spring, delay: i * stagger.item }} />
                </span>
                <span className={s.barValue}>{f.value}</span>
              </li>
            ))}
          </ul>
        )}

        <div className={s.foot}>
          {crms.length > 1 && (
            <ToggleGroup label={`Destination for ${lead.name}`} size="sm" value={crm} onValueChange={(next) => setPicked((p) => ({ ...p, [lead.id]: next as LeadCrmId }))}>
              {crms.map((c) => (
                <ToggleGroupItem key={c} value={c}>
                  <span className={s.choice}><CrmGlyph crm={c} />{crmNames[c]}</span>
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          )}
          <Button
            className={s.push}
            variant={status === 'done' ? 'soft' : 'primary'}
            status={status === 'pending' ? 'loading' : status === 'error' ? 'error' : undefined}
            onClick={() => {
              if (status === 'done') return
              touched.current = true
              void push(lead, crm)
            }}
          >
            {status === 'done' ? <><Check size={iconSize.md} aria-hidden="true" /> In {crmNames[crm]}</> : `Push to ${crmNames[crm]}`}
          </Button>
          <p className={s.status} data-tone={status === 'error' ? 'error' : undefined}>
            {status === 'done' && `Contact and deal created${onPush ? '' : '. Sample, nothing was sent.'}`}
            {status === 'pending' && 'Creating contact and deal'}
            {status === 'error' && 'The push failed. Try again.'}
            {status === 'idle' && 'Creates a contact and a deal'}
          </p>
        </div>
      </div>
    )
  }


  return (
    <section ref={cardRef} data-house="" className={cx(s.card, className)} aria-label={title}>
      <header className={s.header}>
        <div className={s.headText}>
          <h3 className={s.title}>{title}</h3>
          <p className={s.description}>{description ?? `${leads.length} new today`}</p>
        </div>
        <div className={s.tools}>
          <SortControl value={sort} onChange={changeSort} />
          {showRescore && (
            <Button type="button" variant="ghost" iconOnly aria-label="Recalculate scores" onClick={rescore}>
              <RotateCw size={iconSize.md} className={rescoring ? s.spin : undefined} aria-hidden="true" />
            </Button>
          )}
        </div>
      </header>

      {/* A new order deals the rows in again from the top. Nothing slides past anything, and the list is never blank. */}
      <ul key={ordered.map((l) => l.id).join()} className={s.list} onKeyDown={onListKey}>
        <GlideHighlight hover="[data-glide-row]" className={s.glide} />
        {ordered.map((lead, index) => {
          const score = leadScore(lead)
          const open = openId === lead.id
          const syncedTo = crms.find((c) => statusOf(lead, c) === 'done') ?? lead.pushedTo?.[0]
          const scoring = Boolean(lead.scoring) || rescoring
          const detailId = `${baseId}-${lead.id}`
          return (
            <motion.li key={lead.id} className={s.item} data-open={open || undefined} initial={dealt && !reduced ? { opacity: 0, y: distance.sm } : false} animate={{ opacity: 1, y: 0 }} transition={reduced ? transitions.instant : cascade(index)}>
              {/* reuse-ok: the whole ranked row is one hit area. */}
              <button type="button" data-glide-row="" className={s.row} data-lead-trigger="" aria-expanded={open} aria-controls={open ? detailId : undefined} onClick={() => toggle(lead.id)}>
                <CompanyMark lead={lead} />
                <span className={s.main}>
                  <span className={s.who}>
                    <span className={s.name}>{lead.name}</span>{' '}
                    <span className={s.role}>{lead.title}, {lead.company}</span>
                  </span>{' '}
                  <span className={s.reason} data-scoring={scoring || undefined}>{lead.reason}</span>{' '}
                  <span className={s.when} data-synced={syncedTo ? '' : undefined}>
                    {syncedTo ? <><CrmGlyph crm={syncedTo} />Synced</> : lead.received}
                  </span>
                </span>
                <ScoreRing score={score} band={bandKey(score)} scoring={scoring} replay={replay} />
                <span className={s.srOnly}> {scoring ? 'Scoring' : `Score ${score}, ${band(score)}`}</span>
                <ChevronDown className={s.chev} size={iconSize.md} aria-hidden="true" />
              </button>
              <AnimatePresence initial={false}>
                {open && (
                  <motion.div key="detail" id={detailId} className={s.fold} role="region" aria-label={`${lead.name} score details`} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={reduced ? transitions.instant : transitions.collapse}>
                    {renderDetail(lead)}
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
