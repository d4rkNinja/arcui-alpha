'use client'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowLeft, ArrowRight, BookOpen, ChevronDown, ChevronRight, Code2, CreditCard, Folder, FolderKanban, List, PanelLeft, Search, Webhook, type LucideIcon } from 'lucide-react'
import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Button } from '../../components/actions/button/button'
import { CopyButton } from '../../components/actions/copy-button/copy-button'
import { Avatar } from '../../components/data-display/avatar/avatar'
import { CodeBlock } from '../../components/data-display/code-block/code-block'
import { DropdownMenu } from '../../components/overlays/dropdown-menu/dropdown-menu'
import { Tooltip } from '../../components/overlays/tooltip/tooltip'
import { TextMorph } from '../../components/typography/text-morph/text-morph'
import { GlideHighlight } from '../../design-system/motion/indicator'
import { collapse, enter } from '../../design-system/motion/presets'
import { iconSize } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { cx } from '../../utilities/cx'
import { AppShellMark } from './app-shell-mark'
import { sampleDocs, type DocGroup, type DocPage } from './docs-sidebar-data'
import styles from './docs-sidebar.module.css'

export type { DocGroup, DocPage, DocSection } from './docs-sidebar-data'

const railIcons: LucideIcon[] = [BookOpen, FolderKanban, Webhook, CreditCard, Code2]
const sampleVersions = ['v3, latest', 'v2', 'v1, deprecated']

const slug = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-')
const inline = (text: string): ReactNode[] => text.split('`').map((part, i) => (i % 2 ? <code key={i} className={styles.inline}>{part}</code> : part))
const pageFor = (title: string, headings: string[], content?: DocPage): DocPage =>
  content ?? {
    description: `${title} has no written content yet. Sample text.`,
    sections: headings.map((heading) => ({ heading, paragraphs: [`Add your notes about ${heading.toLowerCase()} here.`] })),
  }

