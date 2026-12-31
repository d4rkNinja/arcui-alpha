'use client'
import { motion } from 'motion/react'
import { ArrowLeft, BarChart3, BookOpen, ChartColumn, CreditCard, FileText, Folder, Globe, MessageSquare, PenLine, Plug, Plus, Rocket, ShieldCheck } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Button } from '../../components/actions/button/button'
import { CopyButton } from '../../components/actions/copy-button/copy-button'
import { AnimatedCounter } from '../../components/data-display/animated-counter/animated-counter'
import { Avatar } from '../../components/data-display/avatar/avatar'
import { Badge } from '../../components/data-display/badge/badge'
import { Sparkline } from '../../components/charts/sparkline/sparkline'
import { Alert } from '../../components/feedback/alert/alert'
import { Progress } from '../../components/feedback/progress/progress'
import { Skeleton } from '../../components/feedback/skeleton/skeleton'
import Toast from '../../components/feedback/toast/toast'
import { Input } from '../../components/inputs/input/input'
import { Select } from '../../components/inputs/select/select'
import { Textarea } from '../../components/inputs/textarea/textarea'
import { Announce, Step } from '../../components/kit/kit'
import { enter } from '../../design-system/motion/presets'
import { iconSize } from '../../design-system/tokens/tokens'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import { AppShell, ShellSearch, useShell, type NavItem } from '../navigation/app-shell'
import {
  helpfulShare, readingMinutes, sampleArticles, sampleCollections, sampleFeedback, sampleFigures, sampleMisses, sampleSearches, totalViews,
  type HelpArticle, type HelpCollection, type HelpFeedback, type HelpFigures, type HelpMiss, type HelpSearch,
} from './help-center-data'
import { ArticleBody, FeedbackInbox, HelpSite, Insights, Library, statusTone } from './help-center-views'
import s from './help-center.module.css'

export type { ArticleStatus, HelpArticle, HelpCollection, HelpFeedback, HelpFigures, HelpMiss, HelpSearch } from './help-center-data'

export type HelpCenterProps = {
  /** Product name at the top of the sidebar and in the help site search. */
  brand?: string
  /** The signed in writer. New articles belong to them. */
  currentUser?: string
  /** Collections, in the order readers see them. */
  collections?: HelpCollection[]
  /** Articles, in their order inside each collection. */
  defaultArticles?: HelpArticle[]
  /** Reader comments on articles. */
  defaultFeedback?: HelpFeedback[]
  /** Most frequent searches and the article each one lands on. */
  searches?: HelpSearch[]
  /** Searches that returned nothing. */
  defaultMisses?: HelpMiss[]
  /** Search totals for 7, 30 and 90 days. */
  figures?: HelpFigures
  /** Shows placeholder rows while articles load, or a retry when loading failed. */
  status?: 'ready' | 'loading' | 'error'
  /** Called when someone asks to load again. */
  onRetry?: () => void
  /** Called with every article after a change, so the app can save it. */
  onArticlesChange?: (articles: HelpArticle[]) => void
}

const icons: Record<string, typeof Folder> = { start: Rocket, projects: Folder, billing: CreditCard, members: ShieldCheck, connect: Plug }

function Footer({ name, done, total, onReview }: { name: string; done: number; total: number; onReview: () => void }) {
  const { rail } = useShell()
  if (rail) return <Avatar name={name} src={v2Avatar(name)} size="sm" />
  return (
    <div className={s.footer}>
      <Progress size="sm" label="Quarterly review" showValue value={done} max={total || 1} />
      {done < total
        ? <Button variant="secondary" size="sm" onClick={onReview}>Review next<span className={s.srOnly}>, {total - done} to check</span></Button>
        : <p className={s.rowMeta}>Every article is checked.</p>}
      <p className={s.account}>
        <Avatar name={name} src={v2Avatar(name)} size="sm" />
        <span>{name}<small>Sample data</small></span>
      </p>
    </div>
  )
}

