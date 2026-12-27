'use client'
import { AnimatePresence, LayoutGroup, motion } from 'motion/react'
import { CalendarDays, Check, ChevronUp, Clock, Loader, MessageSquare, Plus } from 'lucide-react'
import { useId, useMemo, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Button } from '../../components/actions/button/button'
import { InlineCounter } from '../../components/kit/kit'
import { transitions } from '../../design-system/motion/presets'
import { iconSize, duration, easing } from '../../design-system/tokens/tokens'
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
  { id: 'r1', title: 'Second gas analyser on the dive bell', details: 'One reading is a guess. Two readings let the bell tender catch a drifting mix before it reaches the diver.', category: 'Gear', status: 'planned', votes: 74, author: person('Odalys Varga'), at: '6w ago', created: 1, comments: [{ id: 'c1', author: person('Tomasz Rekke'), text: 'Our last night job ran on a single sensor and nobody liked it.', at: '5w ago' }, { id: 'c2', author: person('Ingrid Salo'), text: 'Budgeted for the spring refit of the bell.', at: '4w ago', team: true }] },
  { id: 'r2', title: 'Tide window briefing the night before', details: 'Post the slack water times and the abort depth on the galley board by supper.', category: 'Procedure', status: 'planned', votes: 61, author: person('Tomasz Rekke'), at: '3w ago', created: 3, comments: [{ id: 'c3', author: person('Kwame Adjei'), text: 'We lost a morning last month because the window moved and nobody told the deck crew.', at: '3w ago' }, { id: 'c4', author: person('Ingrid Salo'), text: 'Drafting a one page template with the dive planner.', at: '2w ago', team: true }] },
  { id: 'r3', title: 'Colour tags on lift bags by weight class', details: 'Red for under 200 kilos, yellow for 200 to 800, blue above. Visible at depth with a torch.', category: 'Gear', status: 'progress', votes: 52, author: person('Leilani Park'), at: '4w ago', created: 2, comments: [{ id: 'c5', author: person('Bastien Moreau'), text: 'Reflective tape in the same three colours would show in the torch beam.', at: '3w ago' }] },
  { id: 'r4', title: 'Backup comms line to the surface tender', details: 'A second line on a separate reel, so a snag on the umbilical does not silence the diver.', category: 'Vessel', status: 'review', votes: 43, author: person('Yusuf Demir'), at: '5d ago', created: 6, comments: [{ id: 'c6', author: person('Petra Lindqvist'), text: 'Needed for the insurer audit as well.', at: '4d ago' }] },
  { id: 'r5', title: 'Wreck survey grid on waterproof paper', details: 'Print each grid square on a slate so the diver can tick off cleared sections.', category: 'Gear', status: 'done', votes: 38, author: person('Rhys Callaway'), at: '9w ago', created: 0, comments: [{ id: 'c7', author: person('Ingrid Salo'), text: 'Done. Slates are in the blue locker on the aft deck.', at: '6w ago', team: true }] },
  { id: 'r6', title: 'Rotate the surface supervisor every four hours', details: 'Fresh eyes on the depth log and the gas plan during long salvage days.', category: 'Procedure', status: 'review', votes: 27, author: person('Noor Haddad'), at: '2d ago', created: 7, comments: [] },
  { id: 'r7', title: 'Quiet deck during decompression stops', details: 'No winch work or radio chatter while a diver is holding at a stop.', category: 'Vessel', status: 'review', votes: 19, author: person('Kwame Adjei'), at: '1d ago', created: 8, comments: [] },
]

const defaultStatuses: { id: FeedbackStatus; name: string }[] = [
  { id: 'review', name: 'Being weighed' },
  { id: 'planned', name: 'Scheduled' },
  { id: 'progress', name: 'Underway' },
  { id: 'done', name: 'Closed out' },
]

const statusIcon = { review: Clock, planned: CalendarDays, progress: Loader, done: Check } as const
const words = (s: string) => s.toLowerCase().split(/\W+/).filter((w) => w.length > 3)

