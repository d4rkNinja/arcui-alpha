'use client'
import { motion } from 'motion/react'
import { ArrowLeft, ArrowRight, BookOpen, Braces, Check, FileCode2, KeyRound, ListTree, Rocket, TriangleAlert, Webhook } from 'lucide-react'
import { Fragment, useCallback, useMemo, useState, type ReactNode } from 'react'
import { Button } from '../../components/actions/button/button'
import { CopyButton } from '../../components/actions/copy-button/copy-button'
import { Badge, type BadgeTone } from '../../components/data-display/badge/badge'
import { CodeBlock } from '../../components/data-display/code-block/code-block'
import { Alert } from '../../components/feedback/alert/alert'
import { FeedbackWidget, type FeedbackSubmission } from '../../components/feedback/feedback-widget/feedback-widget'
import { Skeleton } from '../../components/feedback/skeleton/skeleton'
import { Breadcrumb } from '../../components/navigation/breadcrumb/breadcrumb'
import { TocProgress } from '../../components/navigation/reading-outline/reading-outline'
import { DropdownMenu } from '../../components/overlays/dropdown-menu/dropdown-menu'
import { enter } from '../../design-system/motion/presets'
import { duration, iconSize } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { AppShell, ShellSearch, useShell, type NavItem } from '../navigation/app-shell'
import { sampleDocsPages, sampleVersions, toMarkdown, type DocsBlock, type DocsMethod, type DocsPage } from './docs-site-data'
import s from './docs-site.module.css'

export type { DocsBlock, DocsCode, DocsMethod, DocsPage, DocsParam, DocsSection } from './docs-site-data'

export type DocsSiteProps = {
  /** Site name at the top of the sidebar. */
  brand?: string
  /** Pages in reading order. Their group and parent build the sidebar. */
  pages?: DocsPage[]
  /** API versions, newest first. */
  versions?: string[]
  /** Page shown first. Defaults to the create task endpoint. */
  defaultPage?: string
  /** Host shown in the endpoint bar and copied with it. */
  host?: string
  /** Shows placeholders while a page loads, or a retry when loading failed. */
  status?: 'ready' | 'loading' | 'error'
  /** Called when someone asks to load again. */
  onRetry?: () => void
  /** Called with page feedback. Without it the note stays in the browser. */
  onFeedback?: (page: string, feedback: FeedbackSubmission) => void | Promise<unknown>
}

const methodTone: Record<DocsMethod, BadgeTone> = { GET: 'info', POST: 'success', PATCH: 'warning', DELETE: 'danger' }
const icons: Record<string, typeof BookOpen> = {
  introduction: BookOpen, quickstart: Rocket, authentication: KeyRound, errors: TriangleAlert, Webhooks: Webhook,
  Tasks: Braces, Projects: Braces, 'sdk-node': FileCode2, 'sdk-python': FileCode2,
}

/** Text with `code` spans. */
const inline = (text: string): ReactNode => text.split('`').map((part, i) => (i % 2 ? <code key={i} className={s.code}>{part}</code> : <Fragment key={i}>{part}</Fragment>))

function Block({ block, version, onOpen }: { block: DocsBlock; version: string; onOpen: (page: string) => void }) {
  if (block.kind === 'text') return <p className={s.text}>{inline(block.text)}</p>
  if (block.kind === 'list') {
    const List = block.ordered ? 'ol' : 'ul'
    return <List className={s.list}>{block.items.map((item) => <li key={item}>{inline(item)}</li>)}</List>
  }
  if (block.kind === 'code') {
    const tabs = block.samples.map((sample) => ({ ...sample, code: sample.code.split('{version}').join(version) }))
    return (
      <div className={s.sample}>
        <CodeBlock key={version} highlightLines={block.highlight} {...(tabs.length > 1 ? { tabs } : { code: tabs[0].code, language: tabs[0].language, filename: tabs[0].filename ?? tabs[0].label })} />
      </div>
    )
  }
  if (block.kind === 'params') {
    return (
      <dl className={s.params}>
        {block.items.filter((p) => !p.versions || p.versions.includes(version)).map((p) => (
          <div key={p.name}>
            <dt>
              <code className={s.param}>{p.name}</code>
              <span className={s.type}>{p.type}</span>
              {p.required && <Badge tone="warning" size="sm">Required</Badge>}
            </dt>
            <dd>{inline(p.description)}</dd>
          </div>
        ))}
      </dl>
    )
  }
  return (
    <Alert tone={block.tone} title={block.title}
      action={block.page ? <Button variant="secondary" size="sm" onClick={() => onOpen(block.page!)}>{block.pageLabel}<ArrowRight size={iconSize.sm} aria-hidden="true" /></Button> : undefined}>
      {inline(block.text)}
    </Alert>
  )
}

