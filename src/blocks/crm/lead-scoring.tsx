'use client'
import { AnimatePresence, animate, motion, useMotionValue, useTransform } from 'motion/react'
import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { BookOpen, Briefcase, CalendarCheck, Check, ChevronRight, Droplets, Eye, KeyRound, Mail, RotateCw, Sprout, TriangleAlert, Users, type LucideIcon } from 'lucide-react'
import { Button } from '../../components/actions/button/button'
import { fade, transitions } from '../../design-system/motion/presets'
import { iconSize, duration, easing, stagger } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useTimeout } from '../../hooks/use-timers'
import { cx } from '../../utilities/cx'
import { leadEmptyArtSvg, leadLedgerSvg, leadMarkSvg } from './lead-scoring-art'
import { ElasticIndicator, GlideHighlight } from '../../design-system/motion/indicator'
import s from './lead-scoring.module.css'

export type LeadSort = 'score' | 'newest'
/** The two sample ledgers a lead can be pushed to. */
export type LeadCrmId = 'sprigbook' | 'rowledger'
/** Built in farm marks. */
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

/** One inbound enquiry from a grower. */
export interface Lead {
  /** Stable id, used as the React key and for push state. */
  id: string
  /** Contact name. */
  name: string
  /** Job title. Hidden in the row on narrow cards. */
  title: string
  /** Farm or nursery name. */
  company: string
  /** A built in mark id or your own 20px logo node. Falls back to a monogram. */
  mark?: LeadCompanyMarkId | ReactNode
  /** Arrival time, already formatted. */
  received: string
  /** The scoring model's one line reason for the score. */
  reason: string
  /** Evidence lines in the detail column. */
  signals?: { kind: LeadSignalKind; label: string }[]
  /** Score factors that add up to the score. */
  breakdown?: LeadBreakdownItem[]
  /** 0 to 100. Overrides the breakdown sum. */
  score?: number
  /** Still being scored: the track slides and the reason pulses. */
  scoring?: boolean
  /** Ledgers the lead already lives in. */
  pushedTo?: LeadCrmId[]
}

const factors = (a: number, b: number, c: number, d: number): LeadBreakdownItem[] => [
  { id: 'fit', label: 'Growing area', value: a, weight: 0.35 },
  { id: 'intent', label: 'Purchase appetite', value: b, weight: 0.3 },
  { id: 'engagement', label: 'Responsiveness', value: c, weight: 0.2 },
  { id: 'timing', label: 'Season timing', value: d, weight: 0.15 },
]

/** Sample enquiries to a greenhouse irrigation startup, newest first. */
export const leadScoringSamples: Lead[] = [
  { id: 'oskar', name: 'Oskar Brennan', title: 'Hobby grower', company: 'Larkhill Seedlings', mark: 'sprout', received: '2m ago', reason: 'One 3 m bench, only downloaded the starter guide', breakdown: factors(38, 45, 44, 52), signals: [{ kind: 'docs', label: 'Downloaded the starter guide' }, { kind: 'pricing', label: 'Opened the timer price once' }] },
  { id: 'rosalind', name: 'Rosalind Achterberg', title: 'Head grower', company: 'Brightfen Tomatoes', mark: 'tunnel', received: '6m ago', reason: '4 ha under glass, priced a 40 zone kit three times', breakdown: factors(92, 88, 86, 85), signals: [{ kind: 'pricing', label: 'Priced a 40 zone kit 3 times' }, { kind: 'team', label: '14 staff on the night shift' }, { kind: 'hiring', label: 'Hiring an irrigation technician' }] },
  { id: 'kaito', name: 'Kaito Verhoeven', title: 'Site engineer', company: 'Saltmarsh Herbs', mark: 'leaf', received: '27m ago', reason: 'Asked for the valve datasheet, opened 2 of 3 emails', breakdown: factors(64, 62, 60, 62), signals: [{ kind: 'repo', label: 'Requested the valve datasheet' }, { kind: 'email', label: 'Opened 2 of 3 emails' }] },
  { id: 'lucia', name: 'Lucía Fontaine', title: 'Operations manager', company: 'Kestrel Orchid House', mark: 'bloom', received: '52m ago', reason: 'Read 6 sensor pages, asked about mist cycles', breakdown: factors(74, 72, 70, 68), signals: [{ kind: 'docs', label: 'Read 6 sensor pages' }, { kind: 'security', label: 'Asked about remote shutoff keys' }] },
  { id: 'ibrahim', name: 'Ibrahim Osei', title: 'Farm director', company: 'Pinewick Berry Co', mark: 'drop', received: '1h ago', reason: 'Two sites, wants the same schedule on both', breakdown: factors(84, 82, 80, 78), signals: [{ kind: 'stack', label: 'Uses a drip timer on 2 sites' }, { kind: 'team', label: '3 colleagues opened the quote' }] },
  { id: 'tamsin', name: 'Tamsin Aldous', title: 'Estate manager', company: 'Hollowmere Nurseries', mark: 'terrace', received: '3h ago', reason: 'Booked a site visit, 11 houses, current kit fails in May', breakdown: factors(96, 95, 92, 90), signals: [{ kind: 'demo', label: 'Site visit booked 14 Mar' }, { kind: 'pricing', label: 'Compared the two kit sizes' }, { kind: 'team', label: '6 staff on site' }, { kind: 'security', label: 'Asked about manual override' }] },
]

