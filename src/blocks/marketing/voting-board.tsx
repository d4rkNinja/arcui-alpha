'use client'
import { iconSize } from '../../design-system/tokens/tokens'
import { AnimatePresence, LayoutGroup, motion, useInView } from 'motion/react'
import { CalendarDays, Check, ChevronUp, CircleDashed, Clock, MessageCircle, Plus, type LucideIcon } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react'
import { transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useInterval, useTimeout } from '../../hooks/use-timers'
import { cx } from '../../utilities/cx'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import { Button } from '../../components/actions/button/button'
import { InlineCounter } from '../../components/kit/kit'
import { ballotBox, tramMarks, type TramMarkKind } from './voting-board-art'
import s from './voting-board.module.css'

export type FeatureStatus = 'review' | 'planned' | 'progress' | 'shipped'
export type FeatureSort = 'top' | 'new' | 'trending'

export interface FeatureRequest {
  /** Stable id. */
  id: string
  /** The proposal in a short sentence. */
  title: string
  /** Where it stands. Shown as an icon and a word. */
  status?: FeatureStatus
  /** Vote count. */
  votes: number
  /** Comment count. */
  comments: number
  /** ISO date, used by New. */
  createdAt: string
  /** Votes in the last 7 days, used by Trending. */
  trend?: number
  /** Area of the line, with an optional small mark. */
  tag?: { label: string; mark?: ReactNode }
  /** Latest voters, newest first. */
  voters?: { name: string; src?: string }[]
  /** Whether the current person voted. */
  voted?: boolean
}

export interface FeatureDraft {
  title: string
  details: string
}

const statusMeta: Record<FeatureStatus, { label: string; Icon: LucideIcon }> = {
  review: { label: 'With the committee', Icon: Clock },
  planned: { label: 'Booked for winter', Icon: CalendarDays },
  progress: { label: 'In the workshop', Icon: CircleDashed },
  shipped: { label: 'Back in service', Icon: Check },
}

const groupOrder: FeatureStatus[] = ['progress', 'planned', 'review', 'shipped']

const sortLabels: { value: FeatureSort; label: string }[] = [
  { value: 'top', label: 'Most votes' },
  { value: 'new', label: 'Newest' },
  { value: 'trending', label: 'This week' },
]

/** A small drawn mark for an area of the line. */
const mark = (kind: TramMarkKind) => <img src={tramMarks[kind]} alt="" width="16" height="16" />

const sampleRequests: FeatureRequest[] = [
  { id: 'car14-seats', title: 'Re-cover the bench seats in Car 14', status: 'progress', votes: 207, comments: 14, createdAt: '2026-09-02', trend: 31, tag: { label: 'Car 14', mark: mark('seat') }, voters: [{ name: 'Ines Okafor' }, { name: 'Bram Haldane' }, { name: 'Tove Lindqvist' }] },
  { id: 'lantern-nights', title: 'Run lantern evenings on the December weekends', status: 'planned', votes: 451, comments: 38, createdAt: '2026-08-11', trend: 52, tag: { label: 'Timetable', mark: mark('lantern') }, voters: [{ name: 'Yusuf Marek' }, { name: 'Wren Castellan' }, { name: 'Odile Prakash' }] },
  { id: 'marlow-loop', title: 'Relay the Marlow Street passing loop', status: 'shipped', votes: 118, comments: 7, createdAt: '2026-10-05', trend: 4, tag: { label: 'Track', mark: mark('loop') }, voters: [{ name: 'Hugo Abara' }, { name: 'Mirela Dvorak' }, { name: 'Kestrel Voss' }] },
  { id: 'depot-clock', title: 'Repaint and rewind the depot clock', status: 'review', votes: 59, comments: 3, createdAt: '2026-10-14', trend: 9, tag: { label: 'Depot', mark: mark('clock') }, voters: [{ name: 'Anselm Pike' }, { name: 'Lucan Eze' }, { name: 'Petra Skye' }] },
  { id: 'pit-tours', title: 'Open the inspection pit for guided underfloor tours', status: 'review', votes: 176, comments: 21, createdAt: '2026-10-21', trend: 28, tag: { label: 'Workshop', mark: mark('pit') }, voters: [{ name: 'Selma Voigt' }, { name: 'Corin Adeyemi' }, { name: 'Dagny Rowe' }] },
  { id: 'car9-bell', title: 'Replace the brass bell on Car 9', status: 'planned', votes: 94, comments: 6, createdAt: '2026-10-24', trend: 11, tag: { label: 'Car 9', mark: mark('bell') }, voters: [{ name: 'Linnea Brandt' }, { name: 'Osric Vane' }, { name: 'Maeve Idowu' }] },
]