function Footer({ brand }: { brand: string }) {
  const { rail } = useShell()
  return rail ? null : <p className={s.footer}>{brand} sample documentation</p>
}

/**
 * A documentation site for a developer API: grouped and folding sidebar with method tags, search over every page and
 * section, versioned articles with endpoint bars, tabbed code samples, parameters and notes, previous and next links,
 * page feedback and an outline that follows the reading position.
 */
export function DocsSite({
  brand = 'Northline', pages = sampleDocsPages, versions = sampleVersions, defaultPage = 'tasks-create',
  host = 'api.northline.example', status = 'ready', onRetry, onFeedback,
}: DocsSiteProps) {
  const [page, setPage] = useState(defaultPage)
  const [version, setVersion] = useState(versions[0])
  // Where the last navigation should land: a section heading, or the top of the page. A new object every time.
  const [retried, setRetried] = useState(false)
  const load = retried ? 'ready' : status
  const reduced = useReducedMotion()
  const [landing, setLanding] = useState<{ id: string | null } | null>(null)
  // Runs when the landing element mounts, which may be after the previous page has finished leaving.
  const land = useCallback((element: HTMLElement | null) => { if (landing) element?.scrollIntoView({ block: 'start' }) }, [landing])

  const at = Math.max(0, pages.findIndex((p) => p.id === page))
  const doc = pages[at]
  const fits = (v?: string[]) => !v || v.includes(version)
  const sections = doc.sections.filter((x) => fits(x.versions))
  const anchor = (section: string) => `doc-${doc.id}-${section}`
  const outlineKey = sections.map((x) => x.id).join()
  const outline = useMemo(() => sections.map((x) => ({ id: anchor(x.id), label: x.title })), [doc.id, outlineKey]) // eslint-disable-line react-hooks/exhaustive-deps

  // The page menu jumps after it has closed, because returning focus to its button would cancel the scroll.
  const jump = (id: string) => document.getElementById(id)?.scrollIntoView({ block: 'start', behavior: reduced ? 'auto' : 'smooth' })
  const open = (next: string, section?: string) => {
    setLanding({ id: section ? `doc-${next}-${section}` : null })
    setPage(next)
  }

  const prose = (
    <div className={s.page} ref={landing && !landing.id ? land : undefined}>
      <motion.article key={doc.id} className={s.article} {...enter}>
        <Breadcrumb items={[{ label: doc.group, onClick: () => open(pages.find((p) => p.group === doc.group)!.id) }, ...(doc.parent ? [{ label: doc.parent, onClick: () => open(pages.find((p) => p.parent === doc.parent)!.id) }] : []), { label: doc.nav ?? doc.title }]} />
        <header className={s.header}>
          <h2 className={s.title}>{doc.title}</h2>
          <p className={s.summary}>{doc.summary}</p>
          <div className={s.pageActions}>
            <CopyButton label="Copy as Markdown" variant="plain" value={toMarkdown(doc, version)} />
            <span className={s.jumpMenu}>
              <DropdownMenu label="On this page" icon={<ListTree size={iconSize.sm} />} items={sections.map((x) => ({ label: x.title, onSelect: () => window.setTimeout(() => jump(anchor(x.id)), duration.considered * 1000) }))} />
            </span>
          </div>
        </header>
        {version !== versions[0] && (
          <Alert tone="warning" title={`You are reading version ${version}`} action={<Button variant="secondary" size="sm" onClick={() => setVersion(versions[0])}>Switch to latest</Button>}>
            Samples and parameters match this older version.
          </Alert>
        )}
        {doc.method && (
          <div className={s.endpoint}>
            <div className={s.bar}>
              <Badge tone={methodTone[doc.method]}>{doc.method}</Badge>
              <code className={s.path}><span>{host}</span>{doc.path}</code>
              <CopyButton iconOnly variant="plain" label="Copy endpoint URL" value={`https://${host}${doc.path}`} />
            </div>
            <ul className={s.facts}>{doc.facts?.map((fact) => <li key={fact}><Check size={iconSize.sm} aria-hidden="true" />{fact}</li>)}</ul>
          </div>
        )}
        {sections.map((section) => (
          <section key={section.id} className={s.section} aria-labelledby={anchor(section.id)}>
            <h3 id={anchor(section.id)} ref={landing?.id === anchor(section.id) ? land : undefined}>{section.title}</h3>
            {section.blocks.filter((b) => fits(b.versions)).map((block, i) => <Block key={i} block={block} version={version} onOpen={open} />)}
          </section>
        ))}
        <div className={s.feedback}>
          <p>Was something missing or unclear?</p>
          <FeedbackWidget key={doc.id} label="Page feedback" title="How was this page?" placeholder="What would have helped?"
            successLabel={onFeedback ? 'Feedback sent' : 'Noted, sample only'} align="start" side="top"
            onSubmit={(feedback) => onFeedback?.(doc.id, feedback)} />
        </div>
        <nav className={s.pager} aria-label="Previous and next pages">
          {[pages[at - 1], pages[at + 1]].map((other, i) => other && (
            /* reuse-ok: a two line link card to the neighbouring page */
            <button key={other.id} type="button" className={s.turn} data-next={i === 1 || undefined} onClick={() => open(other.id)}>
              <span className={s.turnHint}>
                {i === 0 && <ArrowLeft size={iconSize.sm} aria-hidden="true" />}{i === 0 ? 'Previous' : 'Next'}{i === 1 && <ArrowRight size={iconSize.sm} aria-hidden="true" />}
              </span>
              <span>{other.title}</span>
            </button>
          ))}
        </nav>
      </motion.article>
      <div className={s.aside}>
        <TocProgress key={`${doc.id}-${version}`} items={outline} showTimeLeft={false} />
      </div>
    </div>
  )

  const content = load === 'loading' ? <Skeleton label="Loading page" variant="text" lines={10} />
    : load === 'error' ? (
      <Alert tone="danger" title="This page did not load" action={<Button variant="secondary" size="sm" onClick={() => { setRetried(true); onRetry?.() }}>Try again</Button>}>
        Check your connection and load it again.
      </Alert>
    ) : prose

  const actions = (
    <DropdownMenu label={`Version ${version}`} title="API version"
      items={versions.map((v, i) => ({ label: v, description: i ? undefined : 'Latest', checked: v === version, onSelect: () => setVersion(v) }))} />
  )
  const entry = (p: DocsPage, nested = false): NavItem => {
    const Icon = icons[p.id] ?? BookOpen
    return {
      id: p.id, label: p.nav ?? p.title, title: p.group, group: nested ? undefined : p.group, badge: p.method, actions, content,
      icon: nested ? undefined : <Icon size={iconSize.md} />,
    }
  }
  const items: NavItem[] = []
  for (const p of pages) {
    if (!p.parent) items.push(entry(p))
    else if (!items.some((item) => item.id === `folder-${p.parent}`)) {
      const Icon = icons[p.parent] ?? BookOpen
      items.push({ id: `folder-${p.parent}`, label: p.parent, group: p.group, icon: <Icon size={iconSize.md} />, content: null, children: pages.filter((x) => x.parent === p.parent).map((x) => entry(x, true)) })
    }
  }

  return (
    <AppShell
      brand={`${brand} docs`}
      height="full"
      items={items}
      page={doc.id}
      onPageChange={(next) => open(next)}
      search={<ShellSearch label="Search docs" placeholder="Search pages, sections and endpoints"
        items={[
          ...pages.map((p) => ({ id: p.id, label: p.title, group: p.group, description: p.method ? `${p.method} ${p.path}` : p.summary, keywords: [p.parent ?? '', p.path ?? ''], verb: 'Open page' })),
          ...pages.flatMap((p) => p.sections.map((x) => ({ id: `${p.id}#${x.id}`, label: `${p.title}: ${x.title}`, group: 'Sections', verb: 'Jump to section' }))),
        ]}
        onSelect={(c) => { const [next, section] = c.id.split('#'); open(next, section) }} />}
      footer={<Footer brand={brand} />}
    />
  )
}