/** A documentation layout: a filtering page tree that folds to an icon rail, a version menu, previous and next links and an "on this page" outline that follows the scroll. Sample content. */
export function DocsSidebar({ groups = sampleDocs, title = 'Northline API', versions = sampleVersions, initial = 'verify-signatures', onPageChange, className, defaultCollapsed, onCollapsedChange }: {
  /** Navigation tree. A page with `content` shows it; others get placeholder text from their headings. */
  groups?: DocGroup[]
  /** Product name above the tree. */
  title?: string
  /** Versions in the menu, the first one selected. An empty list hides the menu. */
  versions?: string[]
  /** The page open at first. */
  initial?: string
  /** Called when a page is opened. */
  onPageChange?: (id: string) => void
  /** Extra class on the root element. */
  className?: string
  /** Start with the navigation folded to its icon rail. Left out, it folds only when the block is small. */
  defaultCollapsed?: boolean
  /** Called when the navigation folds or unfolds, from the toggle or the [ key. */
  onCollapsedChange?: (collapsed: boolean) => void
}) {
  const reduced = useReducedMotion()
  const uid = useId()
  const root = useRef<HTMLDivElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const filter = useRef<HTMLInputElement>(null)
  const tree = useRef<HTMLDivElement>(null)
  const pages = groups.flatMap((g) => g.pages)
  const [pageId, setPageId] = useState(initial)
  const [heading, setHeading] = useState(0)
  const [collapsed, setCollapsed] = useState(defaultCollapsed)
  // New contents fade in once the person has collapsed or expanded it, never on first render.
  const [firstCollapsed] = useState(collapsed)
  const [moved, setMoved] = useState(false)
  if (!moved && collapsed !== firstCollapsed) setMoved(true)
  const [width, setWidth] = useState(880)
  const [treeOpen, setTreeOpen] = useState(false)
  const [outlineOpen, setOutlineOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [closed, setClosed] = useState<string[]>([])
  const [version, setVersion] = useState(versions[0])
  const [status, setStatus] = useState('')
  const [byKeyboard, setByKeyboard] = useState(false)
  const narrow = width > 0 && width < 600
  const wide = width >= 1000
  const rail = (collapsed ?? width < 720) && !narrow
  const at = Math.max(0, pages.findIndex((p) => p.id === pageId))
  const meta = pages[at]
  const doc = pageFor(meta.title, meta.headings, meta.content)
  const current = doc.sections[Math.min(heading, doc.sections.length - 1)]?.heading ?? ''
  const q = query.trim().toLowerCase()
  const group = groups.find((g) => g.pages.some((p) => p.id === meta.id))

  useEffect(() => {
    const node = root.current
    if (!node || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => entry && entry.contentRect.width > 0 && setWidth(entry.contentRect.width))
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  const fold = useCallback(() => {
    if (narrow) { setTreeOpen((o) => !o); return }
    setCollapsed(!rail)
    onCollapsedChange?.(!rail)
  }, [narrow, rail, onCollapsedChange])
  const foldRef = useRef(fold)
  useEffect(() => { foldRef.current = fold })
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== '[' || e.metaKey || e.ctrlKey || e.altKey) return
      const t = e.target as HTMLElement | null
      // reuse-ok: this is a selector string that skips the [ shortcut inside menus and dialogs, not a hand-rolled one
      if (t?.closest('input, textarea, select, [contenteditable="true"], [role="menu"], [role="dialog"]')) return
      e.preventDefault()
      foldRef.current()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // Scroll spy: one measurement per frame.
  const frame = useRef(0)
  useEffect(() => () => window.cancelAnimationFrame(frame.current), [])
  // A chosen outline row holds until the person scrolls again, so the smooth scroll cannot overrule it.
  const chosen = useRef(false)
  const release = () => { chosen.current = false }
  const spy = () => {
    if (chosen.current) return
    window.cancelAnimationFrame(frame.current)
    frame.current = window.requestAnimationFrame(() => {
      const box = scroller.current
      if (!box) return
      const headings = [...box.querySelectorAll<HTMLElement>('[data-heading]')]
      const top = box.getBoundingClientRect().top + box.clientHeight / 4
      let index = 0
      headings.forEach((h, i) => { if (h.getBoundingClientRect().top <= top) index = i })
      // The last sections may never reach the line, so the bottom of the page selects the last one.
      if (box.scrollTop > 0 && box.scrollTop + box.clientHeight >= box.scrollHeight - 2) index = headings.length - 1
      setHeading(index)
    })
  }
  const jump = (i: number) => {
    setHeading(i)
    setOutlineOpen(false)
    chosen.current = true
    const box = scroller.current
    const el = box?.querySelectorAll<HTMLElement>('[data-heading]')[i]
    // Scroll the article only; scrollIntoView would move the page around the block too.
    if (box && el) box.scrollTo?.({ top: box.scrollTop + el.getBoundingClientRect().top - box.getBoundingClientRect().top - box.clientHeight / 8, behavior: reduced ? 'auto' : 'smooth' })
  }
  const open = (id: string) => {
    setPageId(id)
    onPageChange?.(id)
    chosen.current = false
    setHeading(0)
    setOutlineOpen(false)
    setTreeOpen(false)
    if (scroller.current) scroller.current.scrollTop = 0
    const next = pages.find((p) => p.id === id)
    if (next) setStatus(`${next.title} page`)
  }

  const shown = groups.map((g) => ({ ...g, pages: g.pages.filter((p) => p.title.toLowerCase().includes(q)) })).filter((g) => g.pages.length > 0)
  const count = shown.reduce((n, g) => n + g.pages.length, 0)
  const onTreeKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const items = [...(tree.current?.querySelectorAll<HTMLElement>('[data-nav]') ?? [])]
    const el = document.activeElement as HTMLElement | null
    const i = items.indexOf(el as HTMLElement)
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Home' || e.key === 'End') {
      e.preventDefault()
      const next = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : Math.max(0, Math.min(items.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))
      items[next]?.focus()
    }
    const name = el?.dataset.group
    if (name && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      e.preventDefault()
      setClosed((c) => (e.key === 'ArrowLeft' ? (c.includes(name) ? c : [...c, name]) : c.filter((x) => x !== name)))
    }
  }

  const treePanel = (
    <div className={styles.treePanel}>
      <div className={styles.treeHead}>
        <span className={styles.brand}>{title}</span>
        {versions.length > 0 && (
          <DropdownMenu label={version} title="Version" items={versions.map((v) => ({ label: v, checked: v === version, onSelect: () => { setVersion(v); setStatus(`Version ${v}`) } }))} />
        )}
      </div>
      <label className={styles.filter}>
        <Search size={iconSize.md} aria-hidden="true" />
        {/* reuse-ok: compact tree filter with no visible label; SearchField and Input always draw one */}
        <input ref={filter} type="search" className={styles.filterInput} aria-label="Filter pages" placeholder="Filter pages" value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape' && query) { e.preventDefault(); setQuery('') }
            if (e.key === 'Enter' && shown[0]) { e.preventDefault(); open(shown[0].pages[0].id) }
            if (e.key === 'ArrowDown') { e.preventDefault(); tree.current?.querySelector<HTMLElement>('[data-nav]')?.focus() }
          }} />
      </label>
      <div className={styles.tree}>
        <div ref={tree} className={styles.treeList} onKeyDown={onTreeKey}>
          <GlideHighlight hover="[data-nav]" className={styles.glide} />
          <AppShellMark instant={byKeyboard || !!q} className={styles.mark} />
          {shown.map((g) => {
            const isOpen = !!q || !closed.includes(g.title)
            return (
              <div key={g.title} className={styles.treeGroup}>
                {/* reuse-ok: full-width left-aligned tree row; Button centres one label */}
                <button type="button" data-nav="" data-group={g.title} className={styles.groupButton} aria-expanded={isOpen} onClick={() => setClosed(isOpen ? [...closed, g.title] : closed.filter((x) => x !== g.title))}>
                  <span>{g.title}</span>
                  <ChevronRight size={iconSize.sm} className={cx(styles.chev, isOpen && styles.chevOpen)} aria-hidden="true" />
                </button>
                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.ul className={styles.pageList} {...collapse}>
                      {g.pages.map((p) => (
                        // reuse-ok: full-width truncating tree row; Button centres one label
                        <li key={p.id}><button type="button" data-nav="" className={styles.pageButton} aria-current={p.id === meta.id ? 'page' : undefined} onClick={(e) => { setByKeyboard(e.detail === 0); open(p.id) }}>{p.title}</button></li>
                      ))}
                    </motion.ul>
                  )}
                </AnimatePresence>
              </div>
            )
          })}
        </div>
        {count === 0 && (
          <div className={styles.none}>
            <p>No pages match “{query.trim()}”.</p>
            <Button variant="secondary" size="sm" onClick={() => { setQuery(''); filter.current?.focus() }}>Clear filter</Button>
          </div>
        )}
      </div>
    </div>
  )

  const outline = (
    <div className={styles.outline}>
      <ul className={styles.outlineList}>
        {doc.sections.map((s, i) => (
          <li key={s.heading}>
            {/* reuse-ok: full-width index row that may wrap; Button keeps one centred line */}
            <button type="button" className={styles.outlineButton} aria-current={i === heading ? 'location' : undefined} onClick={() => jump(i)}>{s.heading}</button>
          </li>
        ))}
      </ul>
      <GlideHighlight selector='[aria-current="location"]' className={styles.outlineMark} />
    </div>
  )

  const previous = pages[at - 1]
  const next = pages[at + 1]

  return (
    <div ref={root} className={cx(styles.root, className)} data-house="">
      {!narrow && (
        <aside className={styles.side} data-rail={rail || undefined} data-swap={moved ? (rail ? 'rail' : 'full') : undefined} aria-label="Documentation pages">
          {rail ? (
            <nav className={styles.rail} aria-label="Documentation sections">
              <Tooltip content="Search pages" side="right">
                <Button iconOnly variant="ghost" aria-label="Search pages" onClick={() => { setCollapsed(false); onCollapsedChange?.(false); window.requestAnimationFrame(() => filter.current?.focus()) }}><Search size={iconSize.lg} aria-hidden="true" /></Button>
              </Tooltip>
              {groups.map((g, i) => {
                const Icon = railIcons[i] ?? Folder
                const active = g === group
                return (
                  <Tooltip key={g.title} content={g.title} side="right">
                    <Button iconOnly variant="ghost" className={styles.railButton} aria-label={g.title} aria-current={active ? 'true' : undefined} onClick={() => open(g.pages[0].id)}><Icon size={iconSize.lg} aria-hidden="true" /></Button>
                  </Tooltip>
                )
              })}
            </nav>
          ) : treePanel}
        </aside>
      )}

      <div className={styles.main}>
        <div className={styles.bar}>
          <Button iconOnly variant="ghost" size="sm" aria-label={narrow ? (treeOpen ? 'Hide navigation' : 'Show navigation') : rail ? 'Expand navigation' : 'Collapse navigation'} aria-expanded={narrow ? treeOpen : !rail} aria-keyshortcuts="[" onClick={fold}><PanelLeft size={iconSize.md} aria-hidden="true" /></Button>
          {wide ? (
            <p className={styles.crumbs}><span>{group?.title}</span><span aria-hidden="true">/</span><span className={styles.crumbPage}>{meta.title}</span></p>
          ) : (
            // reuse-ok: the whole bar is one disclosure hit area with a truncating heading
            <button type="button" className={styles.outlineToggle} aria-expanded={outlineOpen} aria-controls={`${uid}-outline`} onClick={() => setOutlineOpen(!outlineOpen)}>
              <List size={iconSize.md} aria-hidden="true" />
              <span className={styles.outlineLabel}>On this page</span>
              <span className={styles.outlineCurrent}><TextMorph>{current}</TextMorph></span>
              <ChevronDown size={iconSize.sm} className={cx(styles.chev, outlineOpen && styles.flip)} aria-hidden="true" />
            </button>
          )}
          <CopyButton value={`https://docs.northline.example/${meta.id}`} label="Copy link to this page" iconOnly />
        </div>
        <AnimatePresence initial={false}>
          {narrow && treeOpen && (
            <motion.div key="tree" className={styles.drawer} {...collapse}>{treePanel}</motion.div>
          )}
          {!wide && outlineOpen && (
            <motion.nav key="outline" id={`${uid}-outline`} aria-label="Sections on this page" className={styles.drawer} {...collapse}><div className={styles.drawerPad}>{outline}</div></motion.nav>
          )}
        </AnimatePresence>

        <div className={styles.body}>
          <div ref={scroller} className={styles.scroller} onScroll={spy} onWheel={release} onTouchStart={release} onPointerDown={release} onKeyDown={release} tabIndex={-1}>
            <motion.article key={meta.id} className={styles.article} {...enter} initial={pageId === initial && !status ? false : enter.initial}>
              <h1 className={styles.title}>{meta.title}</h1>
              <p className={styles.lead}>{doc.description}</p>
              <p className={styles.byline}>
                <Avatar name="Mina Rahal" size="sm" />
                <span>Mina Rahal, updated 18 June{versions.length > 0 && <>, {version}</>}</span>
              </p>
              {doc.sections.map((s) => (
                <section key={s.heading} className={styles.section}>
                  <h2 id={`${uid}-${meta.id}-${slug(s.heading)}`} data-heading="" className={styles.h2}>{s.heading}</h2>
                  {s.paragraphs.map((p) => <p key={p} className={styles.p}>{inline(p)}</p>)}
                  {s.code && <CodeBlock code={s.code.code} filename={s.code.filename} language={s.code.language} />}
                </section>
              ))}
              <nav className={styles.pager} aria-label="Previous and next page">
                {previous && (
                  // reuse-ok: a two line previous page card; Button centres one label
                  <button type="button" className={styles.pageCard} onClick={() => open(previous.id)}>
                    <span className={styles.pageHint}><ArrowLeft size={iconSize.sm} aria-hidden="true" /> Previous</span>
                    <span>{previous.title}</span>
                  </button>
                )}
                {next && (
                  // reuse-ok: a two line next page card; Button centres one label
                  <button type="button" className={cx(styles.pageCard, styles.next)} onClick={() => open(next.id)}>
                    <span className={styles.pageHint}>Next <ArrowRight size={iconSize.sm} aria-hidden="true" /></span>
                    <span>{next.title}</span>
                  </button>
                )}
              </nav>
            </motion.article>
          </div>
          {wide && (
            <nav className={styles.margin} aria-label="Sections on this page">
              <span className={styles.marginLabel}>On this page</span>
              {outline}
            </nav>
          )}
        </div>
      </div>
      <p className={styles.srOnly} role="status" aria-live="polite">{q ? `${count} ${count === 1 ? 'page matches' : 'pages match'}` : status}</p>
    </div>
  )
}