/** Proposal ids in most voted, newest or this week order. */
export function sortRequests(requests: FeatureRequest[], sort: FeatureSort): string[] {
  const by: Record<FeatureSort, (a: FeatureRequest, b: FeatureRequest) => number> = {
    top: (a, b) => b.votes - a.votes,
    new: (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
    trending: (a, b) => (b.trend ?? 0) - (a.trend ?? 0) || b.votes - a.votes,
  }
  return [...requests].sort(by[sort]).map((r) => r.id)
}

const stop = new Set(['the', 'an', 'to', 'for', 'of', 'in', 'on', 'with', 'and', 'or', 'my', 'our', 'we', 'can', 'you', 'add', 'please', 'when', 'from', 'is', 'it', 'run'])
const synonyms: Record<string, string[]> = {
  seat: ['bench', 'cover', 'upholstery'], bench: ['seat', 'seats'], lamp: ['lantern', 'evening'], lantern: ['lamp', 'evening', 'night'], night: ['lantern', 'evening'],
  track: ['loop', 'rail', 'relay'], rail: ['track', 'loop'], loop: ['track', 'rail'], clock: ['depot', 'repaint'], tour: ['pit', 'guided'], pit: ['tour', 'underfloor'],
}
const words = (text: string) => text.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 1 && !stop.has(w))

/** Ranks proposals by shared words, prefixes and a few synonyms. */
export function findSimilarRequests(query: string, requests: FeatureRequest[], limit = 3): FeatureRequest[] {
  const q = words(query)
  if (!q.length) return []
  return requests
    .map((r) => {
      const t = words(r.title)
      let n = 0
      for (const w of q) {
        if (t.includes(w)) n += 2
        else if (w.length >= 3 && t.some((x) => (x.length >= 3 && (x.startsWith(w) || w.startsWith(x))))) n += 1
        else if (synonyms[w]?.some((x) => t.includes(x))) n += 1
      }
      return { r, n }
    })
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n || b.r.votes - a.r.votes)
    .slice(0, limit)
    .map((x) => x.r)
}

function Fold({ open, id, children }: { open: boolean; id?: string; children: ReactNode }) {
  const reduced = useReducedMotion()
  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div id={id} className={s.fold} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={reduced ? transitions.instant : transitions.collapse}>
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  )
}

/** The order switch: a row of text options with a sliding underline. Arrow keys move and select. */
function OrderIndex({ value, onValueChange }: { value: FeatureSort; onValueChange: (next: string) => void }) {
  const reduced = useReducedMotion()
  const uid = useId()
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const key = (e: KeyboardEvent, i: number) => {
    const to = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? (i + 1) % sortLabels.length : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? (i - 1 + sortLabels.length) % sortLabels.length : e.key === 'Home' ? 0 : e.key === 'End' ? sortLabels.length - 1 : -1
    if (to < 0) return
    e.preventDefault()
    onValueChange(sortLabels[to].value)
    refs.current[to]?.focus()
  }
  return (
    <div className={s.order} role="radiogroup" aria-label="Order">
      <LayoutGroup id={`${uid}-order`}>
        {sortLabels.map((o, i) => (
          <button key={o.value} ref={(n) => { refs.current[i] = n }} type="button" role="radio" aria-checked={value === o.value} tabIndex={value === o.value ? 0 : -1} className={s.orderItem} onClick={() => onValueChange(o.value)} onKeyDown={(e) => key(e, i)}>
            <span>{o.label}</span>
            {value === o.value && <motion.span layoutId="order-line" className={s.orderLine} transition={reduced ? transitions.instant : transitions.layout} />}
          </button>
        ))}
      </LayoutGroup>
    </div>
  )
}

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const id = window.setTimeout(resolve, ms)
    signal.addEventListener('abort', () => {
      window.clearTimeout(id)
      reject(new DOMException('Aborted', 'AbortError'))
    })
  })

const IDLE_NOTE = 'Each proposal takes one vote from you. Tap again to withdraw it.'