const crmNames: Record<LeadCrmId, string> = { sprigbook: 'Sprigbook', rowledger: 'Rowledger' }
const signalIcons: Record<LeadSignalKind, LucideIcon> = { pricing: Eye, team: Users, hiring: Briefcase, email: Mail, demo: CalendarCheck, stack: Droplets, docs: BookOpen, repo: Sprout, security: KeyRound }

/** Weighted sum of the breakdown, or the explicit score. */
function leadScore(lead: Lead) {
  if (typeof lead.score === 'number') return Math.round(lead.score)
  if (!lead.breakdown?.length) return 0
  return Math.round(lead.breakdown.reduce((sum, f) => sum + f.value * f.weight, 0))
}
const band = (score: number) => (score >= 80 ? 'Strong fit' : score >= 60 ? 'Good fit' : 'Weak fit')
const bandKey = (score: number) => (score >= 80 ? 'strong' : score >= 60 ? 'good' : 'weak')

function FarmMark({ lead }: { lead: Lead }) {
  const mark = lead.mark
  if (mark && typeof mark === 'object') return <>{mark}</>
  if (typeof mark === 'string' && mark in leadMarkSvg) return <span className={s.markArt} aria-hidden="true" dangerouslySetInnerHTML={{ __html: leadMarkSvg[mark as LeadCompanyMarkId] }} />
  return <span aria-hidden="true" className={s.monogram}>{lead.company.slice(0, 1)}</span>
}

function LedgerGlyph({ crm }: { crm: LeadCrmId }) {
  return <span className={s.glyph} aria-hidden="true" dangerouslySetInnerHTML={{ __html: leadLedgerSvg[crm] }} />
}