/** A crew request board: post an idea from the form in the margin column, vote with a rolling count, order the list, pick a status from the index and read comments in place. */
export function RequestBoard({
  requests,
  defaultRequests = sample,
  onRequestsChange,
  onVote,
  onSubmit,
  onComment,
  statuses = defaultStatuses,
  categories = ['Gear', 'Procedure', 'Vessel'],
  currentUser = { name: 'You' },
  defaultSort = 'top',
  title = 'Crew requests',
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
    <section className={cx(styles.root, className)} data-house aria-label={title}>
      <div className={styles.frame}>
        <div className={styles.head}>
          <h2 className={styles.heading}>{title}</h2>
          <Button size="sm" onClick={() => setFormOpen((v) => !v)} aria-expanded={formOpen}><Plus size={iconSize.md} aria-hidden /> Suggest a change</Button>
        </div>
        <div className={styles.cols}>
          <div className={styles.margin}>
            <LayoutGroup id={`${uid}-f`}>
              <div className={styles.index} role="radiogroup" aria-label="Status">
                {[{ id: 'all' as const, name: 'All' }, ...statuses].map((s) => {
                  const on = filter === s.id
                  const Icon = s.id === 'all' ? null : statusIcon[s.id]
                  return (
                    <button key={s.id} type="button" role="radio" aria-checked={on} className={cx(styles.entry, on && styles.entryOn)} onClick={() => pickFilter(s.id)}>
                      {on && <motion.span layoutId="mark" className={styles.entryMark} transition={reduced ? transitions.instant : transitions.morph} />}
                      <span className={styles.entryBody}>
                        {Icon && <Icon size={iconSize.sm} aria-hidden />}
                        <span className={styles.entryName}>{s.name}</span>
                        <span className={styles.count}>{counts[s.id]}</span>
                      </span>
                    </button>
                  )
                })}
              </div>
            </LayoutGroup>
            <LayoutGroup id={`${uid}-s`}>
              <div className={styles.sort} role="radiogroup" aria-label="Order by" onKeyDown={onSortKey}>
                {(['top', 'new'] as const).map((s) => (
                  <button key={s} type="button" role="radio" aria-checked={sort === s} tabIndex={sort === s ? 0 : -1} className={cx(styles.sortBtn, sort === s && styles.sortBtnOn)} onClick={() => pickSort(s)}>
                    <span>{s === 'top' ? 'Top' : 'New'}</span>
                    {sort === s && <motion.span layoutId="rule" className={styles.sortRule} transition={reduced ? transitions.instant : transitions.morph} />}
                  </button>
                ))}
              </div>
            </LayoutGroup>
            <AnimatePresence initial={false}>
              {formOpen && (
                <motion.div key="form" className={styles.formWrap} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={slide}>
                  <form className={styles.form} onSubmit={submit} onKeyDown={onFormKey} noValidate>
                    <div>
                      <input className={styles.field} aria-label="Request title" placeholder="Title" value={draft.title} aria-invalid={!!error} aria-describedby={error ? `${uid}-err` : undefined} onChange={(e) => { setDraft({ ...draft, title: e.target.value }); setError('') }} autoFocus />
                      <AnimatePresence>{error && <motion.p id={`${uid}-err`} role="alert" className={styles.error} initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={transitions.enter}>{error}</motion.p>}</AnimatePresence>
                    </div>
                    <textarea className={styles.field} aria-label="Details" placeholder="What should change on the job?" value={draft.details} onChange={(e) => setDraft({ ...draft, details: e.target.value })} />
                    <AnimatePresence initial={false}>
                      {similar.length > 0 && (
                        <motion.div key="similar" className={styles.similarWrap} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={slide}>
                          <p className={styles.similarTitle}>Already on the board. Vote on one of these instead of posting a copy.</p>
                          <ul className={styles.similar}>{similar.map((s) => <li key={s.id}>{s.title} ({s.votes} votes)</li>)}</ul>
                        </motion.div>
                      )}
                    </AnimatePresence>
                    <div className={styles.chips} role="radiogroup" aria-label="Category">
                      {categories.map((c) => <button key={c} type="button" role="radio" aria-checked={draft.category === c} className={cx(styles.chip, draft.category === c && styles.chipOn)} onClick={() => setDraft({ ...draft, category: c })}>{c}</button>)}
                    </div>
                    <Button type="submit" size="sm">Post request</Button>
                  </form>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <div className={styles.main}>
            <ul className={styles.list} aria-label="Requests">
              <AnimatePresence initial={false} mode="popLayout">
                {shown.map((r) => {
                  const open = openId === r.id
                  const Icon = statusIcon[r.status]
                  const statusName = statuses.find((s) => s.id === r.status)?.name ?? r.status
                  return (
                    <motion.li key={r.id} layout={!reduced} className={cx(styles.row, fresh === r.id && styles.rowFresh)} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: reduced ? 0 : duration.exit } }} transition={reduced ? transitions.instant : transitions.layout}>
                      <div className={styles.body}>
                        <button type="button" className={styles.titleBtn} aria-expanded={open} onClick={() => { setOpenId(open ? null : r.id); setComment('') }}>{r.title}</button>
                        <p className={styles.details}>{r.details}</p>
                        <div className={styles.meta}>
                          <span className={cx(styles.tag, r.status !== 'review' && styles[`tag${r.status}` as 'tagdone'])}><Icon size={iconSize.sm} aria-hidden />{statusName}</span>
                          <span>{r.category}</span>
                          <span className={styles.inline}><MessageSquare size={iconSize.sm} aria-hidden /><span aria-label={`${r.comments.length} ${r.comments.length === 1 ? 'note' : 'notes'} on this request`}>{r.comments.length}</span></span>
                          <span className={styles.author}><img className={styles.avatar} src={r.author.avatar ?? v2Avatar(r.author.name)} alt="" />{r.author.name}<span className={styles.when}>{r.at}</span></span>
                        </div>
                        <AnimatePresence initial={false}>
                          {open && (
                            <motion.div key="thread" className={styles.thread} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={slide}>
                              <ul className={styles.comments}>
                                {r.comments.map((c) => (
                                  <li key={c.id} className={styles.comment}>
                                    <img className={styles.avatar} src={c.author.avatar ?? v2Avatar(c.author.name)} alt="" />
                                    <span className={styles.commentBody}><span>{c.author.name}{c.team && <span className={styles.team}>Crew lead</span>} <span className={styles.count}>{c.at}</span></span><span>{c.text}</span></span>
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
                      <button type="button" className={cx(styles.vote, r.voted && styles.voteOn)} aria-pressed={!!r.voted} aria-label={`Vote for ${r.title}, ${r.votes} votes`} onClick={() => vote(r)}>
                        <motion.span className={styles.voteIcon} animate={{ y: 0 }} key={String(r.voted)} initial={r.voted && !reduced ? { y: 4 } : false} transition={hop}><ChevronUp size={iconSize.md} aria-hidden /></motion.span>
                        <InlineCounter value={r.votes} />
                      </button>
                    </motion.li>
                  )
                })}
              </AnimatePresence>
            </ul>
            {!shown.length && <p className={styles.empty}>Nothing on the board under this status yet.</p>}
          </div>
        </div>
        <span className={styles.live} role="status" aria-live="polite">{announce}</span>
      </div>
    </section>
  )
}
