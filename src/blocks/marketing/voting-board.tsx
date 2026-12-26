'use client'
import { AnimatePresence, motion, useInView } from 'motion/react'
import { CalendarDays, Check, ChevronUp, CircleDashed, Clock, MessageCircle, Plus, type LucideIcon } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react'
import { transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useInterval, useTimeout } from '../../hooks/use-timers'
import { cx } from '../../utilities/cx'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import { Button } from '../../components/actions/button/button'
import { InlineCounter } from '../../components/kit/kit'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import s from './voting-board.module.css'

export type FeatureStatus = 'review' | 'planned' | 'progress' | 'shipped'
export type FeatureSort = 'top' | 'new' | 'trending'

export interface FeatureRequest {
  /** Stable id. */
  id: string
  /** The request in a short sentence. */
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
  /** Area or integration, with an optional small mark. */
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
  review: { label: 'Under review', Icon: Clock },
  planned: { label: 'Planned', Icon: CalendarDays },
  progress: { label: 'In progress', Icon: CircleDashed },
  shipped: { label: 'Shipped', Icon: Check },
}

/** A small neutral mark: the first letter in a rounded square, tinted with a tone token. */
const letter = (char: string, tone: string) => (
  <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">
    <rect width="16" height="16" rx="4" fill={`color-mix(in oklab, var(--${tone}) 16%, var(--surface))`} />
    <text x="8" y="11.6" textAnchor="middle" fontSize="10" fontWeight="500" fill={`var(--${tone})`} fontFamily="var(--font-body)">{char}</text>
  </svg>
)

const sampleRequests: FeatureRequest[] = [
  { id: 'linear-sync', title: 'Two-way sync with Linear issues', status: 'planned', votes: 413, comments: 38, createdAt: '2026-09-02', trend: 31, tag: { label: 'Linear', mark: letter('L', 'tone-violet') }, voters: [{ name: 'Olivia Bennett' }, { name: 'Marcus Johnson' }, { name: 'Emma Collins' }] },
  { id: 'okta-saml', title: 'SAML single sign-on with Okta', status: 'progress', votes: 351, comments: 44, createdAt: '2026-08-11', trend: 58, tag: { label: 'Okta', mark: letter('O', 'tone-sky') }, voters: [{ name: 'Hannah Walsh' }, { name: 'Daniel Kim' }, { name: 'Sofia Ramirez' }] },
  { id: 'slack-ship', title: 'Post to Slack when a request ships', status: 'shipped', votes: 286, comments: 21, createdAt: '2026-10-05', trend: 12, tag: { label: 'Slack', mark: letter('S', 'tone-orchid') }, voters: [{ name: 'Ava Mitchell' }, { name: 'Ryan Sullivan' }, { name: 'Chloe Nguyen' }] },
  { id: 'notion-roadmap', title: 'Embed the public roadmap in Notion', status: 'planned', votes: 158, comments: 17, createdAt: '2026-10-14', trend: 26, tag: { label: 'Notion', mark: letter('N', 'foreground') }, voters: [{ name: 'Jordan Reyes' }, { name: 'Mateo Alvarez' }, { name: 'Tyler Hayes' }] },
  { id: 'github-discussions', title: 'Import ideas from GitHub Discussions', status: 'review', votes: 97, comments: 12, createdAt: '2026-10-21', trend: 40, tag: { label: 'GitHub', mark: letter('G', 'foreground') }, voters: [{ name: 'Andre Williams' }, { name: 'Jasmine Brooks' }, { name: 'Diane Foster' }] },
]

/** Request ids in Top, New or Trending order. */
export function sortRequests(requests: FeatureRequest[], sort: FeatureSort): string[] {
  const by: Record<FeatureSort, (a: FeatureRequest, b: FeatureRequest) => number> = {
    top: (a, b) => b.votes - a.votes,
    new: (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
    trending: (a, b) => (b.trend ?? 0) - (a.trend ?? 0) || b.votes - a.votes,
  }
  return [...requests].sort(by[sort]).map((r) => r.id)
}

const stop = new Set(['the', 'an', 'to', 'for', 'of', 'in', 'on', 'with', 'and', 'or', 'my', 'our', 'we', 'can', 'you', 'add', 'support', 'please', 'when', 'from', 'is', 'it'])
const synonyms: Record<string, string[]> = {
  sso: ['saml', 'okta', 'login', 'sign', 'single'], saml: ['sso', 'okta'], okta: ['sso', 'saml', 'login'], login: ['sso', 'saml', 'okta', 'sign'],
  slack: ['chat', 'notify', 'post'], notify: ['slack', 'post'], sync: ['import', 'linear'], import: ['sync'], roadmap: ['embed', 'public'],
}
const words = (text: string) => text.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 1 && !stop.has(w))

