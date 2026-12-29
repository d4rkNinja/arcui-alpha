'use client'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowLeft, ArrowUpDown, Check, ChevronRight, Inbox, PenLine, SearchX, ThumbsDown, ThumbsUp } from 'lucide-react'
import { useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Button } from '../../components/actions/button/button'
import { AnimatedCounter } from '../../components/data-display/animated-counter/animated-counter'
import { Avatar } from '../../components/data-display/avatar/avatar'
import { Badge } from '../../components/data-display/badge/badge'
import { ReorderableList } from '../../components/data-display/reorderable-list/reorderable-list'
import { EmptyState } from '../../components/feedback/empty-state/empty-state'
import { SearchField } from '../../components/inputs/search-field/search-field'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { Textarea } from '../../components/inputs/textarea/textarea'
import { GlideHighlight } from '../../design-system/motion/indicator'
import { collapse, enter } from '../../design-system/motion/presets'
import { iconSize } from '../../design-system/tokens/tokens'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import {
  findArticles, readingMinutes, totalViews,
  type ArticleStatus, type HelpArticle, type HelpCollection, type HelpFeedback, type HelpFigures, type HelpMiss, type HelpRange, type HelpSearch,
} from './help-center-data'
import s from './help-center.module.css'

export const statusTone = { Published: 'success', Draft: 'neutral', 'In review': 'warning' } as const
const count = (n: number) => n.toLocaleString('en-US')

/** The article body: headings, numbered steps and paragraphs from plain text. */
export function ArticleBody({ body }: { body: string }) {
  return (
    <div className={s.body}>
      {body.split(/\n{2,}/).map((block, i) => {
        const lines = block.split('\n')
        const head = lines[0].startsWith('## ') ? lines.shift()!.slice(3) : null
        const ordered = lines.length > 0 && lines.every((line) => /^\d+\.\s/.test(line))
        return (
          <section key={i}>
            {head && <h3>{head}</h3>}
            {ordered
              ? <ol>{lines.map((line, n) => <li key={n}>{line.replace(/^\d+\.\s/, '')}</li>)}</ol>
              : lines.length > 0 && <p>{lines.join(' ')}</p>}
          </section>
        )
      })}
    </div>
  )
}

export type LibraryProps = {
  collections: HelpCollection[]
  articles: HelpArticle[]
  /** Show one collection only. */
  only?: string
  onOpen: (id: string) => void
  onReorder: (collection: string, ids: string[]) => void
}

