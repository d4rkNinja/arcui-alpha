'use client'
import { iconSize } from '../../design-system/tokens/tokens'
import { AnimatePresence, motion, useInView } from 'motion/react'
import { CalendarDays, Check, Clock, LoaderCircle, MessageCircle, Plus, type LucideIcon } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react'
import { Badge, type BadgeTone } from '../../components/data-display/badge/badge'
import { transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useInterval, useTimeout } from '../../hooks/use-timers'
import { cx } from '../../utilities/cx'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import { Button } from '../../components/actions/button/button'
import { Input } from '../../components/inputs/input/input'
import { Textarea } from '../../components/inputs/textarea/textarea'
import { ToggleGroup } from '../../components/inputs/toggle-group/toggle-group'
import { InlineCounter } from '../../components/kit/kit'
import { areaMarks, type AreaMarkKind } from './voting-board-art'
import { VoteBox } from './voting-board-vote'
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

const statusMeta: Record<FeatureStatus, { label: string; Icon: LucideIcon; tone: BadgeTone }> = {
  review: { label: 'Under review', Icon: Clock, tone: 'neutral' },
  planned: { label: 'Planned', Icon: CalendarDays, tone: 'warning' },
  progress: { label: 'In progress', Icon: LoaderCircle, tone: 'info' },
  shipped: { label: 'Shipped', Icon: Check, tone: 'success' },
}

const sortLabels: { value: FeatureSort; label: string }[] = [
  { value: 'top', label: 'Top' },
  { value: 'new', label: 'New' },
  { value: 'trending', label: 'Trending' },
]

/** A small drawn mark for a product area. */
const mark = (kind: AreaMarkKind) => <img src={areaMarks[kind]} alt="" width="16" height="16" />

