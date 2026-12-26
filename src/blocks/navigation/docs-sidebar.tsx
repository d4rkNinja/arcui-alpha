'use client'
import * as Menu from '@radix-ui/react-dropdown-menu'
import { AnimatePresence, motion } from 'motion/react'
import { Check, ChevronDown, ChevronRight, Code, FileCode, Folder, List, Package, PanelLeft, Rocket, Search, Wallet, Webhook, type LucideIcon } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { CopyButton } from '../../components/actions/copy-button/copy-button'
import { Avatar } from '../../components/data-display/avatar/avatar'
import { Tooltip } from '../../components/overlays/tooltip/tooltip'
import { TextMorph } from '../../components/typography/text-morph/text-morph'
import { transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import { cx } from '../../utilities/cx'
import styles from './docs-sidebar.module.css'

export type DocGroup = { title: string; pages: { id: string; title: string; headings: string[] }[] }

type Seg = string | { code: string }
type Block = { kind: 'p'; segs: Seg[] } | { kind: 'code'; title: string; lang: string; code: string }
type DocPage = { description: string; sections: { heading: string; blocks: Block[] }[] }

const sample: DocGroup[] = [
  { title: 'Get started', pages: [{ id: 'quickstart', title: 'Quickstart', headings: ['Create an account', 'Make your first request'] }, { id: 'auth', title: 'Authentication', headings: ['API keys', 'Rotating keys'] }] },
  { title: 'SDKs', pages: [{ id: 'install', title: 'Install an SDK', headings: ['Choose a language', 'Initialize the client'] }, { id: 'errors', title: 'Error handling', headings: ['Error types', 'Retries'] }] },
  { title: 'Payments', pages: [{ id: 'create', title: 'Create a payment', headings: ['Amounts', 'Confirm a payment'] }, { id: 'refunds', title: 'Refunds', headings: ['Full refunds', 'Partial refunds'] }] },
  { title: 'Webhooks', pages: [{ id: 'endpoints', title: 'Endpoints', headings: ['Add an endpoint', 'Choose events'] }, { id: 'verify-signatures', title: 'Verify signatures', headings: ['How signing works', 'Find your signing secret', 'Verify with the SDK'] }, { id: 'retries', title: 'Retries', headings: ['Retry schedule', 'Respond quickly'] }] },
  { title: 'API reference', pages: [{ id: 'payments-api', title: 'Payments API', headings: ['Create', 'Retrieve'] }, { id: 'webhooks-api', title: 'Webhooks API', headings: ['List endpoints', 'Delete an endpoint'] }] },
]
const railIcons: LucideIcon[] = [Rocket, Package, Wallet, Webhook, Code]
const versions = ['2026-09', '2026-06', '2025-12']

const signed: DocPage = {
  description: 'Check that Halden sent the request and its contents are unchanged.',
  sections: [
    { heading: 'How signing works', blocks: [
      { kind: 'p', segs: ['Each request carries a ', { code: 'Halden-Signature' }, ' header with a timestamp and an HMAC-SHA256 signature. The signature covers the timestamp and the raw request body, computed with your endpoint’s signing secret.'] },
      { kind: 'code', title: 'Request header', lang: 'http', code: 'Halden-Signature: t=1758451200,v1=5257a869e7ecebeda32affa62cdca3fa51cad7e77a0e56ff536d0ce8e108d8bd' },
    ] },
    { heading: 'Find your signing secret', blocks: [
      { kind: 'p', segs: ['Each endpoint has its own secret that starts with ', { code: 'whsec_' }, '. You’ll find it under Developers → Webhooks, in the endpoint’s details.'] },
      { kind: 'p', segs: ['Rolling a secret keeps the previous one valid for 24 hours, so events sent during a deploy still verify.'] },
    ] },
    { heading: 'Verify with the SDK', blocks: [
      { kind: 'p', segs: ['Pass the raw body, not parsed JSON. Parsing and serializing again changes the whitespace, and the signature no longer matches.'] },
      { kind: 'code', title: 'verify.ts', lang: 'ts', code: 'const event = halden.webhooks.verify(\n  rawBody,\n  request.headers["halden-signature"],\n  process.env.HALDEN_WEBHOOK_SECRET,\n)\n\n// Reject anything older than five minutes.\nif (Date.now() / 1000 - event.timestamp > 300) throw new Error("stale")' },
      { kind: 'p', segs: ['The call throws when the signature does not match, so wrap it and answer with a ', { code: '400' }, ' status.'] },
    ] },
  ],
}
const content: Record<string, DocPage> = { 'verify-signatures': signed }

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-')
const pageFor = (id: string, title: string, headings: string[]): DocPage =>
  content[id] ?? {
    description: `A short guide to ${title.toLowerCase()}. Sample content.`,
    sections: headings.map((h) => ({ heading: h, blocks: [{ kind: 'p', segs: [`This section covers ${h.toLowerCase()} for ${title.toLowerCase()}. Replace it with your own documentation.`] }, { kind: 'p', segs: ['Each page keeps its headings in the outline so readers can jump between them.'] }] })),
  }

function highlight(code: string, lang: string): ReactNode[] {
  const rx = lang === 'http' ? /(^[\w-]+(?=:))|(\b\d+\b)/gm : /(\/\/.*$)|("[^"]*")|\b(const|if|throw|new|await|return)\b|(\b\d+\b)/gm
  const out: ReactNode[] = []
  let last = 0
  for (const m of code.matchAll(rx)) {
    const i = m.index ?? 0
    if (i > last) out.push(code.slice(last, i))
    const kind = lang === 'http' ? (m[1] ? 'key' : 'num') : m[1] ? 'com' : m[2] ? 'str' : m[3] ? 'kw' : 'num'
    out.push(<span key={i} className={styles[kind]}>{m[0]}</span>)
    last = i + m[0].length
  }
  out.push(code.slice(last))
  return out
}

/** Docs layout: a filtering nav tree that folds to a rail, a version switcher, scroll-spied outline and code blocks. Sample content. */
export function DocsSidebar({ groups = sample, className, defaultCollapsed = true, onCollapsedChange }: {
  /** Navigation tree. Pages without written content get generated sample text. */
  groups?: DocGroup[]
  /** Extra class on the root element. */
  className?: string
  /** Start with the navigation folded to its icon rail. */
  defaultCollapsed?: boolean
  /** Called when the navigation folds or unfolds, from the toggle or the [ key. */
  onCollapsedChange?: (collapsed: boolean) => void
}) {
  const reduced = useReducedMotion()
  const root = useRef<HTMLDivElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const filter = useRef<HTMLInputElement>(null)
  const tree = useRef<HTMLDivElement>(null)
  const pages = groups.flatMap((g) => g.pages)
  const fallback = pages.find((p) => p.id === 'verify-signatures') ?? pages[0]
  const [pageId, setPageId] = useState(fallback.id)
  const [heading, setHeading] = useState(0)
  const [collapsed, setCollapsed] = useState(defaultCollapsed)
  const [width, setWidth] = useState(613)
  const [treeOpen, setTreeOpen] = useState(false)
  const [outlineOpen, setOutlineOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [closed, setClosed] = useState<string[]>([])
  const [version, setVersion] = useState(versions[0])
  const [status, setStatus] = useState('')
  const narrow = width < 480
  const wide = width >= 1000
  const rail = collapsed && !narrow
  const meta = pages.find((p) => p.id === pageId) ?? fallback
  const doc = pageFor(meta.id, meta.title, meta.headings)
  const current = doc.sections[Math.min(heading, doc.sections.length - 1)]?.heading ?? ''
  const q = query.trim().toLowerCase()
  const activeGroup = groups.findIndex((g) => g.pages.some((p) => p.id === pageId))
  const spring = reduced ? { duration: 0 } : transitions.layout

  useEffect(() => {
    const node = root.current
    if (!node || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => entry && setWidth(entry.contentRect.width))
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  const fold = useCallback(() => {
    if (narrow) { setTreeOpen((o) => !o); return }
    setCollapsed((c) => !c)
  }, [narrow])
  const foldRef = useRef(fold)
  useEffect(() => { foldRef.current = fold })
  const first = useRef(true)
  useEffect(() => { if (first.current) { first.current = false; return } onCollapsedChange?.(collapsed) }, [collapsed, onCollapsedChange])
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== '[' || e.metaKey || e.ctrlKey || e.altKey) return
      const t = e.target as HTMLElement | null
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
  const spy = () => {
    window.cancelAnimationFrame(frame.current)
    frame.current = window.requestAnimationFrame(() => {
      const box = scroller.current
      if (!box) return
      const top = box.getBoundingClientRect().top + 96
      let index = 0
      box.querySelectorAll<HTMLElement>('[data-heading]').forEach((h, i) => { if (h.getBoundingClientRect().top <= top) index = i })
      setHeading(index)
    })
  }
  const jump = (i: number) => {
    setHeading(i)
    setOutlineOpen(false)
    const el = scroller.current?.querySelectorAll<HTMLElement>('[data-heading]')[i]
    el?.scrollIntoView?.({ behavior: reduced ? 'auto' : 'smooth', block: 'start' })
  }
  const open = (id: string) => {
    setPageId(id)
    setHeading(0)
    setOutlineOpen(false)
    if (narrow) setTreeOpen(false)
    if (scroller.current) scroller.current.scrollTop = 0
    const t = pages.find((p) => p.id === id)
    if (t) setStatus(`${t.title} page`)
  }

  const shown = groups.map((g) => ({ ...g, pages: g.pages.filter((p) => p.title.toLowerCase().includes(q)) })).filter((g) => g.pages.length > 0)
  const count = shown.reduce((n, g) => n + g.pages.length, 0)
  const onTreeKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const items = [...(tree.current?.querySelectorAll<HTMLElement>('[data-nav]') ?? [])]
    const i = items.indexOf(document.activeElement as HTMLElement)
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Home' || e.key === 'End') {
      e.preventDefault()
      const next = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : Math.max(0, Math.min(items.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))
      items[next]?.focus()
    }
    const el = document.activeElement as HTMLElement | null
    const title = el?.dataset.group
    if (title && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      e.preventDefault()
      setClosed((c) => (e.key === 'ArrowLeft' ? (c.includes(title) ? c : [...c, title]) : c.filter((x) => x !== title)))
    }
  }

  const treePanel = (
    <div className={styles.treePanel}>
      <Menu.Root>
        <Menu.Trigger asChild>
          <button type="button" className={styles.version} aria-label={`API version ${version}`}><span>Version</span><span className={styles.versionValue}>{version}</span><ChevronDown size={14} aria-hidden="true" /></button>
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Content className={styles.menu} align="start" sideOffset={6}>
            <Menu.RadioGroup value={version} onValueChange={(v) => { setVersion(v); setStatus(`Version ${v}`) }}>
              {versions.map((v, i) => (
                <Menu.RadioItem key={v} value={v} className={styles.menuItem}>{v}{i === 0 && <span className={styles.latest}>Latest</span>}<Menu.ItemIndicator className={styles.tick}><Check size={14} /></Menu.ItemIndicator></Menu.RadioItem>
              ))}
            </Menu.RadioGroup>
          </Menu.Content>
        </Menu.Portal>
      </Menu.Root>
      <label className={styles.filter}>
        <Search size={16} aria-hidden="true" />
        <input ref={filter} type="search" className={styles.filterInput} aria-label="Filter pages" placeholder="Filter pages" value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape' && query) { e.preventDefault(); setQuery('') }
            if (e.key === 'Enter' && shown[0]) { e.preventDefault(); open(shown[0].pages[0].id) }
            if (e.key === 'ArrowDown') { e.preventDefault(); tree.current?.querySelector<HTMLElement>('[data-nav]')?.focus() }
          }} />
      </label>
      <div ref={tree} className={styles.tree} onKeyDown={onTreeKey}>
        {shown.map((g) => {
          const isOpen = !!q || !closed.includes(g.title)
          return (
            <div key={g.title} className={styles.treeGroup}>
              <button type="button" data-nav="" data-group={g.title} className={styles.groupButton} aria-expanded={isOpen} onClick={() => setClosed(isOpen ? [...closed, g.title] : closed.filter((x) => x !== g.title))}>
                <ChevronRight size={14} className={cx(styles.chev, isOpen && styles.chevOpen)} aria-hidden="true" />{g.title}
              </button>
              <AnimatePresence initial={false}>
                {isOpen && (
                  <motion.ul className={styles.pageList} initial={reduced ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={reduced ? { opacity: 0, transition: { duration: 0 } } : { height: 0, opacity: 0 }} transition={reduced ? { duration: 0 } : transitions.collapse}>
                    {g.pages.map((p) => (
                      <li key={p.id}><button type="button" data-nav="" className={styles.pageButton} aria-current={p.id === pageId ? 'page' : undefined} onClick={() => open(p.id)}>{p.title}</button></li>
                    ))}
                  </motion.ul>
                )}
              </AnimatePresence>
            </div>
          )
        })}
        {count === 0 && <p className={styles.none}>No pages match.</p>}
      </div>
    </div>
  )

  const outline = (
    <ul className={styles.outlineList}>
      {doc.sections.map((s, i) => (
        <li key={s.heading} className={styles.outlineItem}>
          {i === heading && <motion.span layoutId={`${meta.id}-glide`} className={styles.glide} transition={spring} />}
          <button type="button" className={styles.outlineButton} aria-current={i === heading ? 'location' : undefined} onClick={() => jump(i)}>{s.heading}</button>
        </li>
      ))}
    </ul>
  )

  return (
    <div ref={root} className={cx(styles.root, className)}>
      {!narrow && (
        <motion.aside className={styles.side} aria-label="Documentation" initial={false} animate={{ width: rail ? 64 : 256 }} transition={spring}>
          <div className={cx(styles.sideTop, rail && styles.sideTopRail)}>
            <button type="button" className={styles.fold} aria-label={rail ? 'Expand navigation' : 'Collapse navigation'} aria-expanded={!rail} aria-keyshortcuts="[" onClick={fold}><PanelLeft size={18} /></button>
            {rail && (
              <Tooltip content="Search" side="right">
                <button type="button" className={styles.fold} aria-label="Search pages" onClick={() => { setCollapsed(false); window.requestAnimationFrame(() => filter.current?.focus()) }}><Search size={18} /></button>
              </Tooltip>
            )}
          </div>
          {rail ? (
            <nav className={styles.rail} aria-label="Sections">
              {groups.map((g, i) => {
                const Icon = railIcons[i] ?? Folder
                return (
                  <Tooltip key={g.title} content={g.title} side="right">
                    <button type="button" className={styles.railButton} data-active={i === activeGroup || undefined} aria-label={g.title} aria-current={i === activeGroup ? 'true' : undefined} onClick={() => open(g.pages[0].id)}><Icon size={18} /></button>
                  </Tooltip>
                )
              })}
            </nav>
          ) : treePanel}
        </motion.aside>
      )}

      <div className={styles.main}>
        <header className={styles.bar}>
          {narrow && <button type="button" className={styles.fold} aria-label={treeOpen ? 'Hide navigation' : 'Show navigation'} aria-expanded={treeOpen} aria-keyshortcuts="[" onClick={fold}><PanelLeft size={18} /></button>}
          {!wide && (
            <button type="button" className={styles.outlineToggle} aria-expanded={outlineOpen} aria-controls="docs-outline" onClick={() => setOutlineOpen(!outlineOpen)}>
              <List size={16} aria-hidden="true" />
              <span className={styles.outlineLabel}>On this page</span>
              <span className={styles.outlineCurrent}><TextMorph>{current}</TextMorph></span>
              <ChevronDown size={14} className={cx(styles.chev, outlineOpen && styles.flip)} aria-hidden="true" />
            </button>
          )}
        </header>
        <AnimatePresence initial={false}>
          {narrow && treeOpen && (
            <motion.div className={styles.drawer} initial={reduced ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={reduced ? { opacity: 0, transition: { duration: 0 } } : { height: 0, opacity: 0 }} transition={reduced ? { duration: 0 } : transitions.collapse}>{treePanel}</motion.div>
          )}
          {!wide && outlineOpen && (
            <motion.nav id="docs-outline" aria-label="On this page" className={styles.drawer} initial={reduced ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={reduced ? { opacity: 0, transition: { duration: 0 } } : { height: 0, opacity: 0 }} transition={reduced ? { duration: 0 } : transitions.collapse}>{outline}</motion.nav>
          )}
        </AnimatePresence>

        <div className={styles.body}>
          <div ref={scroller} className={styles.scroller} onScroll={spy}>
            <AnimatePresence mode="wait" initial={false}>
              <motion.article key={meta.id} className={styles.article} initial={reduced ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: reduced ? { duration: 0 } : transitions.exit }} transition={reduced ? { duration: 0 } : transitions.enter}>
                <h1 className={styles.title}>{meta.title}</h1>
                <p className={styles.lead}>{doc.description}</p>
                <div className={styles.byline}>
                  <Avatar name="Ava Mitchell" src={v2Avatar('Ava Mitchell')} size="md" />
                  <span className={styles.who}><span className={styles.author}>Ava Mitchell</span><span className={styles.updated}>Updated Sep 18, 2026</span></span>
                  <CopyButton value={`https://docs.halden.example/${meta.id}`} label="Copy link" />
                </div>
                {doc.sections.map((s) => (
                  <section key={s.heading} className={styles.section}>
                    <h2 id={`${meta.id}-${slug(s.heading)}`} data-heading="" className={styles.h2}>{s.heading}</h2>
                    {s.blocks.map((b, i) => b.kind === 'p' ? (
                      <p key={i} className={styles.p}>{b.segs.map((seg, j) => typeof seg === 'string' ? seg : <code key={j} className={styles.inline}>{seg.code}</code>)}</p>
                    ) : (
                      <figure key={i} className={styles.code}>
                        <figcaption className={styles.codeHead}>
                          <FileCode size={16} aria-hidden="true" /><span className={styles.codeTitle}>{b.title}</span><span className={styles.codeLang}>{b.lang}</span>
                          <span className={styles.codeCopy}><CopyButton value={b.code} label={`Copy ${b.title}`} iconOnly /></span>
                        </figcaption>
                        <pre className={styles.pre} tabIndex={0} aria-label={`${b.title} code`}><code>{highlight(b.code, b.lang)}</code></pre>
                      </figure>
                    ))}
                  </section>
                ))}
              </motion.article>
            </AnimatePresence>
          </div>
          {wide && (
            <nav className={styles.outline} aria-label="On this page">
              <h2 className={styles.outlineTitle}>On this page</h2>
              {outline}
            </nav>
          )}
        </div>
      </div>
      <p className={styles.srOnly} role="status" aria-live="polite">{q ? `${count} ${count === 1 ? 'page matches' : 'pages match'}` : status}</p>
    </div>
  )
}
