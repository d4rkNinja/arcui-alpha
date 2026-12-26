'use client'
import { AnimatePresence, LayoutGroup, Reorder, motion } from 'motion/react'
import { ArrowLeft, BookOpen, CalendarCheck, CreditCard, Globe, Link2, MessageSquare, PanelRight, Plug, Plus, Rocket, Search, ShieldCheck, Users, Wrench, type LucideIcon } from 'lucide-react'
import { useId, useMemo, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Button } from '../components/actions/button/button'
import { InlineCounter } from '../components/kit/kit'
import { transitions } from '../design-system/motion/presets'
import { duration, easing } from '../design-system/tokens/tokens'
import { useReducedMotion } from '../hooks/use-reduced-motion'
import { useTimeout } from '../hooks/use-timers'
import { v2Avatar } from '../utilities/arc/v2-avatars'
import { cx } from '../utilities/cx'
import { sampleArticles, sampleCategories, sampleFeedback, sampleMissed, sampleSearches, searchArticles, type HelpArticle, type HelpCategory, type HelpFeedbackItem, type HelpMissedSearch, type HelpSearchQuery, type HelpSection, type HelpStatus } from './help-center-data'
import { PanelClose, SideAccount, SideBrand, SideItem, SideLabel, WorkspaceShell } from './crm-workspace-shell'
import styles from './help-center.module.css'

export type { HelpArticle, HelpCategory, HelpFeedbackItem, HelpMissedSearch, HelpSearchQuery, HelpSection, HelpStatus } from './help-center-data'
export type HelpPage = 'articles' | 'site' | 'insights' | 'feedback'

export interface HelpCenterProps {
  /** Articles in site order inside each collection. */
  articles?: HelpArticle[]
  /** Collections with id, name, description and an icon key. */
  categories?: HelpCategory[]
  /** Product name in the workspace switcher and on the help site. */
  brand?: string
  /** Heading above the big search on the help site. */
  heading?: string
  /** Quick searches under the help site search. */
  suggestions?: string[]
  /** Selects this article on mount, for deep links. */
  defaultArticleId?: string
  /** The page that opens first. */
  defaultPage?: HelpPage
  /** Ranks results for the article list and the help site. */
  search?: (query: string, articles: HelpArticle[]) => HelpArticle[]
  /** Top searches for Search insights. */
  searches?: HelpSearchQuery[]
  /** Searches that found nothing. Draft article turns one into a new draft. */
  missedSearches?: HelpMissedSearch[]
  /** Reader comments with the article, vote, name, company and date. */
  feedback?: HelpFeedbackItem[]
  /** The person signed in. */
  viewer?: { name: string; email?: string }
  /** Base URL for copied article links. */
  siteUrl?: string
  /** Quarterly review progress as a percentage. */
  reviewProgress?: number
  /** Called when an article is selected or opened on the help site. */
  onArticleOpen?: (article: HelpArticle) => void
  /** Called with the whole article after an edit, a move or publishing. */
  onArticleChange?: (article: HelpArticle) => void
  /** Called when the order inside a collection changes. */
  onReorder?: (categoryId: string, articleIds: string[]) => void
  /** Records a vote and the optional comment from the help site. */
  onFeedback?: (articleId: string, helpful: boolean, comment?: string) => void | Promise<void>
  /** Opens your support channel from the help site. */
  onContact?: () => void | Promise<void>
  /** Extra class on the root. */
  className?: string
}

const catIcons: Record<HelpCategory['icon'], LucideIcon> = { start: Rocket, billing: CreditCard, team: Users, integrations: Plug, security: ShieldCheck, troubleshooting: Wrench }
const cap = (s: string) => s[0].toUpperCase() + s.slice(1)
const statusLabel: Record<HelpStatus, string> = { published: 'Published', draft: 'Draft', review: 'In review' }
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

