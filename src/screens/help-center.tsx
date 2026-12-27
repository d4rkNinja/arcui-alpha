'use client'
import { AnimatePresence, LayoutGroup, Reorder, motion } from 'motion/react'
import { Archive, ArrowLeft, BookOpen, Brush, ChevronDown, Link2, Plus, ScanLine, Search, ShieldCheck, Truck, Wrench, type LucideIcon } from 'lucide-react'
import { useId, useMemo, useState, type KeyboardEvent } from 'react'
import { Button } from '../components/actions/button/button'
import { InlineCounter } from '../components/kit/kit'
import { transitions } from '../design-system/motion/presets'
import { duration, easing } from '../design-system/tokens/tokens'
import { useReducedMotion } from '../hooks/use-reduced-motion'
import { useTimeout } from '../hooks/use-timers'
import { v2Avatar } from '../utilities/arc/v2-avatars'
import { cx } from '../utilities/cx'
import { sampleArticles, sampleCategories, sampleFeedback, sampleMissed, sampleSearches, searchArticles, type HelpArticle, type HelpCategory, type HelpFeedbackItem, type HelpMissedSearch, type HelpSearchQuery, type HelpSection, type HelpStatus } from './help-center-data'
import styles from './help-center.module.css'

export type { HelpArticle, HelpCategory, HelpFeedbackItem, HelpMissedSearch, HelpSearchQuery, HelpSection, HelpStatus } from './help-center-data'
export type HelpPage = 'articles' | 'site' | 'insights' | 'feedback'

export interface HelpCenterProps {
  /** Articles in handbook order inside each collection. */
  articles?: HelpArticle[]
  /** Collections with id, name, description and an icon key. */
  categories?: HelpCategory[]
  /** Name of the archive, shown in the side rail and the accessible name. */
  brand?: string
  /** Heading above the big search on the reader site. */
  heading?: string
  /** Quick searches beside the reader site search. */
  suggestions?: string[]
  /** Selects this article on mount, for deep links. */
  defaultArticleId?: string
  /** The page that opens first. */
  defaultPage?: HelpPage
  /** Ranks results for the article table and the reader site. */
  search?: (query: string, articles: HelpArticle[]) => HelpArticle[]
  /** Most frequent lookups, shown on the lookups page. */
  searches?: HelpSearchQuery[]
  /** Lookups that found nothing. Start a page turns one into a new draft. */
  missedSearches?: HelpMissedSearch[]
  /** Reader notes with the article, vote, name, organisation and date. */
  feedback?: HelpFeedbackItem[]
  /** The person signed in. */
  viewer?: { name: string; email?: string }
  /** Base URL for copied article links. */
  siteUrl?: string
  /** Share of articles rechecked in the current cycle, as a percentage. Drawn as a track under the article table. */
  reviewProgress?: number
  /** Called when an article is selected or opened on the reader site. */
  onArticleOpen?: (article: HelpArticle) => void
  /** Called with the whole article after an edit, a move or going live. */
  onArticleChange?: (article: HelpArticle) => void
  /** Called when the order inside a collection changes. */
  onReorder?: (categoryId: string, articleIds: string[]) => void
  /** Records a vote and the optional comment from the reader site. */
  onFeedback?: (articleId: string, helpful: boolean, comment?: string) => void | Promise<void>
  /** Opens your contact channel from the reader site. */
  onContact?: () => void | Promise<void>
  /** Extra class on the root. */
  className?: string
}

const catIcons: Record<HelpCategory['icon'], LucideIcon> = { start: Truck, billing: Archive, team: Brush, integrations: ScanLine, security: ShieldCheck, troubleshooting: Wrench }
const cap = (s: string) => s[0].toUpperCase() + s.slice(1)
const statusLabel: Record<HelpStatus, string> = { published: 'Live', draft: 'Draft', review: 'To check' }
const statusClass: Record<HelpStatus, string> = { published: styles.badgePublished, draft: '', review: styles.badgeReview }

