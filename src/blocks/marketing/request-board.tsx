'use client'
import { AnimatePresence, LayoutGroup, motion } from 'motion/react'
import { CalendarDays, Check, ChevronUp, Clock, Loader, MessageSquare, Plus } from 'lucide-react'
import { useId, useMemo, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Button } from '../../components/actions/button/button'
import { InlineCounter } from '../../components/kit/kit'
import { transitions } from '../../design-system/motion/presets'
import { duration, easing } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import { cx } from '../../utilities/cx'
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
  /** Status names for filters and tags. */
  statuses?: { id: FeedbackStatus; name: string }[]
  /** Category choices in the form. */
  categories?: string[]
  /** Author of new requests and comments. */
  currentUser?: FeedbackPerson
  /** Initial sort. */
  defaultSort?: 'top' | 'new'
  /** Page heading. */
  title?: string
  /** Extra class on the root. */
  className?: string
}

const person = (name: string): FeedbackPerson => ({ name })
const sample: FeedbackRequest[] = [
  { id: 'r1', title: 'Dark mode for the mobile app', details: 'Follow the system setting on iOS and Android.', category: 'Feature', status: 'planned', votes: 310, author: person('Chloe Nguyen'), at: '6w ago', created: 1, comments: [{ id: 'c1', author: person('Marcus Johnson'), text: 'Our field team works at night, this would help a lot.', at: '5w ago' }, { id: 'c2', author: person('Ryan Sullivan'), text: 'Planned for the next mobile release.', at: '4w ago', team: true }] },
  { id: 'r2', title: 'Export reports to Google Sheets', details: 'Schedule a weekly export to our team spreadsheet.', category: 'Integration', status: 'planned', votes: 248, author: person('Marcus Johnson'), at: '3w ago', created: 3, comments: [{ id: 'c3', author: person('Sofia Ramirez'), text: 'We copy these numbers by hand every Monday.', at: '3w ago' }, { id: 'c4', author: person('Ryan Sullivan'), text: 'Scoping this with the integrations team.', at: '2w ago', team: true }] },
  { id: 'r3', title: 'Keyboard shortcut to switch workspaces', details: 'Use a number shortcut to jump between workspaces.', category: 'Improvement', status: 'progress', votes: 191, author: person('Mateo Alvarez'), at: '1mo ago', created: 2, comments: [{ id: 'c5', author: person('Hannah Walsh'), text: 'Command plus number would match the browser.', at: '3w ago' }] },
  { id: 'r4', title: 'Two factor authentication with passkeys', details: 'Use a passkey as a second factor.', category: 'Feature', status: 'review', votes: 164, author: person('Ava Mitchell'), at: '5d ago', created: 6, comments: [{ id: 'c6', author: person('Daniel Kim'), text: 'Required by our security team.', at: '4d ago' }] },
  { id: 'r5', title: 'Zapier trigger for new comments', details: 'Route comments to Slack by project.', category: 'Integration', status: 'done', votes: 142, author: person('Jordan Reyes'), at: '2mo ago', created: 0, comments: [{ id: 'c7', author: person('Ryan Sullivan'), text: 'Shipped. Find it under new triggers.', at: '1mo ago', team: true }] },
  { id: 'r6', title: 'Bulk edit tags from the table view', details: 'Add or remove tags across selected rows.', category: 'Improvement', status: 'review', votes: 97, author: person('Emma Collins'), at: '2d ago', created: 7, comments: [] },
  { id: 'r7', title: 'Custom fields on requests', details: 'Add fields for plan and seat count.', category: 'Feature', status: 'review', votes: 58, author: person('Mateo Alvarez'), at: '1d ago', created: 8, comments: [] },
]

const defaultStatuses: { id: FeedbackStatus; name: string }[] = [
  { id: 'review', name: 'Under review' },
  { id: 'planned', name: 'Planned' },
  { id: 'progress', name: 'In progress' },
  { id: 'done', name: 'Complete' },
]

const statusIcon = { review: Clock, planned: CalendarDays, progress: Loader, done: Check } as const
const words = (s: string) => s.toLowerCase().split(/\W+/).filter((w) => w.length > 3)

