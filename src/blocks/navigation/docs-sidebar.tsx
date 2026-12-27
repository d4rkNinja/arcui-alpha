'use client'
import { iconSize } from '../../design-system/tokens/tokens'
import { AnimatePresence, motion } from 'motion/react'
import { BookOpen, Bug, ChevronDown, ChevronRight, Droplets, FileCode, Flower2, Folder, List, PanelLeft, Search, Sprout, type LucideIcon } from 'lucide-react'
import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Button } from '../../components/actions/button/button'
import { CopyButton } from '../../components/actions/copy-button/copy-button'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { Avatar } from '../../components/data-display/avatar/avatar'
import { Tooltip } from '../../components/overlays/tooltip/tooltip'
import { TextMorph } from '../../components/typography/text-morph/text-morph'
import { GlideHighlight } from '../../design-system/motion/indicator'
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
  { title: 'Starting out', pages: [{ id: 'bench-basics', title: 'Bench basics', headings: ['Read a bench label', 'The daily walk'] }, { id: 'soil-mixes', title: 'Soil mixes', headings: ['Peat free blends', 'Grit and bark'] }] },
  { title: 'Propagation', pages: [{ id: 'seed-trays', title: 'Seed trays', headings: ['Sowing depth', 'Germination checks'] }, { id: 'cuttings', title: 'Cuttings', headings: ['Taking a cutting', 'Rooting powder'] }, { id: 'hardening-off', title: 'Hardening off', headings: ['Why seedlings need it', 'A seven day schedule', 'Record each batch'] }] },
  { title: 'Watering', pages: [{ id: 'schedules', title: 'Schedules', headings: ['The morning round', 'Dry spells'] }, { id: 'hard-water', title: 'Hard water', headings: ['Test the supply', 'Rainwater tanks'] }] },
  { title: 'Pests', pages: [{ id: 'aphids', title: 'Aphids', headings: ['Spot early signs', 'Predator insects'] }, { id: 'fungus-gnats', title: 'Fungus gnats', headings: ['Sticky traps', 'Drying the top layer'] }] },
  { title: 'Records', pages: [{ id: 'batch-labels', title: 'Batch labels', headings: ['Label fields', 'Printing a sheet'] }, { id: 'stock-counts', title: 'Stock counts', headings: ['The weekly count', 'Recording losses'] }] },
]
const railIcons: LucideIcon[] = [BookOpen, Sprout, Droplets, Bug, Flower2]
const versions = ['Spring 2026', 'Autumn 2025', 'Spring 2025']

const hardening: DocPage = {
  description: 'Move young plants from the heated house to open benches in small steps, so the first cold night does not undo six weeks of growing.',
  sections: [
    { heading: 'Why seedlings need it', blocks: [
      { kind: 'p', segs: ['Plants raised under glass have thin leaf skin and soft stems. Wind, direct sun and a drop in temperature all arrive at once when they go outside, and a tray can scorch in an afternoon.'] },
      { kind: 'code', title: 'Schedule card', lang: 'log', code: 'Batch: TOM-0412\nDay 1: 2 hours in open shade\nDay 3: 4 hours, morning sun\nDay 7: outside all day and night' },
    ] },
    { heading: 'A seven day schedule', blocks: [
      { kind: 'p', segs: ['Stand the trays on the north bench first. Add two hours a day and watch the leaves. Curling at the edges means the tray goes back under cover for a day, with the step count kept as ', { code: 'day_held' }, '.'] },
      { kind: 'p', segs: ['Water before the trays go out, not while they are outside. Wet leaves in low sun burn.'] },
    ] },
    { heading: 'Record each batch', blocks: [
      { kind: 'p', segs: ['Log the batch when it leaves the house, not when it comes back. A late entry hides how long the tray really stood in the cold.'] },
      { kind: 'code', title: 'tray-log.ts', lang: 'ts', code: 'const batch = fernhollow.batches.record({\n  tray: "T-18",\n  sown: "2026-03-02",\n  cells: 72,\n})\n\n// Recheck any batch that stood outside below 8 degrees.\nif (batch.coldHours > 0) throw new Error("recheck")' },
      { kind: 'p', segs: ['The call throws when a batch has cold hours, so catch it and move the tray to the ', { code: 'recheck' }, ' bench.'] },
    ] },
  ],
}
const content: Record<string, DocPage> = { 'hardening-off': hardening }

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-')
const pageFor = (id: string, title: string, headings: string[]): DocPage =>
  content[id] ?? {
    description: `Notes on ${title.toLowerCase()} for the potting shed. Sample text.`,
    sections: headings.map((h) => ({ heading: h, blocks: [{ kind: 'p', segs: [`This part covers ${h.toLowerCase()} under ${title.toLowerCase()}. Swap in your own growing notes.`] }, { kind: 'p', segs: ['Every page lists its headings in the chapter strip so readers can jump between them.'] }] })),
  }