const toText = (sections: HelpSection[]) => sections.map((s) => [`## ${s.heading}`, ...(s.paragraphs ?? []), ...(s.steps ?? []).map((t, i) => `${i + 1}. ${t}`)].join('\n')).join('\n\n')
function fromText(text: string): HelpSection[] {
  const out: HelpSection[] = []
  for (const raw of text.split('\n')) {
    const line = raw.trim()
    if (!line) continue
    if (line.startsWith('## ')) { out.push({ heading: line.slice(3).trim() }); continue }
    if (!out.length) out.push({ heading: 'Overview' })
    const last = out[out.length - 1]
    const step = line.match(/^\d+\.\s+(.*)$/)
    if (step) last.steps = [...(last.steps ?? []), step[1]]
    else last.paragraphs = [...(last.paragraphs ?? []), line]
  }
  return out
}
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-')

/** A restoration handbook for a film archive. A left rail holds the pages and the collections. The library page is a ruled table of articles with status, revision and reads columns, a recheck track under it and an inspector on the right that reads, edits and publishes the selected article. Other pages are the public reading room, lookups and reader notes. */
export function HelpCenter({
  articles: articlesProp = sampleArticles,
  categories = sampleCategories,
  brand = 'Halden Annex',
  heading = 'What are you trying to restore?',
  suggestions = ['nitrate', 'splice', 'humidity'],
  defaultArticleId = 'a16',
  defaultPage = 'articles',
  search = searchArticles,
  searches = sampleSearches,
  missedSearches = sampleMissed,
  feedback = sampleFeedback,
  viewer = { name: 'Tobias Quarrie', email: 'tobias@halden-annex.example' },
  siteUrl = 'https://handbook.halden-annex.example/articles',
  reviewProgress = 58,
  onArticleOpen,
  onArticleChange,
  onReorder,
  onFeedback,
  onContact,
  className,
}: HelpCenterProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const later = useTimeout()
  const [articles, setArticles] = useState(articlesProp)
  const [synced, setSynced] = useState(articlesProp)
  if (synced !== articlesProp) { setSynced(articlesProp); setArticles(articlesProp) }
  const [page, setPage] = useState<HelpPage>(defaultPage)
  const [selectedId, setSelectedId] = useState(defaultArticleId)
  const [scope, setScope] = useState<string>(() => articlesProp.find((a) => a.id === defaultArticleId)?.categoryId ?? 'all')
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | HelpStatus>('all')
  const [pane, setPane] = useState<'list' | 'reader'>('reader')
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState({ title: '', summary: '', body: '' })
  const [detailsOpen, setDetailsOpen] = useState(false)
  const [announce, setAnnounce] = useState('')
  const [copied, setCopied] = useState(false)
  const [siteQuery, setSiteQuery] = useState('')
  const [siteTopic, setSiteTopic] = useState<string | null>(null)
  const [siteArticle, setSiteArticle] = useState<string | null>(null)
  const [vote, setVote] = useState<'none' | 'yes' | 'no' | 'sent'>('none')
  const [voteComment, setVoteComment] = useState('')
  const [contactState, setContactState] = useState<'idle' | 'sent'>('idle')
  const [missed, setMissed] = useState(missedSearches)
  const [items, setItems] = useState(feedback)
  const [fbFilter, setFbFilter] = useState<'all' | 'open' | 'resolved'>('all')

  const selected = articles.find((a) => a.id === selectedId) ?? articles[0]
  const category = (id: string) => categories.find((c) => c.id === id)
  const reorderable = scope !== 'all' && !query && statusFilter === 'all'

  const filtered = useMemo(() => {
    const base = articles.filter((a) => (scope === 'all' || a.categoryId === scope) && (statusFilter === 'all' || a.status === statusFilter))
    return query.trim() ? search(query, base) : base
  }, [articles, scope, statusFilter, query, search])
  const groups = categories.map((c) => ({ c, list: filtered.filter((a) => a.categoryId === c.id) })).filter((g) => g.list.length)
  const flat = groups.flatMap((g) => g.list)

  const change = (id: string, patch: Partial<HelpArticle>) => {
    const next = articles.map((a) => (a.id === id ? { ...a, ...patch } : a))
    setArticles(next)
    const updated = next.find((a) => a.id === id)
    if (updated) onArticleChange?.(updated)
  }
  const pick = (id: string, open = false) => {
    setSelectedId(id); setEditing(false)
    const a = articles.find((x) => x.id === id)
    if (a) onArticleOpen?.(a)
    if (open) setPane('reader')
  }
  const reorderIn = (categoryId: string, ordered: HelpArticle[]) => {
    const queue = [...ordered]
    setArticles(articles.map((a) => (a.categoryId === categoryId ? queue.shift() ?? a : a)))
    onReorder?.(categoryId, ordered.map((a) => a.id))
  }
  const moveSel = (dir: -1 | 1) => {
    if (!selected) return
    const list = articles.filter((a) => a.categoryId === selected.categoryId)
    const i = list.findIndex((a) => a.id === selected.id)
    const j = i + dir
    if (j < 0 || j >= list.length) return
    const next = [...list]
    ;[next[i], next[j]] = [next[j], next[i]]
    reorderIn(selected.categoryId, next)
    setAnnounce(`${selected.title} moved ${dir < 0 ? 'up' : 'down'}.`)
  }
  const onListKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!flat.length) return
    const i = Math.max(0, flat.findIndex((a) => a.id === selectedId))
    if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); moveSel(e.key === 'ArrowUp' ? -1 : 1); return }
    const go = (n: number) => { e.preventDefault(); pick(flat[Math.max(0, Math.min(flat.length - 1, n))].id) }
    if (e.key === 'ArrowDown') go(i + 1)
    else if (e.key === 'ArrowUp') go(i - 1)
    else if (e.key === 'Home') go(0)
    else if (e.key === 'End') go(flat.length - 1)
    else if (e.key === 'Enter' || e.key === 'ArrowRight') { e.preventDefault(); setPane('reader'); later(() => document.getElementById(`${uid}-reader`)?.focus(), 0) }
    else if (e.key === 'Escape') setQuery('')
  }
  const newArticle = () => {
    const id = `${uid}-n${articles.length}`
    const catId = scope !== 'all' ? scope : categories[0]?.id ?? ''
    const a: HelpArticle = { id, title: 'Untitled article', categoryId: catId, summary: '', updated: 'Today', minutes: 1, sections: [], status: 'draft', views: 0, votes: 0, author: viewer.name, visibility: 'public' }
    setArticles([a, ...articles]); setSelectedId(id); setPage('articles'); setPane('reader')
    setDraft({ title: a.title, summary: '', body: '' }); setEditing(true)
    setAnnounce('New draft created.')
  }
  const startEdit = () => { if (!selected) return; setDraft({ title: selected.title, summary: selected.summary, body: toText(selected.sections) }); setEditing(true) }
  const saveEdit = () => {
    if (!selected) return
    const sections = fromText(draft.body)
    change(selected.id, { title: draft.title.trim() || selected.title, summary: draft.summary, sections, updated: 'Today', minutes: Math.max(1, Math.round(draft.body.split(/\s+/).length / 200)) })
    setEditing(false); setAnnounce('Article saved.')
  }
  const togglePublish = () => {
    if (!selected) return
    const status: HelpStatus = selected.status === 'published' ? 'draft' : 'published'
    change(selected.id, { status })
    setAnnounce(`${selected.title} ${status === 'published' ? 'is now live' : 'taken offline'}.`)
  }
  const copyLink = async (a: HelpArticle) => {
    try { await navigator.clipboard.writeText(`${siteUrl}/${slug(a.title)}`); setCopied(true); setAnnounce('Link copied.') } catch { setAnnounce('Could not copy the link.') }
    later(() => setCopied(false), 1800)
  }
  const goPage = (p: HelpPage, sc?: string) => {
    setPage(p)
    if (sc !== undefined) { setScope(sc); setPane('list'); setQuery(''); setStatusFilter('all'); const first = articles.find((a) => sc === 'all' || a.categoryId === sc); if (first) setSelectedId(first.id) }
  }
  const reviewCount = articles.filter((a) => a.status === 'review').length
  const unresolved = items.filter((f) => !f.resolved).length
  const fade = reduced ? transitions.instant : { duration: duration.standard, ease: easing.enter }
  const slide = reduced ? transitions.instant : transitions.collapse
  const siteList = useMemo(() => {
    const live = articles.filter((a) => a.status === 'published')
    if (siteQuery.trim()) return search(siteQuery, live)
    return siteTopic ? live.filter((a) => a.categoryId === siteTopic) : []
  }, [articles, siteQuery, siteTopic, search])
  const open = (id: string) => { setSiteArticle(id); setVote('none'); setVoteComment(''); const a = articles.find((x) => x.id === id); if (a) onArticleOpen?.(a) }

  const renderDoc = (a: HelpArticle, h2Ids = true) => (
    <div className={styles.doc}>
      <h2 className={styles.docTitle} id={`${uid}-reader`} tabIndex={-1}>{a.title}</h2>
      <p className={styles.byline}>
        <span className={styles.byAuthor}><img src={v2Avatar(a.author)} alt="" />Written by {a.author}</span>
        <span>Revised {a.updated}</span><span>Takes about {a.minutes} min</span>
      </p>
      {a.summary && <p className={styles.summary}>{a.summary}</p>}
      {a.sections.map((s) => (
        <section key={s.heading}>
          <h3 className={styles.h2} id={h2Ids ? `${uid}-${slug(s.heading)}` : undefined}>{s.heading}</h3>
          {s.paragraphs?.map((p, i) => <p key={i} className={styles.p}>{p}</p>)}
          {s.steps && <ol className={styles.steps}>{s.steps.map((t, i) => <li key={i}>{t}</li>)}</ol>}
        </section>
      ))}
      {!a.sections.length && <p className={styles.muted}>This article has no content yet.</p>}
    </div>
  )

  const optionBody = (a: HelpArticle) => (
    <>
      <span className={styles.optTitle}>{a.title}</span>
      <span className={cx(styles.optStatus, a.status === 'review' && styles.optReview, a.status === 'published' && styles.optLive)}>{statusLabel[a.status]}</span>
      <span className={styles.optCell}>{a.updated}</span>
      <span className={styles.optCell}>{a.views}</span>
    </>
  )

  const articlesPage = (
    <div className={styles.articlesBox}>
      <div className={styles.articles} data-pane={pane}>
        <div className={styles.listPane}>
          <div className={styles.listTools}>
            <label className={styles.search}><Search size={14} aria-hidden /><input id={`${uid}-search`} type="search" aria-label="Search articles" placeholder="Find an article" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') setQuery('') }} /></label>
            <LayoutGroup id={`${uid}-st`}>
              <div className={styles.seg} role="group" aria-label="Status">
                {(['all', 'published', 'draft', 'review'] as const).map((s) => (
                  <button key={s} type="button" aria-pressed={statusFilter === s} className={cx(styles.segBtn, statusFilter === s && styles.segOn)} onClick={() => setStatusFilter(s)}>
                    {statusFilter === s && <motion.span layoutId="seg" className={styles.segThumb} transition={reduced ? transitions.instant : transitions.morph} />}
                    <span className={styles.segLabel}>{s === 'all' ? 'All' : statusLabel[s]}</span>
                  </button>
                ))}
              </div>
            </LayoutGroup>
          </div>
          <div className={styles.colHead} aria-hidden><span>Title</span><span>Status</span><span className={styles.optCell}>Revised</span><span className={styles.optCell}>Reads</span></div>
          <div className={styles.listScroll} role="listbox" aria-label="Articles" tabIndex={0} aria-activedescendant={flat.some((a) => a.id === selectedId) ? `${uid}-opt-${selectedId}` : undefined} onKeyDown={onListKey}>
            {groups.map(({ c, list }) => (
              <div key={c.id} role="group" aria-label={c.name}>
                <p className={styles.groupTitle} aria-hidden>{c.name}<span className={styles.groupCount}>{list.length}</span></p>
                {reorderable ? (
                  <Reorder.Group axis="y" values={list} onReorder={(o) => reorderIn(c.id, o)} as="div" className={styles.group}>
                    {list.map((a) => <Reorder.Item key={a.id} value={a} as="div" id={`${uid}-opt-${a.id}`} role="option" aria-selected={a.id === selectedId} className={cx(styles.option, a.id === selectedId && styles.optionOn)} onClick={() => pick(a.id, true)}>{optionBody(a)}</Reorder.Item>)}
                  </Reorder.Group>
                ) : (
                  <div className={styles.group}>{list.map((a) => <div key={a.id} id={`${uid}-opt-${a.id}`} role="option" aria-selected={a.id === selectedId} className={cx(styles.option, a.id === selectedId && styles.optionOn)} onClick={() => pick(a.id, true)}>{optionBody(a)}</div>)}</div>
                )}
              </div>
            ))}
            {!flat.length && <p className={styles.empty}>No articles match.</p>}
          </div>
          <div className={styles.recheck}>
            <span className={styles.recheckLabel}>Recheck cycle</span>
            <div className={styles.meter} role="progressbar" aria-label="Recheck cycle" aria-valuemin={0} aria-valuemax={100} aria-valuenow={reviewProgress}><motion.div className={styles.meterFill} initial={reduced ? false : { scaleX: 0 }} animate={{ scaleX: reviewProgress / 100 }} transition={reduced ? transitions.instant : transitions.spring} /></div>
            <span className={styles.recheckNote}>{reviewProgress}% done, {reviewCount} waiting</span>
            <button type="button" className={styles.mini} onClick={() => { goPage('articles', 'all'); setStatusFilter('review') }}>Show them</button>
          </div>
        </div>
        <div className={styles.reader}>
          {selected ? (
            <>
              <div className={styles.bar}>
                <button type="button" className={styles.back} aria-label="Back to articles" onClick={() => setPane('list')}><ArrowLeft size={16} aria-hidden /></button>
                <span className={styles.crumb}>{(() => { const Ic = catIcons[category(selected.categoryId)?.icon ?? 'start']; return <Ic size={14} aria-hidden /> })()}{category(selected.categoryId)?.name}</span>
                <span className={cx(styles.badge, statusClass[selected.status])}>{statusLabel[selected.status]}</span>
                <span className={styles.spacer} />
                <Button iconOnly size="sm" variant="ghost" aria-label={copied ? 'Link copied' : 'Copy link'} onClick={() => copyLink(selected)}><Link2 size={14} aria-hidden /></Button>
                {editing ? <Button size="sm" onClick={saveEdit}>Done</Button> : <Button size="sm" variant="ghost" onClick={startEdit}>Edit</Button>}
                <Button size="sm" variant="ghost" onClick={() => { setSiteArticle(selected.id); setVote('none'); setPage('site') }}>Preview</Button>
                <Button size="sm" variant="ghost" className={styles.publish} onClick={togglePublish}>{selected.status === 'published' ? 'Take offline' : 'Go live'}</Button>
                <Button size="sm" variant="ghost" aria-expanded={detailsOpen} aria-controls={`${uid}-details`} onClick={() => setDetailsOpen((v) => !v)}>Details<motion.span style={{ display: 'inline-flex' }} animate={{ rotate: detailsOpen ? 180 : 0 }} transition={fade}><ChevronDown size={14} aria-hidden /></motion.span></Button>
              </div>
              <div className={styles.readerScroll}>
                <AnimatePresence initial={false}>
                  {detailsOpen && !editing && (
                    <motion.div key="details" id={`${uid}-details`} className={styles.detailsWrap} initial={reduced ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={slide}>
                      <div className={styles.details}>
                        <div className={styles.outline}>
                          <p className={styles.muted}>Headings</p>
                          {selected.sections.map((s) => <button key={s.heading} type="button" className={styles.outlineBtn} onClick={() => document.getElementById(`${uid}-${slug(s.heading)}`)?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' })}>{s.heading}</button>)}
                          {!selected.sections.length && <p className={styles.muted}>No headings yet.</p>}
                        </div>
                        <div className={styles.facts}>
                          <div>Reads in 30 days: <InlineCounter value={selected.views} /></div>
                          <div>Helpful votes: <InlineCounter value={selected.votes} /></div>
                          <label>Collection<select className={styles.field} value={selected.categoryId} onChange={(e) => change(selected.id, { categoryId: e.target.value })}>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
                          <label>Visibility<select className={styles.field} value={selected.visibility} onChange={(e) => change(selected.id, { visibility: e.target.value as HelpArticle['visibility'] })}><option value="public">Public</option><option value="internal">Internal</option></select></label>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div key={`${selected.id}-${editing}`} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={fade}>
                    {editing ? (
                      <div className={styles.doc}>
                        <input className={styles.titleInput} aria-label="Title" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} onKeyDown={(e) => { if (e.key === 'Escape') setEditing(false) }} autoFocus />
                        <input className={cx(styles.field, styles.summaryField)} aria-label="Summary" placeholder="Summary" value={draft.summary} onChange={(e) => setDraft({ ...draft, summary: e.target.value })} />
                        <textarea className={styles.editor} aria-label="Article body" placeholder={'## Heading\nA paragraph.\n1. A step'} value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} onKeyDown={(e) => { if (e.key === 'Escape') setEditing(false) }} />
                      </div>
                    ) : renderDoc(selected)}
                  </motion.div>
                </AnimatePresence>
              </div>
            </>
          ) : <p className={styles.empty}>No article selected.</p>}
        </div>
      </div>
    </div>
  )

  const shownSite = siteArticle ? articles.find((a) => a.id === siteArticle) : null
  const sendVote = async (helpful: boolean, comment?: string) => { await onFeedback?.(shownSite?.id ?? '', helpful, comment); setVote('sent'); setAnnounce('Thanks for the feedback.') }
  const sitePage = (
    <div className={styles.pageScroll}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={shownSite?.id ?? 'home'} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={fade}>
          {shownSite ? (
            <div>
              <Button size="sm" variant="ghost" onClick={() => setSiteArticle(null)}><ArrowLeft size={14} aria-hidden />All articles</Button>
              {renderDoc(shownSite, false)}
              <div className={styles.doc}>
                <div className={styles.vote} role="group" aria-label="Was this helpful?">
                  {vote === 'sent' ? <span role="status">Thanks for the feedback.</span> : (
                    <>
                      <span>Was this helpful?</span>
                      <Button size="sm" variant="secondary" aria-pressed={vote === 'yes'} onClick={() => sendVote(true)}>Yes</Button>
                      <Button size="sm" variant="secondary" aria-pressed={vote === 'no'} onClick={() => setVote('no')}>No</Button>
                    </>
                  )}
                </div>
                {vote === 'no' && (
                  <form className={styles.voteForm} onSubmit={(e) => { e.preventDefault(); sendVote(false, voteComment.trim() || undefined) }}>
                    <textarea className={styles.field} aria-label="What was missing?" placeholder="What was missing?" value={voteComment} onChange={(e) => setVoteComment(e.target.value)} />
                    <div><Button size="sm" type="submit">Send</Button></div>
                  </form>
                )}
              </div>
            </div>
          ) : (
            <div className={styles.siteGrid}>
              <div className={styles.hero}>
                <h2 className={styles.heroTitle}>{heading}</h2>
                <label className={styles.bigSearch}><Search size={16} aria-hidden /><input role="combobox" aria-expanded={!!siteQuery} aria-controls={`${uid}-results`} aria-label="Search the handbook" placeholder="Search for answers" value={siteQuery} onChange={(e) => { setSiteQuery(e.target.value); setSiteTopic(null) }} onKeyDown={(e) => { if (e.key === 'Escape') setSiteQuery('') }} /></label>
                <div className={styles.chips} role="group" aria-label="Quick searches">{suggestions.map((s) => <button key={s} type="button" className={styles.chip} onClick={() => { setSiteQuery(s); setSiteTopic(null) }}>{s}</button>)}</div>
                <div className={styles.contact}>
                  <span className={styles.muted}>Need a person?</span>
                  <Button variant="secondary" size="sm" onClick={async () => { await onContact?.(); setContactState('sent') }}>{contactState === 'sent' ? 'Message sent' : 'Ask the duty archivist'}</Button>
                </div>
              </div>
              <div className={styles.siteMain}>
                <ul id={`${uid}-results`} className={styles.results} aria-label="Results">
                  {siteList.map((a) => <li key={a.id}><button type="button" className={styles.resultBtn} onClick={() => open(a.id)}><span className={styles.optTitle}>{a.title}</span><span className={styles.optMeta}>{a.summary}</span></button></li>)}
                </ul>
                <p className={styles.live} role="status" aria-live="polite">{siteQuery || siteTopic ? `${siteList.length} results` : ''}</p>
                {siteQuery && !siteList.length && <p className={styles.empty}>No results for “{siteQuery}”.</p>}
                {!siteQuery && !siteTopic && (
                  <ul className={styles.topics}>
                    {categories.map((c) => { const Ic = catIcons[c.icon]; return <li key={c.id}><button type="button" className={styles.topic} onClick={() => setSiteTopic(c.id)}><Ic size={16} aria-hidden /><span className={styles.topicName}>{c.name}</span><span className={styles.topicDesc}>{c.description}</span></button></li> })}
                  </ul>
                )}
                {siteTopic && <div><Button size="sm" variant="ghost" onClick={() => setSiteTopic(null)}>All topics</Button></div>}
              </div>
            </div>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  )

  const missedTotal = missed.reduce((n, s) => n + s.count, 0)
  const totalSearches = searches.reduce((n, s) => n + s.count, 0) + missedTotal
  const found = Math.round((1 - missedTotal / Math.max(1, totalSearches)) * 100)
  const helpfulPct = Math.round((items.filter((f) => f.helpful).length / Math.max(1, items.length)) * 100)
  const insightsPage = (
    <div className={styles.pageScroll}>
      <dl className={styles.stats}>
        {[{ l: 'Lookups', v: totalSearches, s: '' }, { l: 'Led to an article', v: found, s: '%' }, { l: 'Marked helpful', v: helpfulPct, s: '%' }, { l: 'Articles live', v: articles.filter((a) => a.status === 'published').length, s: '' }].map((x) => (
          <div key={x.l} className={styles.stat}><dt className={styles.statLabel}>{x.l}</dt><dd className={styles.statValue}><InlineCounter value={x.v} suffix={x.s} /></dd></div>
        ))}
      </dl>
      <div className={styles.twoCol}>
        <section>
          <h3 className={styles.tableTitle}>Lookups that came back empty</h3>
          <ul className={styles.plain}>
            <AnimatePresence initial={false}>
              {missed.map((m) => (
                <motion.li key={m.query} className={styles.rowWrap} initial={reduced ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={slide}>
                  <div className={styles.tableRow}><span>{m.query}</span><span className={styles.muted}>{m.count} times</span>
                    <button type="button" className={styles.mini} aria-label={`Start a page for ${m.query}`} onClick={() => { const id = `${uid}-d${articles.length}`; setArticles([{ id, title: cap(m.query), categoryId: categories[0]?.id ?? '', summary: '', updated: 'Today', minutes: 1, sections: [], status: 'draft', views: 0, votes: 0, author: viewer.name, visibility: 'public' }, ...articles]); setMissed(missed.filter((x) => x.query !== m.query)); setSelectedId(id); setAnnounce(`Draft created for ${m.query}.`) }}>Start a page</button>
                  </div>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
          {!missed.length && <p className={styles.empty}>Every lookup found something.</p>}
        </section>
        <section>
          <h3 className={styles.tableTitle}>Most frequent lookups</h3>
          <ul className={styles.plain}>
            {searches.map((s) => <li key={s.query} className={styles.tableRow}><span>{s.query}</span><span className={styles.muted}>{s.count} lookups, {Math.round(s.clickRate * 100)}% opened a result</span></li>)}
          </ul>
        </section>
      </div>
    </div>
  )

  const shownFeedback = items.filter((f) => fbFilter === 'all' || (fbFilter === 'open' ? !f.resolved : f.resolved))
  const fbLabel = { all: 'Everything', open: 'Unanswered', resolved: 'Answered' } as const
  const feedbackPage = (
    <div className={styles.pageScroll}>
      <div className={styles.filterRow} role="group" aria-label="Filter reader notes">
        {(['all', 'open', 'resolved'] as const).map((f) => <button key={f} type="button" aria-pressed={fbFilter === f} className={cx(styles.filterBtn, fbFilter === f && styles.filterOn)} onClick={() => setFbFilter(f)}>{fbLabel[f]}</button>)}
      </div>
      <ul className={styles.plain}>
        <AnimatePresence initial={false}>
          {shownFeedback.map((f) => (
            <motion.li key={f.id} className={styles.rowWrap} initial={reduced ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={slide}>
              <div className={styles.feedbackItem}>
                <span className={styles.fbWho}><span>{f.name}</span><span className={styles.muted}>{f.company}, {f.date}</span></span>
                <span className={styles.fbBody}>
                  <span>{f.comment}</span>
                  <span className={styles.muted}>{f.helpful ? 'Found it useful' : 'Did not help'} on {articles.find((a) => a.id === f.articleId)?.title}</span>
                </span>
                <button type="button" className={styles.mini} aria-pressed={!!f.resolved} onClick={() => setItems(items.map((x) => (x.id === f.id ? { ...x, resolved: !x.resolved } : x)))}>{f.resolved ? 'Reopen' : 'Mark answered'}</button>
              </div>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
      {!shownFeedback.length && <p className={styles.empty}>Nothing here.</p>}
    </div>
  )

  const titles: Record<HelpPage, string> = { articles: 'Library', site: 'Reading room', insights: 'Lookups', feedback: 'Reader notes' }
  const tabs: { id: HelpPage; label: string; count?: number }[] = [{ id: 'articles', label: 'Library', count: articles.length }, { id: 'site', label: 'Reading room' }, { id: 'insights', label: 'Lookups', count: missed.length }, { id: 'feedback', label: 'Reader notes', count: unresolved }]

  return (
    <div className={cx(styles.root, className)} data-house="" role="region" aria-label={`${brand} handbook`}>
      <aside className={styles.rail}>
        <span className={styles.brand}><BookOpen size={14} aria-hidden />{brand}</span>
        <nav className={styles.nav} aria-label="Handbook sections">
          {tabs.map((t) => (
            <button key={t.id} type="button" className={cx(styles.tab, page === t.id && styles.tabOn)} aria-current={page === t.id ? 'page' : undefined} onClick={() => { if (t.id === 'site') setSiteArticle(null); goPage(t.id, t.id === 'articles' ? 'all' : undefined) }}>
              {t.label}{t.count !== undefined && <span className={styles.count}>{t.count}</span>}
            </button>
          ))}
        </nav>
        {page === 'articles' && (
          <div className={styles.collections} role="group" aria-label="Collections">
            <button type="button" className={cx(styles.collection, scope === 'all' && styles.collectionOn)} aria-pressed={scope === 'all'} onClick={() => goPage('articles', 'all')}>Every collection<span className={styles.count}>{articles.length}</span></button>
            {categories.map((c) => { const Ic = catIcons[c.icon]; return <button key={c.id} type="button" className={cx(styles.collection, scope === c.id && styles.collectionOn)} aria-pressed={scope === c.id} onClick={() => goPage('articles', c.id)}><Ic size={14} aria-hidden /><span className={styles.collName}>{c.name}</span><span className={styles.count}>{articles.filter((a) => a.categoryId === c.id).length}</span></button> })}
          </div>
        )}
      </aside>
      <div className={styles.main}>
        <header className={styles.head}>
          <h1 className={styles.title}>{titles[page]}</h1>
          <Button size="sm" onClick={newArticle}><Plus size={14} aria-hidden />New article</Button>
        </header>
        <div className={styles.stage}>
          {page === 'articles' ? articlesPage : page === 'site' ? sitePage : page === 'insights' ? insightsPage : feedbackPage}
        </div>
      </div>
      <span className={styles.live} role="status" aria-live="polite">{announce}</span>
    </div>
  )
}