/** The article library: collections in order, each with its articles, searchable and reorderable. */
export function Library({ collections, articles, only, onOpen, onReorder }: LibraryProps) {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<'All' | ArticleStatus>('All')
  const [arranging, setArranging] = useState<string | null>(null)
  const needle = query.trim().toLowerCase()
  const filtered = !!needle || status !== 'All'
  const match = (a: HelpArticle) =>
    (status === 'All' || a.status === status) && (!needle || `${a.title} ${a.summary} ${a.author}`.toLowerCase().includes(needle))
  const groups = collections
    .filter((c) => !only || c.id === only)
    .map((c) => ({ ...c, list: articles.filter((a) => a.collection === c.id && match(a)) }))
    .filter((c) => c.list.length || (!filtered && only))
  const found = groups.reduce((sum, g) => sum + g.list.length, 0)

  return (
    <div className={s.page}>
      <div className={s.toolbar}>
        <div className={s.search}><SearchField label="Search articles" placeholder="Search articles" value={query} onValueChange={setQuery} resultCount={needle ? found : undefined} /></div>
        <SegmentedControl label="Status" value={status} onValueChange={(v) => setStatus(v as typeof status)}
          options={['All', 'Published', 'In review', 'Draft'].map((v) => ({ value: v, label: v }))} />
      </div>
      {!groups.length && (
        <EmptyState icon={<SearchX size={iconSize.lg} />} title="No articles match" description="Try another word or show every status."
          action={<Button variant="secondary" onClick={() => { setQuery(''); setStatus('All') }}>Clear filters</Button>} />
      )}
      {groups.map((group) => {
        const sorting = arranging === group.id && !filtered
        return (
          <section key={group.id} className={s.group} aria-labelledby={`help-${group.id}`}>
            <header className={s.groupHead}>
              <div>
                <h2 id={`help-${group.id}`}>{group.name} <span>{group.list.length}</span></h2>
                <p>{group.description}</p>
              </div>
              {!filtered && group.list.length > 1 && (
                <Button variant="ghost" size="sm" aria-pressed={sorting} onClick={() => setArranging(sorting ? null : group.id)}>
                  {sorting ? <Check size={iconSize.sm} aria-hidden="true" /> : <ArrowUpDown size={iconSize.sm} aria-hidden="true" />}
                  {sorting ? 'Done' : 'Reorder'}<span className={s.srOnly}> {group.name}</span>
                </Button>
              )}
            </header>
            {sorting ? (
              <ReorderableList label={`Order of ${group.name}`} onReorder={(next) => onReorder(group.id, next.map((n) => n.id))}
                items={group.list.map((a) => ({ id: a.id, title: a.title, detail: `${a.status}, ${a.author}` }))} />
            ) : !group.list.length ? (
              <p className={s.quiet}>No articles in this collection yet.</p>
            ) : (
              <ul className={s.rows}>
                <GlideHighlight hover="li" className={s.glide} />
                {group.list.map((a) => (
                  <li key={a.id}>
                    {/* reuse-ok: a whole-row link to the article with two lines and trailing facts */}
                    <button type="button" className={s.row} onClick={() => onOpen(a.id)}>
                      <span className={s.rowText}>
                        <span className={s.rowTitle}>{a.title}</span>
                        <span className={s.rowMeta}>{a.author}, updated {a.updated}</span>
                      </span>
                      <span className={s.rowFacts}>
                        {a.status !== 'Published' && <Badge tone={statusTone[a.status]}>{a.status}</Badge>}
                        <span className={s.views}>{count(totalViews(a))} views</span>
                      </span>
                      <ChevronRight className={s.chevron} size={iconSize.sm} aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )
      })}
    </div>
  )
}

export type HelpSiteProps = {
  brand: string
  collections: HelpCollection[]
  articles: HelpArticle[]
  /** A reader asked for something that returned nothing. */
  onMiss: (query: string) => void
  onVote: (id: string, helpful: boolean) => void
  onComment: (id: string, helpful: boolean, comment: string) => void
}

/** What a reader sees: instant search, collections and articles with a helpful vote. */
export function HelpSite({ brand, collections, articles, onMiss, onVote, onComment }: HelpSiteProps) {
  const [query, setQuery] = useState('')
  const [openId, setOpenId] = useState<string | null>(null)
  const [reported, setReported] = useState<string[]>([])
  const [votes, setVotes] = useState<Record<string, boolean>>({})
  const [sent, setSent] = useState<string[]>([])
  const [comment, setComment] = useState('')
  const results = useRef<HTMLUListElement>(null)
  const published = articles.filter((a) => a.status === 'Published')
  const hits = findArticles(articles, query)
  const needle = query.trim().toLowerCase()
  const article = published.find((a) => a.id === openId)

  const report = (event: FormEvent) => {
    event.preventDefault()
    if (hits.length) return setOpenId(hits[0].id)
    if (!needle || reported.includes(needle)) return
    setReported([...reported, needle])
    onMiss(needle)
  }
  const step = (event: KeyboardEvent) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    const rows = [...(results.current?.querySelectorAll('button') ?? [])]
    if (!rows.length) return
    event.preventDefault()
    const at = rows.indexOf(document.activeElement as HTMLButtonElement)
    const next = at + (event.key === 'ArrowDown' ? 1 : -1)
    if (next < 0) (event.currentTarget.querySelector('input') as HTMLInputElement).focus()
    else rows[Math.min(next, rows.length - 1)].focus()
  }
  const list = (items: HelpArticle[]) => (
    <ul className={s.rows} ref={results}>
      <GlideHighlight hover="li" className={s.glide} />
      {items.map((a) => (
        <li key={a.id}>
          {/* reuse-ok: a whole-row link to the article */}
          <button type="button" className={s.row} onClick={() => { setOpenId(a.id); setComment('') }}>
            <span className={s.rowText}>
              <span className={s.rowTitle}>{a.title}</span>
              <span className={s.rowMeta}>{a.summary}</span>
            </span>
            <ChevronRight className={s.chevron} size={iconSize.sm} aria-hidden="true" />
          </button>
        </li>
      ))}
    </ul>
  )

  if (article) {
    const vote = votes[article.id]
    return (
      <motion.article key={article.id} className={s.reading} {...enter}>
        <Button variant="ghost" size="sm" className={s.back} onClick={() => setOpenId(null)}>
          <ArrowLeft size={iconSize.sm} aria-hidden="true" />{needle ? 'Back to results' : 'All help topics'}
        </Button>
        <h2 className={s.title}>{article.title}</h2>
        <p className={s.byline}>Updated {article.updated}, {readingMinutes(article)} min read</p>
        <ArticleBody body={article.body} />
        <div className={s.helpful}>
          <p id="help-vote">Was this article helpful?</p>
          <div role="group" aria-labelledby="help-vote" className={s.actions}>
            {[true, false].map((yes) => (
              <Button key={String(yes)} variant={vote === yes ? 'soft' : 'secondary'} aria-pressed={vote === yes} disabled={vote !== undefined && vote !== yes}
                onClick={() => { if (vote === undefined) { setVotes({ ...votes, [article.id]: yes }); onVote(article.id, yes) } }}>
                {yes ? <ThumbsUp size={iconSize.sm} aria-hidden="true" /> : <ThumbsDown size={iconSize.sm} aria-hidden="true" />}
                {yes ? 'Yes' : 'No'}
              </Button>
            ))}
          </div>
          <AnimatePresence initial={false}>
            {vote !== undefined && (
              <motion.div {...collapse} className={s.clip}>
                {sent.includes(article.id) ? <p className={s.thanks} role="status"><Check size={iconSize.sm} aria-hidden="true" />Added to the feedback inbox.</p> : (
                  <form className={s.comment} onSubmit={(e) => {
                    e.preventDefault()
                    if (!comment.trim()) return
                    onComment(article.id, vote, comment.trim())
                    setSent([...sent, article.id])
                    setComment('')
                  }}>
                    <Textarea label={vote ? 'What helped? (optional)' : 'What was missing? (optional)'} rows={3} value={comment} onChange={(e) => setComment(e.target.value)} />
                    <Button type="submit" variant="secondary" disabled={!comment.trim()}>Send comment</Button>
                  </form>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.article>
    )
  }

  return (
    <div className={s.site}>
      <form className={s.hero} onSubmit={report} onKeyDown={step} role="search">
        <h2>How can we help?</h2>
        <SearchField label={`Search ${brand} help`} placeholder="Try “invoice” or “slack”" value={query} onValueChange={setQuery} resultCount={needle ? hits.length : undefined} />
      </form>
      {needle ? (
        hits.length ? list(hits) : (
          <EmptyState size="compact" icon={<SearchX size={iconSize.lg} />} title={`Nothing found for “${query.trim()}”`}
            description={reported.includes(needle) ? 'Added to searches with no results.' : 'Press Enter to tell the team this is missing.'}
            action={reported.includes(needle) ? undefined : <Button variant="secondary" onClick={(e) => report(e)}>Report as missing</Button>} />
        )
      ) : (
        <>
          <ul className={s.topics}>
            {collections.map((c) => {
              const inside = published.filter((a) => a.collection === c.id)
              return (
                <li key={c.id}>
                  {/* reuse-ok: a topic link that searches nothing, it opens the first article of the collection */}
                  <button type="button" className={s.topic} disabled={!inside.length} onClick={() => setOpenId(inside[0].id)}>
                    <span className={s.rowTitle}>{c.name}</span>
                    <span className={s.rowMeta}>{c.description}</span>
                    <span className={s.rowMeta}>{inside.length} {inside.length === 1 ? 'article' : 'articles'}</span>
                  </button>
                </li>
              )
            })}
          </ul>
          <section className={s.group}>
            <h3 className={s.heading}>Most read</h3>
            {list([...published].sort((a, b) => totalViews(b) - totalViews(a)).slice(0, 4))}
          </section>
        </>
      )}
    </div>
  )
}

export type InsightsProps = {
  figures: HelpFigures
  searches: HelpSearch[]
  misses: HelpMiss[]
  articles: HelpArticle[]
  onOpen: (id: string) => void
  onDraft: (query: string) => void
}

/** What readers search for, and what they could not find. */
export function Insights({ figures, searches, misses, articles, onOpen, onDraft }: InsightsProps) {
  const [range, setRange] = useState<HelpRange>('30')
  const now = figures[range]
  const factor = now.searches / (figures['30'].searches || 1)
  const top = Math.max(1, ...searches.map((q) => q.count))
  return (
    <div className={s.page}>
      <div className={s.toolbar}>
        <SegmentedControl label="Period" value={range} onValueChange={(v) => setRange(v as HelpRange)}
          options={[{ value: '7', label: '7 days' }, { value: '30', label: '30 days' }, { value: '90', label: '90 days' }]} />
      </div>
      <dl className={s.figures}>
        <div><dt>Searches</dt><dd><AnimatedCounter value={now.searches} /></dd></div>
        <div><dt>Opened a result</dt><dd><AnimatedCounter value={now.opened} suffix="%" /></dd></div>
        <div><dt>Found nothing</dt><dd><AnimatedCounter value={now.missed} decimals={1} suffix="%" /></dd></div>
      </dl>
      <div className={s.split}>
        <section className={s.group} aria-labelledby="help-missed">
          <header className={s.groupHead}><div><h2 id="help-missed">Searches with no results</h2><p>Draft an article to answer them.</p></div></header>
          {!misses.length ? <p className={s.quiet}>Every search found something.</p> : (
            <ul className={s.lines}>
              {misses.map((m) => (
                <li key={m.query}>
                  <span className={s.rowText}>
                    <span className={s.rowTitle}>{m.query}</span>
                    <span className={s.rowMeta}>{count(Math.round(m.count * factor) || 1)} searches, last {m.last}</span>
                  </span>
                  <Button variant="secondary" size="sm" onClick={() => onDraft(m.query)}>
                    <PenLine size={iconSize.sm} aria-hidden="true" />{m.draftId ? 'Open draft' : 'Draft article'}<span className={s.srOnly}> for {m.query}</span>
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className={s.group} aria-labelledby="help-top">
          <header className={s.groupHead}><div><h2 id="help-top">Top searches</h2><p>Share of searches that opened a result.</p></div></header>
          <ul className={s.lines}>
            {searches.map((q) => {
              const article = articles.find((a) => a.id === q.articleId)
              return (
                <li key={q.query}>
                  <span className={s.rowText}>
                    <span className={s.rowTitle}>{q.query}</span>
                    {article && (
                      /* reuse-ok: an inline text link to the article a search lands on */
                      <button type="button" className={s.link} onClick={() => onOpen(article.id)}>{article.title}</button>
                    )}
                  </span>
                  <span className={s.volume}>
                    <span className={s.bar} aria-hidden="true"><span style={{ transform: `scaleX(${q.count / top})` }} /></span>
                    <span>{count(Math.round(q.count * factor))} searches</span>
                  </span>
                  <span className={s.share} data-low={q.opened < 60 || undefined}>{q.opened}%{q.opened < 60 && <span className={s.srOnly}> low</span>}</span>
                </li>
              )
            })}
          </ul>
        </section>
      </div>
    </div>
  )
}

export type FeedbackInboxProps = {
  feedback: HelpFeedback[]
  articles: HelpArticle[]
  onOpen: (id: string) => void
  onResolve: (id: string, resolved: boolean) => void
}

/** Reader comments waiting for an answer. */
export function FeedbackInbox({ feedback, articles, onOpen, onResolve }: FeedbackInboxProps) {
  const [view, setView] = useState('open')
  const open = feedback.filter((f) => !f.resolved)
  const shown = view === 'open' ? open : feedback.filter((f) => f.resolved)
  return (
    <div className={`${s.page} ${s.narrow}`}>
      <div className={s.toolbar}>
        <SegmentedControl label="Inbox" value={view} onValueChange={setView}
          options={[{ value: 'open', label: `Open (${open.length})` }, { value: 'done', label: `Resolved (${feedback.length - open.length})` }]} />
      </div>
      {!shown.length && (
        <EmptyState tone={view === 'open' ? 'success' : 'neutral'} icon={<Inbox size={iconSize.lg} />}
          title={view === 'open' ? 'Inbox is clear' : 'Nothing resolved yet'}
          description={view === 'open' ? 'New reader comments show up here.' : 'Comments you resolve move here.'} />
      )}
      <ul className={s.inbox}>
        <AnimatePresence initial={false}>
          {shown.map((f) => {
            const article = articles.find((a) => a.id === f.articleId)
            return (
              <motion.li key={f.id} {...collapse} className={s.clip}>
                <div className={s.note}>
                  <Avatar name={f.reader} src={v2Avatar(f.reader)} size="sm" />
                  <div className={s.noteText}>
                    <p className={s.noteHead}>
                      <span className={s.rowTitle}>{f.reader}</span>
                      <Badge tone={f.helpful ? 'success' : 'warning'} icon={f.helpful ? <ThumbsUp size={iconSize.xs} /> : <ThumbsDown size={iconSize.xs} />}>{f.helpful ? 'Helpful' : 'Not helpful'}</Badge>
                      <span className={s.rowMeta}>{f.date}</span>
                    </p>
                    <p className={s.noteBody}>{f.comment}</p>
                    <div className={s.actions}>
                      <Button variant="secondary" size="sm" onClick={() => onResolve(f.id, !f.resolved)}>{f.resolved ? 'Reopen' : 'Resolve'}<span className={s.srOnly}> comment from {f.reader}</span></Button>
                      {article && (
                        /* reuse-ok: an inline text link to the article the comment is on */
                        <button type="button" className={s.link} onClick={() => onOpen(article.id)}>{article.title}</button>
                      )}
                    </div>
                  </div>
                </div>
              </motion.li>
            )
          })}
        </AnimatePresence>
      </ul>
    </div>
  )
}