function highlight(code: string, lang: string): ReactNode[] {
  const rx = lang === 'log' ? /(^[\w-]+(?=:))|(\b\d+\b)/gm : /(\/\/.*$)|("[^"]*")|\b(const|if|throw|new|await|return)\b|(\b\d+\b)/gm
  const out: ReactNode[] = []
  let last = 0
  for (const m of code.matchAll(rx)) {
    const i = m.index ?? 0
    if (i > last) out.push(code.slice(last, i))
    const kind = lang === 'log' ? (m[1] ? 'key' : 'num') : m[1] ? 'com' : m[2] ? 'str' : m[3] ? 'kw' : 'num'
    out.push(<span key={i} className={styles[kind]}>{m[0]}</span>)
    last = i + m[0].length
  }
  out.push(code.slice(last))
  return out
}

/** A growing handbook layout: a header band with the navigation fold, a copy link button and an inline edition picker, a filtering page tree that folds to a rail, a right margin index that follows the scroll, and code set beside the paragraph it belongs to. Sample content. */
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
  const uid = useId()
  const root = useRef<HTMLDivElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const filter = useRef<HTMLInputElement>(null)
  const tree = useRef<HTMLDivElement>(null)
  const editionToggle = useRef<HTMLButtonElement>(null)
  const pages = groups.flatMap((g) => g.pages)
  const fallback = pages.find((p) => p.id === 'hardening-off') ?? pages[0]
  const [pageId, setPageId] = useState(fallback.id)
  const [heading, setHeading] = useState(0)
  const [collapsed, setCollapsed] = useState(defaultCollapsed)
  const [width, setWidth] = useState(613)
  const [treeOpen, setTreeOpen] = useState(false)
  const [outlineOpen, setOutlineOpen] = useState(false)
  const [editionOpen, setEditionOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [closed, setClosed] = useState<string[]>([])
  const [version, setVersion] = useState(versions[0])
  const [status, setStatus] = useState('')
  const narrow = width < 480
  const wide = width >= 960
  const rail = collapsed && !narrow
  const meta = pages.find((p) => p.id === pageId) ?? fallback
  const doc = pageFor(meta.id, meta.title, meta.headings)
  const current = doc.sections[Math.min(heading, doc.sections.length - 1)]?.heading ?? ''
  const q = query.trim().toLowerCase()
  const activeGroup = groups.findIndex((g) => g.pages.some((p) => p.id === pageId))
  const spring = reduced ? transitions.instant : transitions.layout
  const fold$ = reduced ? transitions.instant : transitions.collapse
  const foldIn = reduced ? false as const : { height: 0, opacity: 0 }
  const foldOut = reduced ? { opacity: 0, transition: transitions.instant } : { height: 0, opacity: 0 }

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
      <div ref={tree} className={styles.tree} onKeyDown={onTreeKey}>
        {shown.map((g) => {
          const isOpen = !!q || !closed.includes(g.title)
          return (
            <div key={g.title} className={styles.treeGroup}>
              {/* reuse-ok: full-width left-aligned tree row; Button centres one label */}
              <button type="button" data-nav="" data-group={g.title} className={styles.groupButton} aria-expanded={isOpen} onClick={() => setClosed(isOpen ? [...closed, g.title] : closed.filter((x) => x !== g.title))}>
                <ChevronRight size={iconSize.sm} className={cx(styles.chev, isOpen && styles.chevOpen)} aria-hidden="true" />{g.title}
              </button>
              <AnimatePresence initial={false}>
                {isOpen && (
                  <motion.ul className={styles.pageList} initial={foldIn} animate={{ height: 'auto', opacity: 1 }} exit={foldOut} transition={fold$}>
                    {g.pages.map((p) => (
                      // reuse-ok: full-width truncating tree row; Button centres one label
                      <li key={p.id}><button type="button" data-nav="" className={styles.pageButton} aria-current={p.id === pageId ? 'page' : undefined} onClick={() => open(p.id)}>{p.title}</button></li>
                    ))}
                  </motion.ul>
                )}
              </AnimatePresence>
            </div>
          )
        })}
        {count === 0 && <p className={styles.none}>No pages match that name.</p>}
      </div>
    </div>
  )

  const outline = (
    <div className={styles.outline}>
      <ul className={styles.outlineList}>
      {doc.sections.map((s, i) => (
        <li key={s.heading} className={styles.outlineItem}>
          {/* reuse-ok: full-width index row that may wrap; Button keeps one centred line */}
          <button type="button" className={styles.outlineButton} aria-current={i === heading ? 'location' : undefined} onClick={() => jump(i)}>{s.heading}</button>
        </li>
      ))}
    </ul>
      <GlideHighlight selector='[aria-current="location"]' className={styles.glide} />
    </div>
  )

  return (
    <div ref={root} className={cx(styles.root, className)} data-house="">
      <header className={styles.top}>
        <Button iconOnly variant="ghost" className={styles.fold} aria-label={narrow ? (treeOpen ? 'Hide navigation' : 'Show navigation') : rail ? 'Expand navigation' : 'Collapse navigation'} aria-expanded={narrow ? treeOpen : !rail} aria-keyshortcuts="[" onClick={fold}><PanelLeft size={iconSize.lg} /></Button>
        <span className={styles.brand}>Fernhollow growing handbook</span>
        <CopyButton value={`https://handbook.fernhollow.example/${meta.id}`} label="Copy link" iconOnly />
        <Button ref={editionToggle} variant="secondary" className={styles.edition} aria-expanded={editionOpen} aria-controls={`${uid}-editions`} onClick={() => setEditionOpen((o) => !o)}>
          <span className={styles.editionLabel}>Edition</span>
          <span className={styles.editionValue}>{version}</span>
          <ChevronDown size={iconSize.sm} className={cx(styles.chev, editionOpen && styles.flip)} aria-hidden="true" />
        </Button>
      </header>
      <AnimatePresence initial={false}>
        {editionOpen && (
          <motion.div id={`${uid}-editions`} className={styles.editions} initial={foldIn} animate={{ height: 'auto', opacity: 1 }} exit={foldOut} transition={fold$}>
            <div className={styles.editionSet} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setEditionOpen(false); editionToggle.current?.focus() } }}>
              <SegmentedControl
                label="Handbook edition"
                value={version}
                onValueChange={(v) => { setVersion(v); setStatus(`Edition ${v}`) }}
                options={versions.map((v, i) => ({ value: v, label: v, accessory: i === 0 ? <span className={styles.latest}>Newest</span> : undefined }))}
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className={styles.shell}>
        {!narrow && (
          <motion.aside className={styles.side} aria-label="Handbook pages" initial={false} animate={{ width: rail ? 64 : 256 }} transition={spring}>
            {rail ? (
              <nav className={styles.rail} aria-label="Handbook parts">
                <Tooltip content="Search" side="right">
                  <Button iconOnly variant="ghost" className={styles.railButton} aria-label="Search pages" onClick={() => { setCollapsed(false); window.requestAnimationFrame(() => filter.current?.focus()) }}><Search size={iconSize.lg} /></Button>
                </Tooltip>
                {groups.map((g, i) => {
                  const Icon = railIcons[i] ?? Folder
                  return (
                    <Tooltip key={g.title} content={g.title} side="right">
                      <Button iconOnly variant="ghost" className={styles.railButton} data-active={i === activeGroup || undefined} aria-label={g.title} aria-current={i === activeGroup ? 'true' : undefined} onClick={() => open(g.pages[0].id)}><Icon size={iconSize.lg} /></Button>
                    </Tooltip>
                  )
                })}
              </nav>
            ) : treePanel}
          </motion.aside>
        )}

        <div className={styles.main}>
          {!wide && (
            <div className={styles.bar}>
              {/* reuse-ok: the whole bar is one disclosure hit area with a truncating heading */}
              <button type="button" className={styles.outlineToggle} aria-expanded={outlineOpen} aria-controls={`${uid}-outline`} onClick={() => setOutlineOpen(!outlineOpen)}>
                <List size={iconSize.md} aria-hidden="true" />
                <span className={styles.outlineLabel}>Jump to</span>
                <span className={styles.outlineCurrent}><TextMorph>{current}</TextMorph></span>
                <ChevronDown size={iconSize.sm} className={cx(styles.chev, outlineOpen && styles.flip)} aria-hidden="true" />
              </button>
            </div>
          )}
          <AnimatePresence initial={false}>
            {narrow && treeOpen && (
              <motion.div className={styles.drawer} initial={foldIn} animate={{ height: 'auto', opacity: 1 }} exit={foldOut} transition={fold$}>{treePanel}</motion.div>
            )}
            {!wide && outlineOpen && (
              <motion.nav id={`${uid}-outline`} aria-label="Sections on this page" className={styles.drawer} initial={foldIn} animate={{ height: 'auto', opacity: 1 }} exit={foldOut} transition={fold$}>{outline}</motion.nav>
            )}
          </AnimatePresence>

          <div className={styles.body}>
          <div ref={scroller} className={styles.scroller} onScroll={spy}>
            <AnimatePresence mode="wait" initial={false}>
              <motion.article key={meta.id} className={styles.article} initial={reduced ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: reduced ? transitions.instant : transitions.exit }} transition={reduced ? transitions.instant : transitions.enter}>
                <h1 className={styles.title}>{meta.title}</h1>
                <p className={styles.lead}>{doc.description}</p>
                {doc.sections.map((s) => (
                  <section key={s.heading} className={styles.section}>
                    <h2 id={`${uid}-${meta.id}-${slug(s.heading)}`} data-heading="" className={styles.h2}>{s.heading}</h2>
                    {s.blocks.map((b, i) => b.kind === 'p' ? (
                      <p key={i} className={styles.p}>{b.segs.map((seg, j) => typeof seg === 'string' ? seg : <code key={j} className={styles.inline}>{seg.code}</code>)}</p>
                    ) : (
                      <figure key={i} className={styles.code}>
                        <pre className={styles.pre} tabIndex={0} aria-label={`${b.title} code`}><code>{highlight(b.code, b.lang)}</code></pre>
                        <figcaption className={styles.codeFoot}>
                          <FileCode size={iconSize.md} aria-hidden="true" /><span className={styles.codeTitle}>{b.title}</span><span className={styles.codeLang}>{b.lang}</span>
                          <span className={styles.codeCopy}><CopyButton value={b.code} label={`Copy ${b.title}`} iconOnly /></span>
                        </figcaption>
                      </figure>
                    ))}
                  </section>
                ))}
                <footer className={styles.record}>
                  <dl className={styles.recordList}>
                    <div className={styles.recordCell}>
                      <dt>Author</dt>
                      <dd><Avatar name="Tamsin Ardley" src={v2Avatar('Tamsin Ardley')} size="sm" />Tamsin Ardley</dd>
                    </div>
                    <div className={styles.recordCell}>
                      <dt>Checked on</dt>
                      <dd>2 Oct 2026</dd>
                    </div>
                    <div className={styles.recordCell}>
                      <dt>Edition</dt>
                      <dd><TextMorph>{version}</TextMorph></dd>
                    </div>
                  </dl>
                </footer>
              </motion.article>
            </AnimatePresence>
          </div>
          {wide && (
            <nav className={styles.margin} aria-label="Sections on this page">
              <span className={styles.marginLabel}>On this page</span>
              {outline}
            </nav>
          )}
          </div>
        </div>
      </div>
      <p className={styles.srOnly} role="status" aria-live="polite">{q ? `${count} ${count === 1 ? 'page matches' : 'pages match'}` : status}</p>
    </div>
  )
}