function Editor({ article, collections, isNew, onSave, onCancel }: {
  article: HelpArticle; collections: HelpCollection[]; isNew: boolean
  onSave: (patch: Partial<HelpArticle>, publish: boolean) => void; onCancel: () => void
}) {
  const [draft, setDraft] = useState({ title: article.title, summary: article.summary, body: article.body, collection: article.collection })
  const [tried, setTried] = useState(false)
  const live = article.status === 'Published'
  const save = (publish: boolean) => {
    if (!draft.title.trim() || (publish && !draft.body.trim())) return setTried(true)
    onSave({ ...draft, title: draft.title.trim() }, publish)
  }
  return (
    <motion.form className={s.editor} onSubmit={(e: FormEvent) => { e.preventDefault(); save(true) }} {...enter}>
      <Input label="Title" value={draft.title} autoFocus={isNew} onChange={(e) => setDraft({ ...draft, title: e.target.value })}
        error={tried && !draft.title.trim() ? 'Give the article a title.' : undefined} />
      <Input label="Summary" value={draft.summary} onChange={(e) => setDraft({ ...draft, summary: e.target.value })} />
      <Select label="Collection" value={draft.collection} onValueChange={(collection) => setDraft({ ...draft, collection })}
        options={collections.map((c) => ({ value: c.id, label: c.name }))} />
      <Textarea label="Body" autoResize rows={12} value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })}
        description="Start a line with ## for a heading, or 1. for a step."
        error={tried && !draft.body.trim() ? 'Write something before publishing.' : undefined} />
      <div className={s.actions}>
        <Button type="submit">{live ? 'Publish changes' : 'Publish'}</Button>
        {!live && <Button variant="secondary" onClick={() => save(false)}>Save draft</Button>}
        <Button variant="ghost" onClick={onCancel}>Cancel</Button>
      </div>
    </motion.form>
  )
}

function Stats({ article }: { article: HelpArticle }) {
  const share = helpfulShare(article)
  const last = article.weekly.length - 1
  return (
    <div className={s.stats}>
      <section>
        <h3>Total views</h3>
        <p className={s.big}><AnimatedCounter value={totalViews(article)} /></p>
        {totalViews(article) > 0
          ? <Sparkline data={article.weekly} label="Last 8 weeks" width={260} labels={article.weekly.map((_, i) => (i === last ? 'This week' : `${last - i} weeks ago`))} />
          : <p className={s.quiet}>Views appear after the article is published.</p>}
      </section>
      <section>
        <h3>Reader votes</h3>
        {share === null ? <p className={s.quiet}>No votes yet.</p> : (
          <Progress label="Found it helpful" showValue value={share} detail={`${article.helpful} yes, ${article.unhelpful} no`} />
        )}
      </section>
      <section>
        <h3>Searches that land here</h3>
        {!article.searches.length ? <p className={s.quiet}>None yet.</p> : (
          <ul className={s.terms}>
            {article.searches.map((q) => <li key={q.query}><span>{q.query}</span><span>{q.count}</span></li>)}
          </ul>
        )}
      </section>
    </div>
  )
}

/**
 * A help center workspace: a reorderable article library by collection, a reader that edits and publishes in place,
 * per article views, votes and searches, a preview of the help site with instant search, search insights and a feedback inbox.
 * Everything changes local state only.
 */
