'use client'
import { AnimatePresence, motion } from 'motion/react'
import { CalendarDays, Check, Clock, LoaderCircle, MessageCircle, Plus } from 'lucide-react'
import { useId, useMemo, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Badge, type BadgeTone } from '../../components/data-display/badge/badge'
import { Button } from '../../components/actions/button/button'
import { InputGroup, InputGroupButton, InputGroupInput } from '../../components/inputs/input-group/input-group'
import { Input } from '../../components/inputs/input/input'
import { Textarea } from '../../components/inputs/textarea/textarea'
import { ToggleGroup } from '../../components/inputs/toggle-group/toggle-group'
import { transitions } from '../../design-system/motion/presets'
import { iconSize, duration } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useTimeout } from '../../hooks/use-timers'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import { cx } from '../../utilities/cx'
import { VoteBox } from './voting-board-vote'
import { HeightFollow } from './request-board-height'
import styles from './request-board.module.css'

export type FeedbackStatus = 'review' | 'planned' | 'progress' | 'done'
export type FeedbackPerson = { name: string; avatar?: string }
export type FeedbackComment = { id: string; author: FeedbackPerson; text: string; at: string; team?: boolean }
export type FeedbackRequest = {
  id: string
  title: string
  details: string
  category: string
  status: FeedbackStatus
  votes: number
  voted?: boolean
  author: FeedbackPerson
  /** Display time such as "5d ago". */
  at: string
  /** Sort key for New: higher is newer. */
  created: number
  comments: FeedbackComment[]
}

export interface RequestBoardProps {
  /** Controlled requests. Pair with onRequestsChange. */
  requests?: FeedbackRequest[]
  /** Initial requests when uncontrolled. */
  defaultRequests?: FeedbackRequest[]
  /** Called with the full list after a vote, a new request or a comment. */
  onRequestsChange?: (requests: FeedbackRequest[]) => void
  /** Called after a vote is added or removed. */
  onVote?: (id: string, voted: boolean) => void
  /** Called with a new request once the title passes validation. */
  onSubmit?: (draft: { title: string; details: string; category: string }) => void
  /** Called when a comment is posted. */
  onComment?: (id: string, text: string) => void
  /** Status names for the index and the tags. */
  statuses?: { id: FeedbackStatus; name: string }[]
  /** Category choices in the form. */
  categories?: string[]
  /** Author of new requests and comments. */
  currentUser?: FeedbackPerson
  /** Order the list opens in. */
  defaultSort?: 'top' | 'new'
  /** Heading of the board. */
  title?: string
  /** Extra class on the root. */
  className?: string
}

const person = (name: string): FeedbackPerson => ({ name })
const sample: FeedbackRequest[] = [
  { id: 'r1', title: 'Dark mode for the mobile app', details: 'Follow the system setting on iOS and Android.', category: 'Feature', status: 'planned', votes: 324, author: person('Sofia Lindqvist'), at: '6 weeks ago', created: 1, comments: [{ id: 'c1', author: person('Mateo Alvarez'), text: 'The evening shift would use this every day.', at: '5 weeks ago' }, { id: 'c2', author: person('Priya Raman'), text: 'Planned for the next mobile release.', at: '4 weeks ago', team: true }] },
  { id: 'r2', title: 'Export reports to a spreadsheet', details: 'Send a weekly export to our shared team sheet.', category: 'Integration', status: 'planned', votes: 251, author: person('Daniel Okafor'), at: '3 weeks ago', created: 3, comments: [{ id: 'c3', author: person('Hana Kobayashi'), text: 'CSV would be enough to start with.', at: '3 weeks ago' }, { id: 'c4', author: person('Priya Raman'), text: 'CSV first, scheduled exports after.', at: '2 weeks ago', team: true }] },
  { id: 'r3', title: 'Keyboard shortcut to switch workspaces', details: 'A number shortcut to jump between workspaces.', category: 'Improvement', status: 'progress', votes: 187, author: person('Mateo Alvarez'), at: '4 weeks ago', created: 2, comments: [{ id: 'c5', author: person('Owen Marsh'), text: 'Please show the numbers in the switcher too.', at: '3 weeks ago' }] },
  { id: 'r4', title: 'Two factor sign in with passkeys', details: 'Use a passkey as the second factor.', category: 'Feature', status: 'review', votes: 162, author: person('Amara Diallo'), at: '5 days ago', created: 6, comments: [{ id: 'c6', author: person('Jonas Weber'), text: 'Our security review asks for this.', at: '4 days ago' }] },
  { id: 'r5', title: 'Webhook for new comments', details: 'Route comments to our chat channel by project.', category: 'Integration', status: 'done', votes: 143, author: person('Owen Marsh'), at: '9 weeks ago', created: 0, comments: [{ id: 'c7', author: person('Priya Raman'), text: 'Shipped. You can set it up under project settings.', at: '6 weeks ago', team: true }] },
  { id: 'r6', title: 'Save filters as a shared view', details: 'So the whole team opens the same list.', category: 'Improvement', status: 'review', votes: 88, author: person('Hana Kobayashi'), at: '2 days ago', created: 7, comments: [] },
  { id: 'r7', title: 'Bulk edit due dates', details: 'Move several tasks by the same number of days.', category: 'Improvement', status: 'review', votes: 41, author: person('Jonas Weber'), at: '1 day ago', created: 8, comments: [] },
]