/** An article library with search, status filters, reordering, an inline editor and publishing, plus a help site preview, search insights and reader feedback. */
export function HelpCenter({
  articles: articlesProp = sampleArticles,
  categories = sampleCategories,
  brand = 'Fernway',
  heading = 'How can we help?',
  suggestions = ['invoice', 'single sign-on', 'slack'],
  defaultArticleId = 'a16',
  defaultPage = 'articles',
  search = searchArticles,
  searches = sampleSearches,
  missedSearches = sampleMissed,
  feedback = sampleFeedback,
  viewer = { name: 'Jordan Reyes', email: 'jordan@fernway.app' },
  siteUrl = 'https://help.fernway.app/articles',
  reviewProgress = 69,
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
  const [panelOpen, setPanelOpen] = useState(false)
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
    setAnnounce(`${selected.title} ${status === 'published' ? 'published' : 'unpublished'}.`)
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

  const sidebar = (collapse: ReactNode) => (
    <>
      <SideBrand name={`${brand} Help`} mark={<BookOpen size={14} />} collapse={collapse} />
      <SideItem icon={BookOpen} label="Articles" count={articles.length} active={page === 'articles' && scope === 'all'} onClick={() => goPage('articles', 'all')} />
      <SideItem icon={Globe} label="Help site" active={page === 'site'} onClick={() => { setSiteArticle(null); goPage('site') }} />
      <SideItem icon={Search} label="Search insights" count={missed.length} active={page === 'insights'} onClick={() => goPage('insights')} />
      <SideItem icon={MessageSquare} label="Feedback" count={unresolved} active={page === 'feedback'} onClick={() => goPage('feedback')} />
      <SideLabel>Collections</SideLabel>
      {categories.map((c) => <SideItem key={c.id} icon={catIcons[c.icon]} label={c.name} count={articles.filter((a) => a.categoryId === c.id).length} active={page === 'articles' && scope === c.id} onClick={() => goPage('articles', c.id)} />)}
      <div className={styles.sidebarReview}>
        <div className={styles.reviewTop}><span>Quarterly review</span><span>{reviewProgress}%</span></div>
        <div className={styles.meter} role="progressbar" aria-label="Quarterly review" aria-valuemin={0} aria-valuemax={100} aria-valuenow={reviewProgress}><motion.div className={styles.meterFill} initial={reduced ? false : { scaleX: 0 }} animate={{ scaleX: reviewProgress / 100 }} transition={reduced ? transitions.instant : transitions.spring} /></div>
        <div className={styles.reviewRow}><span><CalendarCheck size={12} aria-hidden /> {reviewCount} articles to check</span><button type="button" className={styles.reviewBtn} onClick={() => { goPage('articles', 'all'); setStatusFilter('review') }}>Review</button></div>
      </div>
      <SideAccount name={viewer.name} email={viewer.email ?? ''} />
    </>
  )

  const renderDoc = (a: HelpArticle, h2Ids = true) => (
    <div className={styles.doc}>
      <h2 className={styles.docTitle} id={`${uid}-reader`} tabIndex={-1}>{a.title}</h2>
      <div className={styles.byline}>
        <span className={styles.byAuthor}><img src={v2Avatar(a.author)} alt="" />{a.author}</span>
        <span>Updated {a.updated}</span><span>{a.minutes} min read</span>
      </div>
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

  const articlesPage = (
    <div className={styles.articles} data-pane={pane}>
      <div className={styles.listPane}>
        <div className={styles.listTools}>
          <label className={styles.search}><Search size={14} aria-hidden /><input id={`${uid}-search`} type="search" aria-label="Search articles" placeholder="Search articles" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') setQuery('') }} /></label>
          <LayoutGroup id={`${uid}-st`}>
            <div className={styles.seg} role="group" aria-label="Status">
              {(['all', 'published', 'draft', 'review'] as const).map((s) => (
                <button key={s} type="button" aria-pressed={statusFilter === s} className={cx(styles.segBtn, statusFilter === s && styles.segOn)} onClick={() => setStatusFilter(s)}>
                  {statusFilter === s && <motion.span layoutId="seg" className={styles.segThumb} transition={reduced ? transitions.instant : transitions.morph} />}
                  <span className={styles.segLabel}>{s === 'all' ? 'All' : s === 'review' ? 'Review' : cap(s)}</span>
                </button>
              ))}
            </div>
          </LayoutGroup>
        </div>
        <div className={styles.listScroll} role="listbox" aria-label="Articles" tabIndex={0} aria-activedescendant={flat.some((a) => a.id === selectedId) ? `${uid}-opt-${selectedId}` : undefined} onKeyDown={onListKey}>
          {groups.map(({ c, list }) => (
            <div key={c.id}>
              <p className={styles.groupTitle}>{c.name}</p>
              {reorderable ? (
                <Reorder.Group axis="y" values={list} onReorder={(o) => reorderIn(c.id, o)} as="div" className={styles.group}>
                  {list.map((a) => <Reorder.Item key={a.id} value={a} as="div" id={`${uid}-opt-${a.id}`} role="option" aria-selected={a.id === selectedId} className={cx(styles.option, a.id === selectedId && styles.optionOn)} onClick={() => pick(a.id, true)}>{a.title}<span className={styles.optionMeta}>{statusLabel[a.status]}</span></Reorder.Item>)}
                </Reorder.Group>
              ) : (
                <div className={styles.group}>{list.map((a) => <div key={a.id} id={`${uid}-opt-${a.id}`} role="option" aria-selected={a.id === selectedId} className={cx(styles.option, a.id === selectedId && styles.optionOn)} onClick={() => pick(a.id, true)}>{a.title}<span className={styles.optionMeta}>{statusLabel[a.status]}</span></div>)}</div>
              )}
            </div>
          ))}
          {!flat.length && <p className={styles.empty}>No articles match.</p>}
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
              <Button size="sm" variant="ghost" className={styles.publish} onClick={togglePublish}>{selected.status === 'published' ? 'Unpublish' : 'Publish'}</Button>
              <Button iconOnly size="sm" variant="ghost" aria-label={panelOpen ? 'Hide article panel' : 'Show article panel'} aria-expanded={panelOpen} onClick={() => setPanelOpen((v) => !v)}><PanelRight size={14} aria-hidden /></Button>
            </div>
            <div className={styles.readerScroll}>
              <AnimatePresence mode="wait" initial={false}>
                <motion.div key={`${selected.id}-${editing}`} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={fade}>
                  {editing ? (
                    <div className={styles.doc}>
                      <input className={styles.titleInput} aria-label="Title" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} onKeyDown={(e) => { if (e.key === 'Escape') setEditing(false) }} autoFocus />
                      <input className={styles.field} style={{ margin: 'var(--space-3) 0' }} aria-label="Summary" placeholder="Summary" value={draft.summary} onChange={(e) => setDraft({ ...draft, summary: e.target.value })} />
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
                  <form style={{ display: 'grid', gap: 'var(--space-2)', marginTop: 'var(--space-3)' }} onSubmit={(e) => { e.preventDefault(); sendVote(false, voteComment.trim() || undefined) }}>
                    <textarea className={styles.field} aria-label="What was missing?" placeholder="What was missing?" value={voteComment} onChange={(e) => setVoteComment(e.target.value)} />
                    <div><Button size="sm" type="submit">Send</Button></div>
                  </form>
                )}
              </div>
            </div>
          ) : (
            <>
              <div className={styles.hero}>
                <h2 className={styles.heroTitle}>{heading}</h2>
                <label className={styles.bigSearch}><Search size={16} aria-hidden /><input role="combobox" aria-expanded={!!siteQuery} aria-controls={`${uid}-results`} aria-label="Search the help site" placeholder="Search for answers" value={siteQuery} onChange={(e) => { setSiteQuery(e.target.value); setSiteTopic(null) }} onKeyDown={(e) => { if (e.key === 'Escape') setSiteQuery('') }} /></label>
                <div className={styles.chips}>{suggestions.map((s) => <button key={s} type="button" className={styles.chip} onClick={() => { setSiteQuery(s); setSiteTopic(null) }}>{s}</button>)}</div>
              </div>
              <ul id={`${uid}-results`} className={styles.results} aria-label="Results">
                {siteList.map((a) => <li key={a.id}><button type="button" className={styles.option} onClick={() => open(a.id)}>{a.title}<span className={styles.optionMeta}>{a.summary}</span></button></li>)}
              </ul>
              <p className={styles.live} role="status" aria-live="polite">{siteQuery || siteTopic ? `${siteList.length} results` : ''}</p>
              {siteQuery && !siteList.length && <p className={styles.empty}>No results for “{siteQuery}”.</p>}
              {!siteQuery && !siteTopic && (
                <ul className={styles.topics}>
                  {categories.map((c) => { const Ic = catIcons[c.icon]; return <li key={c.id}><button type="button" className={styles.topic} onClick={() => setSiteTopic(c.id)}><Ic size={16} aria-hidden /><span>{c.name}</span><span className={styles.topicDesc}>{c.description}</span></button></li> })}
                </ul>
              )}
              {siteTopic && <div style={{ textAlign: 'center' }}><Button size="sm" variant="ghost" onClick={() => setSiteTopic(null)}>All topics</Button></div>}
              <div className={styles.hero}>
                <span className={styles.muted}>Can’t find an answer?</span>
                <Button variant="secondary" onClick={async () => { await onContact?.(); setContactState('sent') }}>{contactState === 'sent' ? 'Request sent' : 'Contact support'}</Button>
              </div>
            </>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  )

  const totalSearches = searches.reduce((n, s) => n + s.count, 0) + missed.reduce((n, s) => n + s.count, 0)
  const found = Math.round((1 - missed.reduce((n, s) => n + s.count, 0) / Math.max(1, totalSearches)) * 100)
  const helpfulPct = Math.round((items.filter((f) => f.helpful).length / Math.max(1, items.length)) * 100)
  const insightsPage = (
    <div className={styles.pageScroll}>
      <dl className={styles.stats}>
        {[{ l: 'Searches', v: totalSearches, s: '' }, { l: 'Found an article', v: found, s: '%' }, { l: 'Rated helpful', v: helpfulPct, s: '%' }, { l: 'Published articles', v: articles.filter((a) => a.status === 'published').length, s: '' }].map((x) => (
          <div key={x.l} className={styles.stat}><dt className={styles.statLabel}>{x.l}</dt><dd className={styles.statValue}><InlineCounter value={x.v} suffix={x.s} /></dd></div>
        ))}
      </dl>
      <h3 className={styles.tableTitle}>Searches with no result</h3>
      <ul style={{ margin: 0, padding: 0, listStyle: 'none' }}>
        <AnimatePresence initial={false}>
          {missed.map((m) => (
            <motion.li key={m.query} className={styles.rowWrap} initial={reduced ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={slide}>
              <div className={styles.tableRow}><span>{m.query}</span><span className={styles.muted}>{m.count} times</span>
                <button type="button" className={styles.mini} aria-label={`Draft article for ${m.query}`} onClick={() => { const id = `${uid}-d${articles.length}`; setArticles([{ id, title: cap(m.query), categoryId: categories[0]?.id ?? '', summary: '', updated: 'Today', minutes: 1, sections: [], status: 'draft', views: 0, votes: 0, author: viewer.name, visibility: 'public' }, ...articles]); setMissed(missed.filter((x) => x.query !== m.query)); setSelectedId(id); setAnnounce(`Draft created for ${m.query}.`) }}>Draft article</button>
              </div>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
      {!missed.length && <p className={styles.empty}>Every search found something.</p>}
      <h3 className={styles.tableTitle}>Top searches</h3>
      <ul style={{ margin: 0, padding: 0, listStyle: 'none' }}>
        {searches.map((s) => <li key={s.query} className={styles.tableRow}><span>{s.query}</span><span className={styles.muted}>{s.count} searches, {Math.round(s.clickRate * 100)}% clicked</span></li>)}
      </ul>
    </div>
  )

  const shownFeedback = items.filter((f) => fbFilter === 'all' || (fbFilter === 'open' ? !f.resolved : f.resolved))
  const feedbackPage = (
    <div className={styles.pageScroll}>
      <div className={styles.seg} role="group" aria-label="Filter feedback" style={{ maxWidth: '18rem', marginBottom: 'var(--space-3)' }}>
        {(['all', 'open', 'resolved'] as const).map((f) => <button key={f} type="button" aria-pressed={fbFilter === f} className={cx(styles.segBtn, fbFilter === f && styles.segOn, fbFilter === f && styles.segActive)} onClick={() => setFbFilter(f)}>{cap(f)}</button>)}
      </div>
      <ul style={{ margin: 0, padding: 0, listStyle: 'none' }}>
        <AnimatePresence initial={false}>
          {shownFeedback.map((f) => (
            <motion.li key={f.id} className={styles.rowWrap} initial={reduced ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={slide}>
              <div className={styles.feedbackItem}>
                <span>{f.comment}</span>
                <span className={styles.muted}>{f.helpful ? 'Helpful' : 'Not helpful'} · {articles.find((a) => a.id === f.articleId)?.title} · {f.name}, {f.company} · {f.date}</span>
                <div><button type="button" className={styles.mini} aria-pressed={!!f.resolved} onClick={() => setItems(items.map((x) => (x.id === f.id ? { ...x, resolved: !x.resolved } : x)))}>{f.resolved ? 'Reopen' : 'Resolve'}</button></div>
              </div>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
      {!shownFeedback.length && <p className={styles.empty}>Nothing here.</p>}
    </div>
  )

  const panel = page === 'articles' && panelOpen && selected ? (
    <div className={styles.outline}>
      <div className={styles.outlineHead}><strong>Article</strong><PanelClose onClick={() => setPanelOpen(false)} /></div>
      <p className={styles.muted}>Outline</p>
      {selected.sections.map((s) => <button key={s.heading} type="button" className={styles.outlineBtn} onClick={() => document.getElementById(`${uid}-${slug(s.heading)}`)?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' })}>{s.heading}</button>)}
      <div className={styles.facts}>
        <div>Views, 30 days: <InlineCounter value={selected.views} /></div>
        <div>Helpful votes: <InlineCounter value={selected.votes} /></div>
        <label>Collection<select className={styles.field} value={selected.categoryId} onChange={(e) => change(selected.id, { categoryId: e.target.value })}>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        <label>Visibility<select className={styles.field} value={selected.visibility} onChange={(e) => change(selected.id, { visibility: e.target.value as HelpArticle['visibility'] })}><option value="public">Public</option><option value="internal">Internal</option></select></label>
      </div>
    </div>
  ) : null

  const titles: Record<HelpPage, string> = { articles: 'Articles', site: 'Help site', insights: 'Search insights', feedback: 'Feedback' }
  return (
    <WorkspaceShell className={className} label={`${brand} help center`} sidebar={sidebar} title={titles[page]} actions={<Button size="sm" onClick={newArticle}><Plus size={14} aria-hidden />New article</Button>} panel={panel} panelLabel="Article details" onPanelClose={() => setPanelOpen(false)}>
      {page === 'articles' ? articlesPage : page === 'site' ? sitePage : page === 'insights' ? insightsPage : feedbackPage}
      <span className={styles.live} role="status" aria-live="polite">{announce}</span>
    </WorkspaceShell>
  )
}