const sampleRequests: FeatureRequest[] = [
  { id: 'two-way-sync', title: 'Two way sync with our issue tracker', status: 'planned', votes: 412, comments: 38, createdAt: '2026-08-11', trend: 31, tag: { label: 'Integrations', mark: mark('sync') }, voters: [{ name: 'Priya Raman' }, { name: 'Mateo Alvarez' }, { name: 'Hana Kobayashi' }] },
  { id: 'saml', title: 'SAML single sign on for every workspace', status: 'progress', votes: 351, comments: 44, createdAt: '2026-09-02', trend: 52, tag: { label: 'Security', mark: mark('security') }, voters: [{ name: 'Daniel Okafor' }, { name: 'Sofia Lindqvist' }, { name: 'Owen Marsh' }] },
  { id: 'chat-post', title: 'Post to team chat when a request ships', status: 'shipped', votes: 286, comments: 21, createdAt: '2026-07-19', trend: 9, tag: { label: 'Notifications', mark: mark('chat') }, voters: [{ name: 'Amara Diallo' }, { name: 'Jonas Weber' }] },
  { id: 'embed-roadmap', title: 'Embed the public roadmap in our help centre', status: 'planned', votes: 160, comments: 17, createdAt: '2026-10-14', trend: 24, tag: { label: 'Roadmap', mark: mark('docs') }, voters: [{ name: 'Beatriz Costa' }, { name: 'Arjun Mehta' }] },
  { id: 'import-discussions', title: 'Import ideas from repository discussions', status: 'review', votes: 97, comments: 12, createdAt: '2026-10-24', trend: 41, tag: { label: 'Developers', mark: mark('code') }, voters: [{ name: 'Kavya Rao' }] },
  { id: 'mobile-vote', title: 'Vote from the mobile app without signing in again', status: 'review', votes: 64, comments: 8, createdAt: '2026-10-21', trend: 14, tag: { label: 'Mobile', mark: mark('mobile') }, voters: [{ name: 'Linnea Berg' }] },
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
  sso: ['saml', 'sign'], login: ['saml', 'sign'], okta: ['saml'], slack: ['chat'], teams: ['chat'], notify: ['post', 'chat'],
  jira: ['tracker', 'sync'], linear: ['tracker', 'sync'], github: ['repository', 'discussions'], notion: ['embed', 'roadmap'], phone: ['mobile'], ios: ['mobile'], android: ['mobile'],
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

/** The order switch. Focusing an option also chooses it, so arrow keys move and select. */
function OrderSwitch({ value, onValueChange }: { value: FeatureSort; onValueChange: (next: string) => void }) {
  return (
    <ToggleGroup label="Order" size="sm" value={value}>
      {sortLabels.map((o) => (
        <ToggleGroup.Item key={o.value} value={o.value} onClick={() => onValueChange(o.value)} onFocus={() => { if (value !== o.value) onValueChange(o.value) }}>
          {o.label}
        </ToggleGroup.Item>
      ))}
    </ToggleGroup>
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

/** A public feature request board: votes roll and fill the button, three orders move the rows in one glide, and the composer suggests similar requests while you type. */
export function VotingBoard({
  requests,
  title = 'Feature requests',
  description = 'Vote on what we build next.',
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
  /** Requests on the board. A new array replaces the board and re-applies the current order. */
  requests?: FeatureRequest[]
  /** Heading of the board. */
  title?: string
  /** One muted line under the heading. */
  description?: string
  /** Order applied on mount. */
  defaultSort?: FeatureSort
  /** Called when someone picks top, new or trending. */
  onSortChange?: (sort: FeatureSort) => void
  /** Called after the optimistic vote or unvote. Reject to roll it back. Simulated when omitted. */
  onVote?: (id: string, voted: boolean, signal: AbortSignal) => void | Promise<void>
  /** Posts a new request. Resolve with the saved request, or nothing to add the draft. Reject to keep the form open. */
  onSubmit?: (draft: FeatureDraft, signal: AbortSignal) => Promise<FeatureRequest | void>
  /** Duplicate finder used while typing a title. */
  findSimilar?: (query: string, requests: FeatureRequest[]) => FeatureRequest[]
  /** Turns each title into a button, for opening a detail page. */
  onOpenRequest?: (id: string) => void
  /** The signed in visitor, shown first in the voter faces after they vote. */
  currentUser?: { name: string; src?: string }
  /** Drops in a vote from another visitor every few seconds while visible. On for the sample board. */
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
      setNote('Your vote was not saved. Try again.')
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
      setPostError('This request is already on the board. Vote for it instead.')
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
      const request: FeatureRequest = saved ?? { id: `new-${made}`, title: text, status: 'review', votes: 1, comments: 0, createdAt: '2026-10-27', trend: 1, voted: true, voters: [] }
      setMade((n) => n + 1)
      const nextItems = [...items, request]
      setItems(nextItems)
      // A new request lands on top so its author sees it arrive.
      setOrder([request.id, ...sortRequests(items, sort)])
      setFresh(request.id)
      laterFresh(() => setFresh(''), 2400)
      setNote(simulated(`Added ${request.title}.`, !!onSubmit))
      setPosting(false)
      close()
    } catch {
      if (controller.signal.aborted) return
      setPosting(false)
      setPostError('The request was not added. Try again.')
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
      <header className={s.head}>
        <div className={s.heading}>
          <h3 className={s.title}>{title}</h3>
          <p className={s.intro}>{description}</p>
        </div>
        <Button ref={suggest} type="button" variant={open ? 'secondary' : 'primary'} disabled={disabled} aria-expanded={open} aria-controls={composerId} onClick={toggle}>
          <Plus size={iconSize.md} aria-hidden="true" /> Suggest a feature
        </Button>
      </header>

      <Fold open={open} id={composerId}>
        <form className={s.composer} onSubmit={post} onKeyDown={onFieldKey} aria-label="Suggest a feature">
          <Input ref={titleField} label="Title" placeholder="What would help you most?" value={draft} maxLength={120} aria-describedby={similar.length ? `${composerId}-similar` : undefined} onChange={(e) => { setDraft(e.target.value); setPostError('') }} />
          <Fold open={similar.length > 0}>
            <div className={s.similar} id={`${composerId}-similar`}>
              <p className={s.similarHead}>Already on the board. Add your vote instead of posting again.</p>
              <ul className={s.similarList}>
                {similar.map((r) => (
                  <li key={r.id} className={s.similarRow}>
                    <span className={s.similarTitle}>{r.title}</span>
                    <Button type="button" size="sm" variant={r.voted ? 'soft' : 'secondary'} aria-label={`${r.voted ? 'Remove vote for' : 'Vote for'} ${r.title}`} onClick={() => { void vote(r.id); if (!r.voted) close() }}>{r.voted ? 'Voted' : `Vote, ${r.votes}`}</Button>
                  </li>
                ))}
              </ul>
            </div>
          </Fold>
          <Textarea label="Details" placeholder="Why it matters (optional)" rows={3} value={details} onChange={(e) => setDetails(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) void post() }} />
          <div className={s.composerActions}>
            <span className={s.postError} role="alert">{postError}</span>
            <Button type="button" variant="ghost" onClick={() => close()}>Cancel</Button>
            <Button type="submit" loading={posting} disabled={!draft.trim()}>Submit request</Button>
          </div>
        </form>
      </Fold>

      <div className={s.sortbar}>
        <OrderSwitch value={sort} onValueChange={pickSort} />
        <span className={s.total}><InlineCounter value={total} />{' votes'}</span>
      </div>

      <div aria-busy={loading || undefined}>
        {loading ? (
          <div className={s.list} aria-hidden="true">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className={cx(s.row, s.skeleton)}>
                <span className={s.ghostVote} />
                <span className={s.ghostLines}><span /><span /></span>
              </div>
            ))}
          </div>
        ) : rows.length === 0 ? (
          <p className={s.empty}>No requests yet. Suggest the first one.</p>
        ) : (
          <ul className={s.list} aria-label={title}>
            {rows.map((r) => {
              const meta = statusMeta[r.status ?? 'review']
              const voters = [...(r.voted ? [currentUser] : []), ...(r.voters ?? [])].slice(0, 3)
              return (
                <motion.li key={r.id} layout={reduced ? false : 'position'} transition={transitions.layout} className={s.row} data-fresh={fresh === r.id || undefined}>
                  <VoteBox votes={r.votes} voted={!!r.voted} disabled={disabled} label={`Vote for ${r.title}, ${r.votes} votes`} onVote={() => void vote(r.id)} />
                  <div className={s.body}>
                    {/* reuse-ok: a title link that wraps onto several lines; Button keeps its label on one line. */}
                    {onOpenRequest ? <button type="button" className={cx(s.name, s.link)} onClick={() => onOpenRequest(r.id)}>{r.title}</button> : <p className={s.name}>{r.title}</p>}
                    <div className={s.meta}>
                      <Badge tone={meta.tone} icon={<meta.Icon size={iconSize.sm} aria-hidden="true" />}>{meta.label}</Badge>
                      {r.tag && <span className={s.tag}>{r.tag.mark}{r.tag.label}</span>}
                      <span className={s.tag}><MessageCircle size={iconSize.sm} aria-hidden="true" /><span className={s.srOnly}>Comments: </span>{r.comments}</span>
                    </div>
                  </div>
                  {voters.length > 0 && (
                    <span className={s.faces}>
                      {voters.map((v) => <img key={v.name} src={v.src ?? v2Avatar(v.name)} alt="" width="24" height="24" />)}
                      <span className={s.srOnly}>Latest voters: {voters.map((v, i) => (i === 0 && r.voted ? 'You' : v.name)).join(', ')}</span>
                    </span>
                  )}
                </motion.li>
              )
            })}
          </ul>
        )}
      </div>

      <div className={s.note}>
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.p key={note} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={reduced ? transitions.instant : transitions.enter}>{note}</motion.p>
        </AnimatePresence>
        <span className={s.srOnly} role="status" aria-live="polite">{note === IDLE_NOTE ? '' : note}</span>
      </div>
    </section>
  )
}

export { VotingBoard as FeatureVoting }