/** A feature request board: post an idea, vote with a rolling count, sort, filter by status and read comments in place. */
export function RequestBoard({
  requests,
  defaultRequests = sample,
  onRequestsChange,
  onVote,
  onSubmit,
  onComment,
  statuses = defaultStatuses,
  categories = ['Feature', 'Integration', 'Improvement'],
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
    if (draft.title.trim().length < 4) { setError('Give the request a title of at least 4 characters.'); return }
    const id = `${uid}-n${list.length}`
    const next: FeedbackRequest = { id, title: draft.title.trim(), details: draft.details.trim(), category: draft.category, status: 'review', votes: 1, voted: true, author: currentUser, at: 'Just now', created: list.reduce((m, r) => Math.max(m, r.created), 0) + 1, comments: [] }
    onSubmit?.({ title: next.title, details: next.details, category: next.category })
    const all = [next, ...list]
    commit(all)
    setSnap({ ...Object.fromEntries(all.map((r) => [r.id, r.votes])), [id]: Number.MAX_SAFE_INTEGER })
    setFilter('all')
    setFresh(id)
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
  const onSortKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') pickSort(sort === 'top' ? 'new' : 'top')
  }
  const hop = reduced ? transitions.instant : { duration: duration.fast, ease: easing.enter }
  const slide = reduced ? transitions.instant : transitions.collapse

  return (
    <section className={cx(styles.root, className)} aria-label={title}>
      <div className={styles.card}>
        <div className={styles.head}>
          <h2 className={styles.heading}>{title}</h2>
          <Button onClick={() => setFormOpen((v) => !v)} aria-expanded={formOpen}><Plus size={16} aria-hidden /> New request</Button>
        </div>
        <AnimatePresence initial={false}>
          {formOpen && (
            <motion.div key="form" className={styles.formWrap} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={slide}>
              <form className={styles.form} onSubmit={submit} onKeyDown={onFormKey} noValidate>
                <div>
                  <input className={styles.field} aria-label="Request title" placeholder="Title" value={draft.title} aria-invalid={!!error} aria-describedby={error ? `${uid}-err` : undefined} onChange={(e) => { setDraft({ ...draft, title: e.target.value }); setError('') }} autoFocus />
                  <AnimatePresence>{error && <motion.p id={`${uid}-err`} role="alert" className={styles.error} initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={transitions.enter}>{error}</motion.p>}</AnimatePresence>
                </div>
                <textarea className={styles.field} aria-label="Details" placeholder="What would you like to see?" value={draft.details} onChange={(e) => setDraft({ ...draft, details: e.target.value })} />
                <AnimatePresence initial={false}>
                  {similar.length > 0 && (
                    <motion.div key="similar" style={{ overflow: 'hidden' }} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={slide}>
                      <p className={styles.similarTitle}>Similar requests. Vote instead of posting a duplicate.</p>
                      <ul className={styles.similar}>{similar.map((s) => <li key={s.id}>{s.title} ({s.votes} votes)</li>)}</ul>
                    </motion.div>
                  )}
                </AnimatePresence>
                <div className={styles.actions}>
                  <div className={styles.chips} role="radiogroup" aria-label="Category">
                    {categories.map((c) => <button key={c} type="button" role="radio" aria-checked={draft.category === c} className={cx(styles.chip, draft.category === c && styles.chipOn)} onClick={() => setDraft({ ...draft, category: c })}>{c}</button>)}
                  </div>
                  <Button type="submit">Post request</Button>
                </div>
              </form>
            </motion.div>
          )}
        </AnimatePresence>

        <div className={styles.toolbar}>
          <LayoutGroup id={`${uid}-f`}>
            <div className={styles.filters} role="radiogroup" aria-label="Status">
              {[{ id: 'all' as const, name: 'All' }, ...statuses].map((s) => {
                const on = filter === s.id
                const Icon = s.id === 'all' ? null : statusIcon[s.id]
                return (
                  <button key={s.id} type="button" role="radio" aria-checked={on} className={cx(styles.filter, on && styles.filterOn)} onClick={() => pickFilter(s.id)}>
                    {on && <motion.span layoutId="pill" className={styles.filterPill} transition={reduced ? transitions.instant : transitions.morph} />}
                    <span className={styles.filterBody}>
                      {Icon && <Icon size={14} aria-hidden />}
                      {s.name}
                      <span className={on ? styles.countOn : styles.count}>{counts[s.id]}</span>
                    </span>
                  </button>
                )
              })}
            </div>
          </LayoutGroup>
          <LayoutGroup id={`${uid}-s`}>
            <div className={styles.sort} role="radiogroup" aria-label="Sort" onKeyDown={onSortKey}>
              {(['top', 'new'] as const).map((s) => (
                <button key={s} type="button" role="radio" aria-checked={sort === s} tabIndex={sort === s ? 0 : -1} className={cx(styles.sortBtn, sort === s && styles.sortBtnOn)} onClick={() => pickSort(s)}>
                  {sort === s && <motion.span layoutId="thumb" className={styles.sortThumb} transition={reduced ? transitions.instant : transitions.morph} />}
                  <span className={styles.sortLabel}>{s === 'top' ? 'Top' : 'New'}</span>
                </button>
              ))}
            </div>
          </LayoutGroup>
        </div>

        <ul className={styles.list} aria-label="Requests">
          <AnimatePresence initial={false} mode="popLayout">
            {shown.map((r) => {
              const open = openId === r.id
              const Icon = statusIcon[r.status]
              const statusName = statuses.find((s) => s.id === r.status)?.name ?? r.status
              return (
                <motion.li key={r.id} layout={!reduced} className={cx(styles.row, fresh === r.id && styles.rowFresh)} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: reduced ? 0 : duration.exit } }} transition={reduced ? transitions.instant : transitions.layout}>
                  <button type="button" className={cx(styles.vote, r.voted && styles.voteOn)} aria-pressed={!!r.voted} aria-label={`Vote for ${r.title}, ${r.votes} votes`} onClick={() => vote(r)}>
                    <motion.span className={styles.voteIcon} animate={{ y: 0 }} key={String(r.voted)} initial={r.voted && !reduced ? { y: 4 } : false} transition={hop}><ChevronUp size={16} aria-hidden /></motion.span>
                    <InlineCounter value={r.votes} />
                  </button>
                  <div className={styles.body}>
                    <button type="button" className={styles.titleBtn} aria-expanded={open} onClick={() => { setOpenId(open ? null : r.id); setComment('') }}>{r.title}</button>
                    <p className={styles.details}>{r.details}</p>
                    <div className={styles.meta}>
                      <span className={cx(styles.tag, r.status !== 'review' && styles[`tag${r.status}` as 'tagdone'])}><Icon size={13} aria-hidden />{statusName}</span>
                      <span>{r.category}</span>
                      <span className={styles.inline}><MessageSquare size={14} aria-hidden /><span aria-label={`${r.comments.length} comments`}>{r.comments.length}</span></span>
                      <span className={styles.author}><img className={styles.avatar} src={r.author.avatar ?? v2Avatar(r.author.name)} alt="" />{r.author.name}<span className={styles.when}>{r.at}</span></span>
                    </div>
                    <AnimatePresence initial={false}>
                      {open && (
                        <motion.div key="thread" className={styles.thread} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={slide}>
                          <ul className={styles.comments}>
                            {r.comments.map((c) => (
                              <li key={c.id} className={styles.comment}>
                                <img className={styles.avatar} src={c.author.avatar ?? v2Avatar(c.author.name)} alt="" />
                                <span className={styles.commentBody}><span>{c.author.name}{c.team && <span className={styles.team}>Team</span>} <span className={styles.count}>{c.at}</span></span><span>{c.text}</span></span>
                              </li>
                            ))}
                            {!r.comments.length && <li className={styles.count}>No comments yet.</li>}
                          </ul>
                          <form className={styles.commentForm} onSubmit={(e) => post(e, r)}>
                            <input className={styles.field} aria-label={`Comment on ${r.title}`} placeholder="Add a comment" value={comment} onChange={(e) => setComment(e.target.value)} />
                            <Button type="submit" size="sm" disabled={!comment.trim()}>Post</Button>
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
        {!shown.length && <p className={styles.empty}>No requests here yet.</p>}
        <span className={styles.live} role="status" aria-live="polite">{announce}</span>
      </div>
    </section>
  )
}