/** A museum proposal board: proposals sit in side by side columns by stage, votes roll, cards reorder inside their column, and the form under the board suggests similar proposals while you type. */
export function VotingBoard({
  requests,
  title = 'Restoration votes',
  description = 'Choose what the Hollowbrook workshop restores next.',
  defaultSort = 'top',
  onSortChange,
  onVote,
  onSubmit,
  findSimilar = findSimilarRequests,
  onOpenRequest,
  currentUser = { name: 'Rafferty Quill' },
  live,
  loading = false,
  disabled = false,
  className,
}: {
  /** Proposals on the board. A new array replaces the board and re-applies the current order. */
  requests?: FeatureRequest[]
  /** Heading of the panel. */
  title?: string
  /** One muted line under the heading. */
  description?: string
  /** Order applied on mount. */
  defaultSort?: FeatureSort
  /** Called when someone picks most votes, newest or this week. */
  onSortChange?: (sort: FeatureSort) => void
  /** Called after the optimistic vote or unvote. Reject to roll it back. Simulated when omitted. */
  onVote?: (id: string, voted: boolean, signal: AbortSignal) => void | Promise<void>
  /** Posts a new proposal. Resolve with the saved proposal, or nothing to add the draft. Reject to keep the form open. */
  onSubmit?: (draft: FeatureDraft, signal: AbortSignal) => Promise<FeatureRequest | void>
  /** Duplicate finder used while typing a title. */
  findSimilar?: (query: string, requests: FeatureRequest[]) => FeatureRequest[]
  /** Turns each title into a button, for opening a detail page. */
  onOpenRequest?: (id: string) => void
  /** The signed in visitor, shown first in the voter line after they vote. */
  currentUser?: { name: string; src?: string }
  /** Drops in a vote from another visitor every few seconds while visible. On for the sample board. */
  live?: boolean
  /** Shows placeholder rows. */
  loading?: boolean
  /** Turns voting and proposing off, for signed out visitors. */
  disabled?: boolean
  /** Class on the root element. */
  className?: string
}) {
  const reduced = useReducedMotion()
  const later = useTimeout()
  const laterFresh = useTimeout()
  const composerId = useId()
  const root = useRef<HTMLElement>(null)
  const suggest = useRef<HTMLButtonElement>(null)
  const titleField = useRef<HTMLInputElement>(null)
  const inView = useInView(root, { amount: 0.3 })
  const source = requests ?? sampleRequests
  const signature = source.map((r) => `${r.id}:${r.title}:${r.votes}:${r.status ?? ''}:${r.voted ? 1 : 0}`).join('|')
  const [seen, setSeen] = useState(signature)
  const [items, setItems] = useState(source)
  const [sort, setSort] = useState<FeatureSort>(defaultSort)
  const [order, setOrder] = useState(() => sortRequests(source, defaultSort))
  const [note, setNote] = useState(IDLE_NOTE)
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState('')
  const [details, setDetails] = useState('')
  const [posting, setPosting] = useState(false)
  const [postError, setPostError] = useState('')
  const [fresh, setFresh] = useState('')
  const [made, setMade] = useState(0)
  const [tick, setTick] = useState(0)
  const controllers = useRef(new Map<string, AbortController>())

  // A new requests array replaces the board and re-applies the current order.
  if (seen !== signature) {
    setSeen(signature)
    setItems(source)
    setOrder(sortRequests(source, sort))
  }
  useEffect(() => {
    const map = controllers.current
    return () => map.forEach((c) => c.abort())
  }, [])

  const byId = useMemo(() => new Map(items.map((r) => [r.id, r])), [items])
  const rows = order.map((id) => byId.get(id)).filter((r): r is FeatureRequest => !!r)
  const groups = groupOrder.map((status) => ({ status, rows: rows.filter((r) => (r.status ?? 'review') === status) }))
  const total = items.reduce((sum, r) => sum + r.votes, 0)
  const similar = open && draft.trim().length > 2 ? findSimilar(draft, items).slice(0, 3) : []
  const simulated = (text: string, handled: boolean) => (handled ? text : `${text} Simulated, nothing was sent.`)

  const pickSort = (next: string) => {
    const value = next as FeatureSort
    setSort(value)
    setOrder(sortRequests(items, value))
    onSortChange?.(value)
  }

  const vote = async (id: string) => {
    const request = byId.get(id)
    if (!request || disabled) return
    const next = !request.voted
    const apply = (voted: boolean) => setItems((list) => list.map((r) => (r.id === id ? { ...r, voted, votes: r.votes + (voted === !!r.voted ? 0 : voted ? 1 : -1) } : r)))
    apply(next)
    setNote(simulated(next ? `You voted for ${request.title}.` : `You took back your vote for ${request.title}.`, !!onVote))
    controllers.current.get(id)?.abort()
    const controller = new AbortController()
    controllers.current.set(id, controller)
    try {
      await onVote?.(id, next, controller.signal)
    } catch {
      if (controller.signal.aborted) return
      apply(!next)
      setNote('Your vote did not reach the ledger. Try again.')
    }
  }

  // Live votes from other visitors. Rows never reorder on their own.
  const liveOn = (live ?? requests === undefined) && inView && !reduced && !loading && !open
  useInterval(() => {
    setTick((n) => n + 1)
    setItems((list) => list.map((r, i) => (i === (tick * 2 + 1) % list.length ? { ...r, votes: r.votes + 1, trend: (r.trend ?? 0) + 1 } : r)))
  }, liveOn ? 5000 : null)

  const close = (focus = true) => {
    setOpen(false)
    setDraft('')
    setDetails('')
    setPostError('')
    if (focus) later(() => suggest.current?.focus(), 0)
  }

  const toggle = () => {
    if (open) close()
    else {
      setOpen(true)
      later(() => titleField.current?.focus(), 60)
    }
  }

  const post = async (e?: FormEvent) => {
    e?.preventDefault()
    const text = draft.trim()
    if (!text || posting || disabled) return
    if (items.some((r) => r.title.toLowerCase() === text.toLowerCase())) {
      setPostError('The ledger already has this proposal. Vote for it instead.')
      return
    }
    const controller = new AbortController()
    controllers.current.get('post')?.abort()
    controllers.current.set('post', controller)
    setPosting(true)
    setPostError('')
    try {
      let saved: FeatureRequest | void = undefined
      if (onSubmit) saved = await onSubmit({ title: text, details: details.trim() }, controller.signal)
      else await sleep(reduced ? 0 : 700, controller.signal)
      if (controller.signal.aborted) return
      const request: FeatureRequest = saved ?? { id: `new-${made}`, title: text, status: 'review', votes: 1, comments: 0, createdAt: '2026-10-27', trend: 1, voted: true, voters: [currentUser] }
      setMade((n) => n + 1)
      const nextItems = [...items, request]
      setItems(nextItems)
      setOrder(sortRequests(nextItems, sort))
      setFresh(request.id)
      laterFresh(() => setFresh(''), 1600)
      setNote(simulated(`Entered ${request.title} in the ledger.`, !!onSubmit))
      setPosting(false)
      close()
    } catch {
      if (controller.signal.aborted) return
      setPosting(false)
      setPostError('The proposal was not entered. Try again.')
    }
  }

  const onFieldKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.stopPropagation()
      close()
    }
  }

  return (
    <section ref={root} data-house="" className={cx(s.root, className)} aria-label={title}>
      <header className={s.band}>
        <img className={s.badge} src={ballotBox} alt="" width="28" height="28" />
        <h3 className={s.title}>{title}</h3>
        <Button ref={suggest} type="button" size="sm" className={s.suggest} disabled={disabled} aria-expanded={open} aria-controls={composerId} onClick={toggle}>
          <Plus size={iconSize.md} aria-hidden="true" />
          <span className={s.long}>Propose a project</span>
          <span className={s.short}>Propose</span>
        </Button>
      </header>
      <p className={s.intro}>{description}</p>
      <div className={s.noteWrap}>
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.p key={note} className={s.note} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={reduced ? transitions.instant : transitions.enter}>{note}</motion.p>
        </AnimatePresence>
        <span className={s.srOnly} role="status" aria-live="polite">{note === IDLE_NOTE ? '' : note}</span>
      </div>

      <div className={s.sortbar}>
        <span className={s.sortLabel}>Order inside each column</span>
        <OrderIndex value={sort} onValueChange={pickSort} />
        <span className={s.total}><InlineCounter value={total} />{' votes in total'}</span>
      </div>

      <Fold open={open} id={composerId}>
        <form className={s.composer} onSubmit={post} onKeyDown={onFieldKey} aria-label="Propose a project">
          <label className={s.srOnly} htmlFor={`${composerId}-title`}>Proposal title</label>
          <input ref={titleField} id={`${composerId}-title`} className={s.field} placeholder="What should the workshop restore?" value={draft} maxLength={120} aria-describedby={similar.length ? `${composerId}-similar` : undefined} onChange={(e) => { setDraft(e.target.value); setPostError('') }} />
          <Fold open={similar.length > 0}>
            <div className={s.similar} id={`${composerId}-similar`}>
              <p className={s.similarHead}>Close matches already in the ledger. Vote for one instead of repeating it.</p>
              <ul className={s.similarList}>
                {similar.map((r) => (
                  <li key={r.id} className={s.similarRow}>
                    <span className={cx(s.grow, s.truncate)}>{r.title}</span>
                    <Button type="button" size="sm" variant={r.voted ? 'primary' : 'secondary'} aria-label={`${r.voted ? 'Remove vote for' : 'Vote for'} ${r.title}`} onClick={() => { void vote(r.id); if (!r.voted) close() }}>{r.voted ? 'Voted' : 'Vote'}</Button>
                  </li>
                ))}
              </ul>
            </div>
          </Fold>
          <label className={s.srOnly} htmlFor={`${composerId}-details`}>Details</label>
          <textarea id={`${composerId}-details`} className={cx(s.field, s.area)} placeholder="Why it matters (optional)" rows={2} value={details} onChange={(e) => setDetails(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) void post() }} />
          <div className={s.composerActions}>
            <span className={s.postError} role="alert">{postError}</span>
            <Button type="button" variant="ghost" size="sm" onClick={() => close()}>Cancel</Button>
            <Button type="submit" size="sm" loading={posting} disabled={!draft.trim()}>Enter proposal</Button>
          </div>
        </form>
      </Fold>

      <div className={s.board} aria-busy={loading || undefined}>
        {loading
          ? [0, 1].map((g) => (
              <section key={g} className={s.group} aria-hidden="true">
                <div className={s.groupHead}><span className={s.ghostLines}><span /></span></div>
                {[0, 1].map((i) => (
                  <div key={i} className={cx(s.row, s.skeleton)}>
                    <span className={s.ghostLines}><span /><span /></span>
                    <span className={s.ghostVote} />
                  </div>
                ))}
              </section>
            ))
          : groups.map((g) => {
              const meta = statusMeta[g.status]
              return (
                <section key={g.status} className={s.group} data-status={g.status} aria-labelledby={`${composerId}-g-${g.status}`}>
                  <div className={s.groupHead}>
                    <h4 id={`${composerId}-g-${g.status}`} className={s.groupTitle}>
                      <span className={s.groupIcon} data-status={g.status}><meta.Icon size={iconSize.sm} aria-hidden="true" /></span>
                      {meta.label}
                    </h4>
                    <span className={s.groupCount}>{g.rows.length}<span className={s.srOnly}> proposals</span></span>
                  </div>
                  {g.rows.length === 0 ? (
                    <p className={s.empty}>Nothing in this group yet.</p>
                  ) : (
                    <ul className={s.list} aria-label={`${meta.label} proposals`}>
                      {g.rows.map((r) => {
                        const voters = [...(r.voted ? [currentUser] : []), ...(r.voters ?? [])].slice(0, 3)
                        return (
                          <motion.li key={r.id} layout={reduced ? false : 'position'} transition={transitions.layout} className={s.row} data-fresh={fresh === r.id || undefined}>
                            <div className={s.body}>
                              {onOpenRequest ? <button type="button" className={cx(s.name, s.link)} onClick={() => onOpenRequest(r.id)}>{r.title}</button> : <p className={s.name}>{r.title}</p>}
                              <div className={s.meta}>
                                {r.tag && <span className={s.tag}>{r.tag.mark}<span className={s.truncate}>{r.tag.label}</span></span>}
                                <span className={s.comments}><MessageCircle size={iconSize.sm} aria-hidden="true" /><span className={s.srOnly}>Comments: </span>{r.comments}</span>
                              </div>
                              {voters.length > 0 && (
                                <p className={s.voters}>
                                  <span className={s.faces} aria-hidden="true">
                                    {voters.map((v) => <img key={v.name} src={v.src ?? v2Avatar(v.name)} alt="" width="20" height="20" />)}
                                  </span>
                                  <span className={s.truncate}>Latest: {voters.map((v, i) => (i === 0 && r.voted ? 'You' : v.name)).join(', ')}</span>
                                </p>
                              )}
                            </div>
                            <button type="button" className={s.vote} aria-pressed={!!r.voted} aria-disabled={disabled || undefined} aria-label={`Vote for ${r.title}, ${r.votes} votes`} onClick={() => void vote(r.id)}>
                              <ChevronUp className={s.chevron} size={iconSize.md} aria-hidden="true" />
                              <span aria-hidden="true" className={s.count}><InlineCounter value={r.votes} /></span>
                            </button>
                          </motion.li>
                        )
                      })}
                    </ul>
                  )}
                </section>
              )
            })}
      </div>
    </section>
  )
}

export { VotingBoard as FeatureVoting }