const defaultStatuses: { id: FeedbackStatus; name: string }[] = [
  { id: 'review', name: 'Under review' },
  { id: 'planned', name: 'Planned' },
  { id: 'progress', name: 'In progress' },
  { id: 'done', name: 'Complete' },
]

const statusIcon = { review: Clock, planned: CalendarDays, progress: LoaderCircle, done: Check } as const
const statusTone: Record<FeedbackStatus, BadgeTone> = { review: 'neutral', planned: 'warning', progress: 'info', done: 'success' }
const words = (s: string) => s.toLowerCase().split(/\W+/).filter((w) => w.length > 3)

/** A feature request board: post an idea with similar ones suggested, upvote with a rolling count, order and filter by status, and read comments in place. */
export function RequestBoard({
  requests,
  defaultRequests = sample,
  onRequestsChange,
  onVote,
  onSubmit,
  onComment,
  statuses = defaultStatuses,
  categories = ['Feature', 'Improvement', 'Integration'],
  currentUser = { name: 'You' },
  defaultSort = 'top',
  title = 'Feedback',
  className,
}: RequestBoardProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const [inner, setInner] = useState(defaultRequests)
  const list = requests ?? inner
  const commit = (next: FeedbackRequest[]) => {
    if (requests === undefined) setInner(next)
    onRequestsChange?.(next)
  }
  const [sort, setSort] = useState(defaultSort)
  const [filter, setFilter] = useState<'all' | FeedbackStatus>('all')
  const [snap, setSnap] = useState<Record<string, number>>(() => Object.fromEntries(defaultRequests.map((r) => [r.id, r.votes])))
  const [openId, setOpenId] = useState<string | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [draft, setDraft] = useState({ title: '', details: '', category: categories[0] ?? '' })
  const [error, setError] = useState('')
  const [fresh, setFresh] = useState<string | null>(null)
  const [comment, setComment] = useState('')
  const [announce, setAnnounce] = useState('')
  const [posting, setPosting] = useState(false)
  const later = useTimeout()

  const resnap = (next: FeedbackRequest[] = list) => setSnap(Object.fromEntries(next.map((r) => [r.id, r.votes])))
  const counts = useMemo(() => {
    const c: Record<string, number> = { all: list.length }
    for (const s of statuses) c[s.id] = list.filter((r) => r.status === s.id).length
    return c
  }, [list, statuses])
  const shown = useMemo(() => {
    const rows = list.filter((r) => filter === 'all' || r.status === filter)
    return rows.sort((a, b) => (sort === 'top' ? (snap[b.id] ?? b.votes) - (snap[a.id] ?? a.votes) : b.created - a.created))
  }, [list, filter, sort, snap])
  const similar = useMemo(() => {
    const w = words(draft.title)
    if (!w.length) return []
    return list.filter((r) => words(r.title).some((x) => w.includes(x))).slice(0, 3)
  }, [draft.title, list])

  const pickFilter = (f: 'all' | FeedbackStatus) => { setFilter(f); resnap() }
  const pickSort = (s: 'top' | 'new') => { setSort(s); resnap() }
  const vote = (r: FeedbackRequest) => {
    const voted = !r.voted
    commit(list.map((x) => (x.id === r.id ? { ...x, voted, votes: x.votes + (voted ? 1 : -1) } : x)))
    onVote?.(r.id, voted)
    setAnnounce(`${voted ? 'Voted for' : 'Removed vote from'} ${r.title}. ${r.votes + (voted ? 1 : -1)} votes.`)
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (posting) return
    if (draft.title.trim().length < 4) { setError('Give the request a title of at least 4 characters.'); return }
    // The short wait stands in for a server so the loading state can be seen.
    setPosting(true)
    later(() => publish(), reduced ? 0 : 600)
  }
  const publish = () => {
    const id = `${uid}-n${list.length}`
    const next: FeedbackRequest = { id, title: draft.title.trim(), details: draft.details.trim(), category: draft.category, status: 'review', votes: 1, voted: true, author: currentUser, at: 'Just now', created: list.reduce((m, r) => Math.max(m, r.created), 0) + 1, comments: [] }
    onSubmit?.({ title: next.title, details: next.details, category: next.category })
    const all = [next, ...list]
    commit(all)
    setSnap({ ...Object.fromEntries(all.map((r) => [r.id, r.votes])), [id]: Number.MAX_SAFE_INTEGER })
    setFilter('all')
    setFresh(id)
    setPosting(false)
    setFormOpen(false)
    setDraft({ title: '', details: '', category: categories[0] ?? '' })
    setError('')
    setAnnounce(`Posted ${next.title}.`)
  }
  const post = (e: FormEvent, r: FeedbackRequest) => {
    e.preventDefault()
    const text = comment.trim()
    if (!text) return
    commit(list.map((x) => (x.id === r.id ? { ...x, comments: [...x.comments, { id: `${r.id}-${x.comments.length}`, author: currentUser, text, at: 'Just now' }] } : x)))
    onComment?.(r.id, text)
    setComment('')
    setAnnounce(`Comment posted on ${r.title}.`)
  }
  const onFormKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setFormOpen(false) }
  const slide = reduced ? transitions.instant : transitions.collapse

  return (
    <section className={cx(styles.root, className)} data-house="" aria-label={title}>
      <div className={styles.head}>
        <h2 className={styles.heading}>{title}</h2>
        <Button variant={formOpen ? 'secondary' : 'primary'} onClick={() => setFormOpen((v) => !v)} aria-expanded={formOpen}><Plus size={iconSize.md} aria-hidden="true" /> New request</Button>
      </div>

      <AnimatePresence initial={false}>
        {formOpen && (
          <motion.div key="form" className={styles.formWrap} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={slide}>
            <form className={styles.form} onSubmit={submit} onKeyDown={onFormKey} noValidate>
              <Input label="Request title" placeholder="A short summary" value={draft.title} error={error || undefined} onChange={(e) => { setDraft({ ...draft, title: e.target.value }); setError('') }} autoFocus />
              <AnimatePresence initial={false}>
                {similar.length > 0 && (
                  <motion.div key="similar" className={styles.similarWrap} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={slide}>
                    <p className={styles.similarTitle}>Similar requests. Add your vote instead of posting a copy.</p>
                    <ul className={styles.similar}>
                      {similar.map((r) => (
                        <li key={r.id}>
                          <span>{r.title}</span>
                          <Button type="button" size="sm" variant={r.voted ? 'soft' : 'secondary'} aria-pressed={!!r.voted} aria-label={`${r.voted ? 'Remove vote for' : 'Vote for'} ${r.title}`} onClick={() => vote(r)}>{r.voted ? 'Voted' : 'Vote'}, {r.votes}</Button>
                        </li>
                      ))}
                    </ul>
                  </motion.div>
                )}
              </AnimatePresence>
              <Textarea label="Details" placeholder="What would this help you do?" rows={3} value={draft.details} onChange={(e) => setDraft({ ...draft, details: e.target.value })} />
              <div className={styles.formFoot}>
                <ToggleGroup label="Category" size="sm" className={styles.categories} value={draft.category} onValueChange={(c) => setDraft((d) => ({ ...d, category: c }))}>
                  {categories.map((c) => <ToggleGroup.Item key={c} value={c} onFocus={() => setDraft((d) => ({ ...d, category: c }))}>{c}</ToggleGroup.Item>)}
                </ToggleGroup>
                <Button type="submit" loading={posting}>Post request</Button>
              </div>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      <div className={styles.filters}>
        <ToggleGroup label="Status" size="sm" className={styles.statusFilter} value={filter} onValueChange={(f) => pickFilter(f as 'all' | FeedbackStatus)}>
          {[{ id: 'all' as const, name: 'All' }, ...statuses].map((s) => {
            const Icon = s.id === 'all' ? null : statusIcon[s.id]
            return (
              <ToggleGroup.Item key={s.id} value={s.id}>
                <span className={styles.filterItem}>
                  {Icon && <Icon size={iconSize.sm} aria-hidden="true" />}
                  {s.name}
                  <span className={styles.count}>{counts[s.id]}</span>
                </span>
              </ToggleGroup.Item>
            )
          })}
        </ToggleGroup>
        <ToggleGroup label="Order by" size="sm" value={sort}>
          {(['top', 'new'] as const).map((s) => (
            <ToggleGroup.Item key={s} value={s} onClick={() => pickSort(s)} onFocus={() => { if (sort !== s) pickSort(s) }}>
              {s === 'top' ? 'Top' : 'New'}
            </ToggleGroup.Item>
          ))}
        </ToggleGroup>
      </div>

      <HeightFollow>
      <ul className={styles.list} aria-label="Requests">
        <AnimatePresence initial={false} mode="popLayout">
          {shown.map((r) => {
            const open = openId === r.id
            const Icon = statusIcon[r.status]
            const statusName = statuses.find((s) => s.id === r.status)?.name ?? r.status
            return (
              <motion.li key={r.id} layout={reduced ? false : 'position'} className={cx(styles.row, fresh === r.id && styles.rowFresh)} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: reduced ? 0 : duration.exit } }} transition={reduced ? transitions.instant : transitions.layout}>
                <VoteBox votes={r.votes} voted={!!r.voted} label={`Vote for ${r.title}, ${r.votes} votes`} onVote={() => vote(r)} />
                <div className={styles.body}>
                  {/* reuse-ok: a title that wraps onto several lines and discloses the thread; Button keeps its label on one line. */}
                  <button type="button" className={styles.titleBtn} aria-expanded={open} onClick={() => { setOpenId(open ? null : r.id); setComment('') }}>{r.title}</button>
                  {r.details && <p className={styles.details}>{r.details}</p>}
                  <div className={styles.meta}>
                    <Badge tone={statusTone[r.status]} icon={<Icon size={iconSize.sm} aria-hidden="true" />}>{statusName}</Badge>
                    <span>{r.category}</span>
                    <span className={styles.inline}><MessageCircle size={iconSize.sm} aria-hidden="true" /><span aria-hidden="true">{r.comments.length}</span><span className={styles.live}>{r.comments.length} {r.comments.length === 1 ? 'comment' : 'comments'}</span></span>
                    <span className={styles.inline}><img className={styles.avatar} src={r.author.avatar ?? v2Avatar(r.author.name)} alt="" />{r.author.name}</span>
                  </div>
                  <AnimatePresence initial={false}>
                    {open && (
                      <motion.div key="thread" className={styles.thread} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={slide}>
                        <ul className={styles.comments}>
                          {r.comments.map((c) => (
                            <li key={c.id} className={styles.comment}>
                              <img className={styles.avatar} src={c.author.avatar ?? v2Avatar(c.author.name)} alt="" />
                              <span className={styles.commentBody}>
                                <span className={styles.commentHead}>{c.author.name}{c.team && <Badge tone="success" size="sm">Team</Badge>}<span className={styles.when}>{c.at}</span></span>
                                <span>{c.text}</span>
                              </span>
                            </li>
                          ))}
                          {!r.comments.length && <li className={styles.when}>No comments yet. Start the thread.</li>}
                        </ul>
                        <form className={styles.commentForm} onSubmit={(e) => post(e, r)}>
                          <InputGroup>
                            <InputGroupInput aria-label={`Comment on ${r.title}`} placeholder="Add a comment" value={comment} onChange={(e) => setComment(e.target.value)} />
                            <InputGroupButton type="submit" disabled={!comment.trim()}>Post</InputGroupButton>
                          </InputGroup>
                        </form>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </motion.li>
            )
          })}
        </AnimatePresence>
      </ul>
      </HeightFollow>
      {!shown.length && (
        <div className={styles.empty}>
          <p>No requests with this status yet.</p>
          <Button type="button" variant="secondary" size="sm" onClick={() => pickFilter('all')}>Show all requests</Button>
        </div>
      )}
      <span className={styles.live} role="status" aria-live="polite">{announce}</span>
    </section>
  )
}