export function HelpCenter({
  brand = 'Northline', currentUser = 'Ava Mitchell', collections = sampleCollections, defaultArticles = sampleArticles,
  defaultFeedback = sampleFeedback, searches = sampleSearches, defaultMisses = sampleMisses, figures = sampleFigures,
  status = 'ready', onRetry, onArticlesChange,
}: HelpCenterProps) {
  const [articles, setArticles] = useState(defaultArticles)
  const [feedback, setFeedback] = useState(defaultFeedback)
  const [misses, setMisses] = useState(defaultMisses)
  const [page, setPage] = useState('articles')
  const [openId, setOpenId] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)
  const [fresh, setFresh] = useState<string | null>(null)
  const [stats, setStats] = useState(false)
  const [toast, setToast] = useState<{ id: number; title: string; undo?: () => void } | null>(null)
  const [retried, setRetried] = useState(false)
  const load = retried ? 'ready' : status

  const article = articles.find((a) => a.id === openId)
  const commit = (next: HelpArticle[]) => { setArticles(next); onArticlesChange?.(next) }
  const patch = (id: string, change: Partial<HelpArticle>) => commit(articles.map((a) => (a.id === id ? { ...a, ...change } : a)))
  const tell = (title: string, undo?: () => void) => setToast((t) => ({ id: (t?.id ?? 0) + 1, title, undo }))

  const discardFresh = () => {
    if (fresh) { setArticles((list) => list.filter((a) => a.id !== fresh)); setMisses((list) => list.map((m) => (m.draftId === fresh ? { ...m, draftId: undefined } : m))) }
    setFresh(null)
  }
  const goTo = (next: string) => { discardFresh(); setPage(next); setOpenId(null); setEditing(false); setStats(false) }
  const open = (id: string) => {
    discardFresh()
    if (!page.startsWith('c-')) setPage('articles')
    setOpenId(id); setEditing(false)
  }
  const create = (title = '', collection = page.startsWith('c-') ? page.slice(2) : collections[0]?.id ?? '') => {
    let n = articles.length + 1
    while (articles.some((a) => a.id === `article-${n}`)) n++
    const id = `article-${n}`
    setArticles([...articles.filter((a) => a.id !== fresh), {
      id, collection, title, summary: '', body: '', author: currentUser, updated: 'today', status: 'Draft', reviewed: false,
      weekly: [0, 0, 0, 0, 0, 0, 0, 0], helpful: 0, unhelpful: 0, searches: [],
    }])
    setFresh(id); setOpenId(id); setEditing(true); setStats(false)
    if (!page.startsWith('c-')) setPage('articles')
    return id
  }
  const draftFor = (query: string) => {
    const made = misses.find((m) => m.query === query)?.draftId
    if (made && articles.some((a) => a.id === made)) return open(made)
    const id = create(query.charAt(0).toUpperCase() + query.slice(1))
    setPage('articles')
    setMisses(misses.map((m) => (m.query === query ? { ...m, draftId: id } : m)))
  }
  const reorder = (collection: string, ids: string[]) => {
    const sorted = ids.map((id) => articles.find((a) => a.id === id)!)
    let at = 0
    commit(articles.map((a) => (a.collection === collection ? sorted[at++] : a)))
  }
  const reviewNext = () => { const next = articles.find((a) => !a.reviewed && a.id !== openId) ?? articles.find((a) => !a.reviewed); if (next) { setPage('articles'); setOpenId(next.id); setEditing(false) } }

  const setResolved = (id: string, resolved: boolean) => {
    setFeedback((list) => list.map((f) => (f.id === id ? { ...f, resolved } : f)))
    tell(resolved ? 'Comment resolved' : 'Comment reopened', () => setFeedback((list) => list.map((f) => (f.id === id ? { ...f, resolved: !resolved } : f))))
  }

  const reader = article && (
    editing ? (
      <Editor key={article.id} article={article} collections={collections} isNew={fresh === article.id}
        onCancel={() => { if (fresh === article.id) { discardFresh(); setOpenId(null) } setEditing(false) }}
        onSave={(change, publish) => {
          patch(article.id, { ...change, updated: 'today', ...(publish ? { status: 'Published' as const } : {}) })
          setFresh(null); setEditing(false); tell(publish ? 'Article published' : 'Draft saved')
        }} />
    ) : (
      <article key={article.id} className={s.reading} data-stats={stats || undefined}>
        <div className={s.readerBar}>
          <Button variant="ghost" iconOnly aria-label="Back to articles" onClick={() => { setOpenId(null); setStats(false) }}>
            <ArrowLeft size={iconSize.md} aria-hidden="true" />
          </Button>
          <span className={s.rowMeta}>{collections.find((c) => c.id === article.collection)?.name}</span>
          <Badge tone={statusTone[article.status]}>{article.status}</Badge>
          <div className={s.readerActions}>
            <CopyButton iconOnly variant="plain" label="Copy link" value={`https://help.${brand.toLowerCase().replace(/\W+/g, '')}.example/${article.id}`} />
            <Button variant={stats ? 'soft' : 'ghost'} aria-pressed={stats} onClick={() => setStats(!stats)}><ChartColumn size={iconSize.sm} aria-hidden="true" />Stats</Button>
            <Button variant="secondary" onClick={() => setEditing(true)}><PenLine size={iconSize.sm} aria-hidden="true" />Edit</Button>
            {article.status === 'Published' ? (
              <Button variant="ghost" onClick={() => { const before = articles; patch(article.id, { status: 'Draft' }); tell('Article unpublished', () => commit(before)) }}>Unpublish</Button>
            ) : (
              <Button disabled={!article.body.trim()} onClick={() => { patch(article.id, { status: 'Published', updated: 'today' }); tell('Article published') }}>Publish</Button>
            )}
          </div>
        </div>
        {!article.reviewed && (
          <Alert tone="info" title="Due for quarterly review" action={<Button variant="secondary" size="sm" onClick={() => { patch(article.id, { reviewed: true }); tell('Marked as reviewed') }}>Mark reviewed</Button>}>
            Check that the steps still match the product.
          </Alert>
        )}
        <h2 className={s.title}>{article.title || 'Untitled article'}</h2>
        <p className={s.byline}>
          <Avatar name={article.author} src={v2Avatar(article.author)} size="sm" />
          <span>{article.author}, updated {article.updated}, {readingMinutes(article)} min read</span>
        </p>
        {article.summary && <p className={s.summary}>{article.summary}</p>}
        {article.body ? <ArticleBody body={article.body} /> : <p className={s.quiet}>This article has no body yet. Select Edit to write it.</p>}
      </article>
    )
  )

  const guard = (content: NavItem['content']) =>
    load === 'loading' ? <Skeleton label="Loading help center" variant="rows" lines={8} />
      : load === 'error' ? (
        <Alert tone="danger" title="Articles did not load" action={<Button variant="secondary" size="sm" onClick={() => { setRetried(true); onRetry?.() }}>Try again</Button>}>
          Check your connection and load them again.
        </Alert>
      ) : content

  const newButton = !article && load === 'ready' ? <Button onClick={() => create()}><Plus size={iconSize.sm} aria-hidden="true" />New article</Button> : undefined
  // The list, the article and the editor take turns in one place, so each leaves before the next arrives.
  const library = (only?: string) => guard(<Step id={article ? `${article.id}-${editing}` : only ?? 'library'}>{reader ?? <Library collections={collections} articles={articles} only={only} onOpen={open} onReorder={reorder} />}</Step>)
  const waiting = feedback.filter((f) => !f.resolved).length

  const items: NavItem[] = [
    { id: 'articles', label: 'Articles', icon: <FileText size={iconSize.md} />, badge: articles.length, actions: newButton, content: library() },
    {
      id: 'site', label: 'Help site', icon: <Globe size={iconSize.md} />, description: 'A preview of what readers see',
      content: guard(<HelpSite brand={brand} collections={collections} articles={articles}
        onMiss={(query) => setMisses((list) => list.some((m) => m.query === query)
          ? list.map((m) => (m.query === query ? { ...m, count: m.count + 1, last: 'today' } : m))
          : [{ query, count: 1, last: 'today' }, ...list])}
        onVote={(id, yes) => commit(articles.map((a) => (a.id === id ? { ...a, helpful: a.helpful + (yes ? 1 : 0), unhelpful: a.unhelpful + (yes ? 0 : 1) } : a)))}
        onComment={(id, yes, comment) => setFeedback((list) => [{ id: `f${list.length + 1}`, articleId: id, reader: 'Preview reader', helpful: yes, comment, date: 'today', resolved: false }, ...list])} />),
    },
    {
      id: 'insights', label: 'Search insights', icon: <BarChart3 size={iconSize.md} />, badge: misses.length || undefined,
      content: guard(<Insights figures={figures} searches={searches} misses={misses} articles={articles} onOpen={open} onDraft={draftFor} />),
    },
    {
      id: 'feedback', label: 'Feedback', icon: <MessageSquare size={iconSize.md} />, badge: waiting || undefined,
      content: guard(<FeedbackInbox feedback={feedback} articles={articles} onOpen={open} onResolve={setResolved} />),
    },
    ...collections.map((c) => {
      const Icon = icons[c.id] ?? BookOpen
      return {
        id: `c-${c.id}`, label: c.name, group: 'Collections', icon: <Icon size={iconSize.md} />,
        badge: articles.filter((a) => a.collection === c.id).length, actions: newButton, content: library(c.id),
      }
    }),
  ]

  return (
    <>
      <AppShell
        brand={`${brand} Help`}
        height="full"
        items={items}
        page={page}
        onPageChange={goTo}
        search={<ShellSearch label="Search articles" placeholder="Search articles and pages"
          items={[
            ...articles.map((a) => ({ id: a.id, label: a.title || 'Untitled article', group: 'Articles', description: a.status === 'Published' ? undefined : a.status, keywords: a.searches.map((q) => q.query), verb: 'Open article' })),
            ...items.slice(0, 4).map((i) => ({ id: i.id, label: i.label, group: 'Pages', verb: 'Go to page' })),
          ]}
          onSelect={(c) => (c.group === 'Pages' ? goTo(c.id) : open(c.id))} />}
        footer={<Footer name={currentUser} done={articles.filter((a) => a.reviewed).length} total={articles.length} onReview={reviewNext} />}
        panel={stats && article && !editing && (page === 'articles' || page.startsWith('c-'))
          ? { id: article.id, title: 'Article stats', description: article.title, content: <Stats article={article} /> }
          : null}
        onPanelClose={() => setStats(false)}
      />
      {toast && (
        <div className={s.toast}>
          <Toast key={toast.id} title={toast.title} duration={6000} onOpenChange={(o) => { if (!o) setToast(null) }}
            action={toast.undo ? { label: 'Undo', onClick: () => { toast.undo!(); setToast(null) } } : undefined} />
        </div>
      )}
      <Announce>{toast?.title ?? ''}</Announce>
    </>
  )
}