/** The number and the track under the row share one motion value, so they count up together. */
function ScoreTrack({ score, scoring, replay, reduced }: { score: number; scoring: boolean; replay: number; reduced: boolean }) {
  const value = useMotionValue(score)
  const fill = useTransform(value, (v) => v / 100)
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

  return (
    <>
      <span ref={label} className={s.scoreNum} aria-hidden="true" />
      <span className={s.track} data-band={bandKey(score)} data-busy={scoring} aria-hidden="true">
        {scoring ? <span className={s.trackBusy} /> : <motion.span className={s.trackFill} style={{ scaleX: fill }} />}
      </span>
    </>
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
  const options: { id: LeadSort; label: string }[] = [{ id: 'score', label: 'Highest score' }, { id: 'newest', label: 'Latest' }]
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
    <div className={s.sortGroup} role="radiogroup" aria-label="Order enquiries" onKeyDown={onKey}>
      <ElasticIndicator selector='[aria-checked="true"]' className={s.sortLine} />
      {options.map((o) => (
        <button key={o.id} type="button" role="radio" aria-checked={value === o.id} tabIndex={value === o.id ? 0 : -1} data-sort={o.id} className={s.sortOpt} onClick={() => onChange(o.id)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

function LedgerPicker({ crms, value, onChange, label }: { crms: LeadCrmId[]; value: LeadCrmId; onChange: (crm: LeadCrmId) => void; label: string }) {
  const onKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0
    if (!step) return
    event.preventDefault()
    const next = crms[(crms.indexOf(value) + step + crms.length) % crms.length]
    onChange(next)
    const host = event.currentTarget
    window.requestAnimationFrame(() => host.querySelector<HTMLElement>(`[data-crm="${next}"]`)?.focus())
  }
  return (
    <div className={s.ledgerGroup} role="radiogroup" aria-label={label} onKeyDown={onKey}>
      {crms.map((crm) => (
        <button key={crm} type="button" role="radio" aria-checked={value === crm} data-crm={crm} tabIndex={value === crm ? 0 : -1} className={s.ledgerOpt} onClick={() => onChange(crm)}>
          <LedgerGlyph crm={crm} />
          {crmNames[crm]}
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
  /** Ledgers a lead can be pushed to. The first is the default destination; one entry hides the picker. */
  crms?: LeadCrmId[]
  /** Creates the contact and quote. Resolve for done, reject for the error state with a retry. Without it pushes are simulated. */
  onPush?: (lead: Lead, crm: LeadCrmId, signal: AbortSignal) => Promise<void>
  /** Shows a rescore button. Mark leads scoring while you rescore them. The sample ledger rescores on its own. */
  onRescore?: () => void
  /** Plays the intro once when the ledger scrolls into view: scores land, the top lead opens and is pushed. */
  autoPlay?: boolean
  /** Lead open on first render. */
  defaultExpandedId?: string | null
  /** Class on the root. */
  className?: string
}

/** Grower enquiries ranked by fit score, with the reason, a weighted breakdown and a push to a sales ledger. Sample data, simulated pushes. */
export function LeadScoring({ leads: leadsProp, title = 'Grower enquiries', description, sort: sortProp, defaultSort = 'score', onSortChange, crms = ['sprigbook', 'rowledger'], onPush, onRescore, autoPlay, defaultExpandedId = null, className }: LeadScoringProps) {
  const sample = !leadsProp
  const leads = leadsProp ?? leadScoringSamples
  const play = autoPlay ?? sample
  const reduced = useReducedMotion()
  const baseId = useId()
  const later = useTimeout()
  const cardRef = useRef<HTMLElement>(null)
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

  // Intro: once the ledger is on screen, the top lead opens and is pushed to the first ledger, unless the user got there first.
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
  const detailId = `${baseId}-detail`
  const openLead = ordered.find((l) => l.id === openId) ?? null
  const swap = reduced ? { ...fade, transition: transitions.instant, exit: { opacity: 0, transition: transitions.instant } } : fade

  const renderDetail = (lead: Lead) => {
    const score = leadScore(lead)
    const crm = crmOf(lead)
    const status = statusOf(lead, crm)
    return (
      <motion.div key={lead.id} className={s.detailInner} {...swap}>
        <header className={s.detailHead}>
          <div className={s.detailWho}>
            <h4 className={s.detailName}>{lead.name}</h4>
            <p className={s.detailRole}>{lead.title}, {lead.company}</p>
          </div>
          <span className={s.badge} data-band={bandKey(score)}>{score} {band(score).toLowerCase()}</span>
        </header>
        <p className={s.why}>{lead.reason}</p>

        {lead.signals && lead.signals.length > 0 && (
          <section className={s.block}>
            <h5 className={s.blockTitle}>Evidence</h5>
            <ul className={s.signals} aria-label="Supporting facts">
              {lead.signals.map((signal, i) => {
                const Icon = signalIcons[signal.kind]
                return (
                  <motion.li key={signal.label} className={s.signal} initial={reduced ? false : { opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={reduced ? transitions.instant : { duration: duration.standard, ease: easing.enter, delay: i * stagger.item }}>
                    <Icon size={iconSize.sm} aria-hidden="true" />
                    {signal.label}
                  </motion.li>
                )
              })}
            </ul>
          </section>
        )}

        {lead.breakdown && (
          <section className={s.block}>
            <h5 className={s.blockTitle}>How the score adds up</h5>
            <ul className={s.bars} aria-label={`Score breakdown, ${score} of 100, ${band(score)}`}>
              {lead.breakdown.map((f, i) => (
                <li key={f.id} className={s.bar}>
                  <span>{f.label}</span>
                  <span className={s.barTrack} role="meter" aria-label={f.label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={f.value}>
                    <motion.span className={s.barFill} initial={reduced ? false : { scaleX: 0 }} animate={{ scaleX: f.value / 100 }} transition={reduced ? transitions.instant : { ...transitions.spring, delay: i * stagger.item }} />
                  </span>
                  <span className={s.barValue}>{f.value}</span>
                  <span className={s.barWeight}>{Math.round(f.weight * 100)}%</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <div className={s.foot}>
          <span className={s.status}>
            <AnimatePresence mode="wait" initial={false}>
              <motion.span key={status} className={s.statusInner} {...swap}>
                {status === 'done' && <Check size={iconSize.sm} className={s.ok} aria-hidden="true" />}
                {status === 'error' && <TriangleAlert size={iconSize.sm} className={s.bad} aria-hidden="true" />}
                <span>
                  {status === 'done' && `Contact and quote created in ${crmNames[crm]}`}
                  {status === 'pending' && `Creating contact and quote in ${crmNames[crm]}`}
                  {status === 'error' && `Push to ${crmNames[crm]} failed`}
                  {status === 'idle' && `Create a contact and quote in ${crmNames[crm]}`}
                </span>
              </motion.span>
            </AnimatePresence>
          </span>
          {crms.length > 1 && <LedgerPicker crms={crms} value={crm} label={`Ledger for ${lead.name}`} onChange={(c) => setPicked((p) => ({ ...p, [lead.id]: c }))} />}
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
                <Check size={iconSize.sm} aria-hidden="true" /> In {crmNames[crm]}
              </>
            ) : status === 'error' ? (
              'Retry'
            ) : (
              `Push to ${crmNames[crm]}`
            )}
          </Button>
        </div>
      </motion.div>
    )
  }

  return (
    <section ref={cardRef} data-house="" className={cx(s.card, className)} aria-label={title}>
      <header className={s.header}>
        <div className={s.headText}>
          <h3 className={s.title}>{title}</h3>
          <p className={s.description}>
            {description ?? (
              <>
                <Sprout size={iconSize.sm} className={s.descIcon} aria-hidden="true" />
                {leads.length} new since the morning watering
              </>
            )}
          </p>
        </div>
        <div className={s.tools}>
          <SortControl value={sort} onChange={changeSort} />
          {showRescore && (
            <Button type="button" variant="ghost" size="sm" className={s.textBtn} aria-label="Recalculate scores" onClick={rescore}>
              <RotateCw size={iconSize.sm} className={rescoring && !reduced ? s.spin : undefined} aria-hidden="true" />
              Recalculate
            </Button>
          )}
        </div>
      </header>

      <div className={s.body}>
        <ul className={s.list} onKeyDown={onListKey}>
          <GlideHighlight hover="[data-glide-row]" className={s.glide} />
          {ordered.map((lead) => {
            const score = leadScore(lead)
            const open = openId === lead.id
            const synced = crms.some((c) => statusOf(lead, c) === 'done') || Boolean(lead.pushedTo?.length)
            const scoring = Boolean(lead.scoring) || rescoring
            return (
              <motion.li key={lead.id} className={s.item} data-open={open} layout={reduced ? false : 'position'} transition={transitions.layout}>
                <button type="button" data-glide-row="" className={s.row} data-lead-trigger="" aria-expanded={open} aria-controls={detailId} onClick={() => toggle(lead.id)}>
                  <span className={s.mark}><FarmMark lead={lead} /></span>
                  <span className={s.head}>
                    <span className={s.name}>{lead.name}</span>{' '}
                    <span className={s.role}>{lead.title}, {lead.company}</span>
                  </span>{' '}
                  <span className={s.reason} data-scoring={scoring}>{lead.reason}</span>{' '}
                  <span className={s.when}>
                    <AnimatePresence mode="popLayout" initial={false}>
                      <motion.span key={synced ? 'synced' : 'time'} className={cx(s.whenSwap, synced && s.synced)} {...swap}>
                        {synced ? (
                          <>
                            <LedgerGlyph crm={crms.find((c) => statusOf(lead, c) === 'done') ?? lead.pushedTo?.[0] ?? crms[0]} />
                            In ledger
                          </>
                        ) : (
                          lead.received
                        )}
                      </motion.span>
                    </AnimatePresence>
                  </span>
                  <ScoreTrack score={score} scoring={scoring} replay={replay} reduced={reduced} />
                  <span className={s.srOnly}> {scoring ? 'Scoring' : `Score ${score}, ${band(score)}`}</span>
                  <ChevronRight className={s.chev} size={iconSize.sm} aria-hidden="true" />
                </button>
              </motion.li>
            )
          })}
        </ul>

        <div id={detailId} className={s.detail} role="region" aria-label={openLead ? `${openLead.name} score details` : 'Lead details'}>
          <AnimatePresence mode="wait" initial={false}>
            {openLead ? (
              renderDetail(openLead)
            ) : (
              <motion.div key="empty" className={s.empty} {...swap}>
                <span className={s.emptyArt} aria-hidden="true" dangerouslySetInnerHTML={{ __html: leadEmptyArtSvg }} />
                <p className={s.emptyText}>Pick an enquiry to see why it scored this way.</p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
      <span className={s.srOnly} role="status" aria-live="polite">{note}</span>
    </section>
  )
}