/** Ranks requests by shared words, prefixes and a few synonyms. */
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
        <motion.div id={id} className={s.fold} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={reduced ? { duration: 0 } : transitions.collapse}>
          {children}
        </motion.div>
      )}
    </AnimatePresence>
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

const IDLE_NOTE = 'Each request gets one vote per person.'

/** A public feature request board: votes roll, rows reorder with one move, and the composer suggests similar requests while you type. */
export function VotingBoard({
  requests,
  title = 'Feature requests',
  description = "Vote on what's next.",
  defaultSort = 'top',
  onSortChange,
  onVote,
  onSubmit,
  findSimilar = findSimilarRequests,
  onOpenRequest,
  currentUser = { name: 'Nathan Cole' },
  live,
  loading = false,
  disabled = false,
  className,
}: {
  /** Requests on the board. A new array replaces the board and re-applies the current sort. */
  requests?: FeatureRequest[]
  /** Heading of the card. */
  title?: string
  /** One muted line under the heading. */
  description?: string
  /** Sort applied on mount. */
  defaultSort?: FeatureSort
  /** Called when someone picks Top, New or Trending. */
  onSortChange?: (sort: FeatureSort) => void
  /** Called after the optimistic vote or unvote. Reject to roll it back. Simulated when omitted. */
  onVote?: (id: string, voted: boolean, signal: AbortSignal) => void | Promise<void>
  /** Posts a new request. Resolve with the saved request, or nothing to add the draft. Reject to keep the composer open. */
  onSubmit?: (draft: FeatureDraft, signal: AbortSignal) => Promise<FeatureRequest | void>
  /** Duplicate finder used while typing a title. */
  findSimilar?: (query: string, requests: FeatureRequest[]) => FeatureRequest[]
  /** Turns each title into a button, for opening a detail page. */
  onOpenRequest?: (id: string) => void
  /** The signed in person, shown first in the voters card after they vote. */
  currentUser?: { name: string; src?: string }
  /** Drops in a vote from another customer every few seconds while visible. On for the sample board. */
  live?: boolean
  /** Shows placeholder rows. */
  loading?: boolean
  /** Turns voting and suggesting off, for signed out visitors. */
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

  // A new requests array replaces the board and re-applies the current sort.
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
    setNote(simulated(next ? `You voted for ${request.title}.` : `You removed your vote from ${request.title}.`, !!onVote))
    controllers.current.get(id)?.abort()
    const controller = new AbortController()
    controllers.current.set(id, controller)
    try {
      await onVote?.(id, next, controller.signal)
    } catch {
      if (controller.signal.aborted) return
      apply(!next)
      setNote('Vote not saved. Try again.')
    }
  }

  // Live votes from other customers. Rows never reorder on their own.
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
      setPostError('That request is already on the board. Vote for it instead.')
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
      setNote(simulated(`Posted ${request.title}.`, !!onSubmit))
      setPosting(false)
      close()
    } catch {
      if (controller.signal.aborted) return
      setPosting(false)
      setPostError('Request not posted. Try again.')
    }
  }

  const onFieldKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.stopPropagation()
      close()
    }
  }

  return (
    <section ref={root} className={cx(s.card, className)} aria-label={title}>
      <header className={s.header}>
        <div className={s.grow}>
          <h3 className={s.title}>{title}</h3>
          <p className={s.sub}>{description}</p>
        </div>
        <Button ref={suggest} type="button" className={s.suggest} disabled={disabled} aria-expanded={open} aria-controls={composerId} onClick={toggle}>
          <Plus size={16} aria-hidden="true" />
          <span className={s.long}>Suggest a feature</span>
          <span className={s.short}>Suggest</span>
        </Button>
      </header>

      <Fold open={open} id={composerId}>
        <form className={s.composer} onSubmit={post} onKeyDown={onFieldKey} aria-label="Suggest a feature">
          <label className={s.srOnly} htmlFor={`${composerId}-title`}>Request title</label>
          <input ref={titleField} id={`${composerId}-title`} className={s.field} placeholder="What should we build?" value={draft} maxLength={120} aria-describedby={similar.length ? `${composerId}-similar` : undefined} onChange={(e) => { setDraft(e.target.value); setPostError('') }} />
          <Fold open={similar.length > 0}>
            <div className={s.similar} id={`${composerId}-similar`}>
              <p className={s.similarHead}>Similar requests. Vote instead of posting a duplicate.</p>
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
          <textarea id={`${composerId}-details`} className={cx(s.field, s.area)} placeholder="Add details (optional)" rows={2} value={details} onChange={(e) => setDetails(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) void post() }} />
          <div className={s.composerActions}>
            <span className={s.postError} role="alert">{postError}</span>
            <Button type="button" variant="ghost" size="sm" onClick={() => close()}>Cancel</Button>
            <Button type="submit" size="sm" loading={posting} disabled={!draft.trim()}>Post request</Button>
          </div>
        </form>
      </Fold>

      <div className={s.toolbar}>
        <SegmentedControl label="Order" value={sort} onValueChange={pickSort} options={[{ value: 'top', label: 'Top' }, { value: 'new', label: 'New' }, { value: 'trending', label: 'Trending' }]} />
        <span className={s.total}><InlineCounter value={total} />{' votes'}</span>
      </div>

      <ul className={s.list} aria-label="Requests" aria-busy={loading || undefined}>
        {loading
          ? [0, 1, 2, 3].map((i) => (
              <li key={i} className={cx(s.row, s.skeleton)} aria-hidden="true">
                <span className={s.ghostVote} />
                <span className={s.ghostLines}><span /><span /></span>
              </li>
            ))
          : rows.map((r) => {
              const status = r.status ? statusMeta[r.status] : null
              const voters = [...(r.voted ? [currentUser] : []), ...(r.voters ?? [])].slice(0, 3)
              return (
                <motion.li key={r.id} layout={reduced ? false : 'position'} transition={transitions.layout} className={s.row} data-fresh={fresh === r.id || undefined}>
                  <span className={s.voteWrap}>
                    <button type="button" className={s.vote} aria-pressed={!!r.voted} aria-disabled={disabled || undefined} aria-label={`Vote for ${r.title}, ${r.votes} votes`} onClick={() => void vote(r.id)}>
                      <ChevronUp className={s.chevron} size={16} aria-hidden="true" />
                      <span aria-hidden="true" className={s.count}><InlineCounter value={r.votes} /></span>
                    </button>
                    {voters.length > 0 && (
                      <span className={s.voters} aria-hidden="true">
                        {voters.map((v, i) => (
                          <span key={v.name} className={s.voter}>
                            <img src={v.src ?? v2Avatar(v.name)} alt="" width="20" height="20" />
                            {i === 0 && r.voted ? 'You' : v.name}
                          </span>
                        ))}
                      </span>
                    )}
                  </span>
                  <div className={s.body}>
                    {onOpenRequest ? <button type="button" className={cx(s.name, s.link)} onClick={() => onOpenRequest(r.id)}>{r.title}</button> : <p className={s.name}>{r.title}</p>}
                    <div className={s.meta}>
                      {status && r.status && (
                        <span className={s.status} data-status={r.status}>
                          <status.Icon size={12} aria-hidden="true" />
                          {status.label}
                        </span>
                      )}
                      {r.tag && <span className={s.tag}>{r.tag.mark}<span className={s.truncate}>{r.tag.label}</span></span>}
                      <span className={s.comments}><MessageCircle size={14} aria-hidden="true" /><span className={s.srOnly}>Comments: </span>{r.comments}</span>
                    </div>
                  </div>
                </motion.li>
              )
            })}
      </ul>

      <footer className={s.footer}>
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.p key={note} className={s.note} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={reduced ? { duration: 0 } : transitions.enter}>{note}</motion.p>
        </AnimatePresence>
        <span className={s.srOnly} role="status" aria-live="polite">{note === IDLE_NOTE ? '' : note}</span>
      </footer>
    </section>
  )
}

export { VotingBoard as FeatureVoting }
