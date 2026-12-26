'use client'
import * as Dialog from '@radix-ui/react-dialog'
import { AnimatePresence, LayoutGroup, motion } from 'motion/react'
import { AlertTriangle, ArrowLeft, ArrowRight, BookOpen, Braces, CalendarDays, Check, ChevronRight, CircleAlert, Copy, CreditCard, ExternalLink, FileText, Info, Lightbulb, Menu, PanelLeft, PanelRight, Search, Server, Shield, Sparkles, ThumbsDown, ThumbsUp, Zap, type LucideIcon } from 'lucide-react'
import { Fragment, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { transitions } from '../design-system/motion/presets'
import { duration, easing } from '../design-system/tokens/tokens'
import { useReducedMotion } from '../hooks/use-reduced-motion'
import { useTimeout } from '../hooks/use-timers'
import { cx } from '../utilities/cx'
import { useCopyFeedback } from '../utilities/arc/use-copy-feedback'
import DropdownMenu from '../components/overlays/dropdown-menu/dropdown-menu'
import { sampleProduct, sampleSections, sampleVersions, type DocsBlock, type DocsLanguage, type DocsPage, type DocsProduct, type DocsSection, type DocsVersion } from './docs-website-data'
import s from './docs-website.module.css'

export type { DocsBlock, DocsLanguage, DocsPage, DocsProduct, DocsSection, DocsVersion } from './docs-website-data'
export { sampleSections, sampleVersions, sampleProduct } from './docs-website-data'

export interface DocsFeedback {
  pageId: string
  helpful: boolean
  comment?: string
}

interface Entry {
  page: DocsPage
  section: DocsSection
  trail: DocsPage[]
}

type Layout = 'wide' | 'mid' | 'narrow'

const languageLabel: Record<DocsLanguage, string> = { curl: 'cURL', typescript: 'TypeScript', python: 'Python', json: 'JSON', bash: 'Bash' }
const pageIcon: Record<string, LucideIcon> = { introduction: BookOpen, quickstart: Zap, authentication: Shield, errors: CircleAlert, 'accept-payment': CreditCard, 'node-sdk': Braces, 'python-sdk': Braces, payouts: Server }
const dateFormat = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
const formatDate = (iso: string) => dateFormat.format(new Date(`${iso}T00:00:00Z`))

function prune(pages: DocsPage[], version: string): DocsPage[] {
  return pages.filter((p) => !p.addedIn || p.addedIn <= version).map((p) => (p.children ? { ...p, children: prune(p.children, version) } : p))
}
const hasEndpoint = (pages: DocsPage[]): boolean => pages.some((p) => !!p.endpoint || (p.children ? hasEndpoint(p.children) : false))
function flatten(sections: DocsSection[]): Entry[] {
  const out: Entry[] = []
  const walk = (pages: DocsPage[], section: DocsSection, trail: DocsPage[]) =>
    pages.forEach((page) => {
      out.push({ page, section, trail })
      if (page.children) walk(page.children, section, [...trail, page])
    })
  sections.forEach((section) => walk(section.pages, section, []))
  return out
}
const headingsOf = (page: DocsPage) => page.blocks.filter((b): b is Extract<DocsBlock, { type: 'heading' }> => b.type === 'heading')

/* Inline text: `code` and [label](page-id#heading-id). */
function Inline({ text, onLink }: { text: string; onLink: (page: string, heading?: string) => void }) {
  return (
    <>
      {text.split(/(`[^`]+`|\[[^\]]+\]\([^)]+\))/g).map((part, i) => {
        if (part.startsWith('`') && part.endsWith('`') && part.length > 1) return <code key={i} className={s.inlineCode}>{part.slice(1, -1)}</code>
        const link = /^\[([^\]]+)\]\(([^)#]+)(?:#([^)]+))?\)$/.exec(part)
        if (link) {
          return (
            <a key={i} className={s.link} href={`#${link[2]}`} onClick={(e) => { e.preventDefault(); onLink(link[2], link[3]) }}>
              {link[1]}
            </a>
          )
        }
        return <Fragment key={i}>{part}</Fragment>
      })}
    </>
  )
}

/* One regular expression pass per line. */
const tokens = /("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')|(#.*$|\/\/.*$)|\b(const|await|import|from|new|return|async|def|print|let|var|curl|true|false|null)\b|(\b\d+(?:\.\d+)?\b)|((?<=\s)(?:--[a-z-]+|-[a-zA-Z])(?=\s|$))/g
function highlight(line: string): ReactNode[] {
  const out: ReactNode[] = []
  let last = 0
  for (const m of line.matchAll(tokens)) {
    const at = m.index ?? 0
    if (at > last) out.push(line.slice(last, at))
    const kind = m[1] ? 'str' : m[2] ? 'com' : m[3] ? 'key' : m[4] ? 'num' : 'flag'
    out.push(<span key={at} className={s[kind]}>{m[0]}</span>)
    last = at + m[0].length
  }
  if (last < line.length) out.push(line.slice(last))
  return out
}

function CodeSample({ block, uid, language, onLanguage, version, onCopy, kbd }: { block: Extract<DocsBlock, { type: 'code' }>; uid: string; language: DocsLanguage; onLanguage: (l: DocsLanguage, fromKey: boolean) => void; version: string; onCopy: () => void; kbd: boolean }) {
  const reduced = useReducedMotion()
  const { state, copy } = useCopyFeedback()
  const langs = Object.keys(block.samples) as DocsLanguage[]
  const active = langs.includes(language) ? language : langs[0]
  const code = (block.samples[active] ?? '').replaceAll('{{version}}', version)
  const lines = code.split('\n')
  const marks = Array.isArray(block.highlight) ? block.highlight : block.highlight?.[active] ?? []
  const tabs = useRef<(HTMLButtonElement | null)[]>([])
  const key = (e: KeyboardEvent, i: number) => {
    const to = e.key === 'ArrowRight' ? (i + 1) % langs.length : e.key === 'ArrowLeft' ? (i - 1 + langs.length) % langs.length : e.key === 'Home' ? 0 : e.key === 'End' ? langs.length - 1 : -1
    if (to < 0) return
    e.preventDefault()
    onLanguage(langs[to], true)
    tabs.current[to]?.focus()
  }
  return (
    <div className={s.code}>
      <div className={s.codeBar}>
        {langs.length > 1 ? (
          <div className={s.tabs} role="tablist" aria-label="Language">
            <LayoutGroup id={`${uid}-tabs`}>
              {langs.map((l, i) => (
                <button key={l} ref={(n) => { tabs.current[i] = n }} type="button" role="tab" id={`${uid}-tab-${l}`} aria-selected={l === active} aria-controls={`${uid}-panel`} tabIndex={l === active ? 0 : -1} className={s.tab} onClick={() => onLanguage(l, false)} onKeyDown={(e) => key(e, i)}>
                  {l === active && <motion.span layoutId="code-tab" className={s.tabFill} transition={reduced || kbd ? { duration: 0 } : transitions.layout} />}
                  <span className={s.tabLabel}>{languageLabel[l]}</span>
                </button>
              ))}
            </LayoutGroup>
          </div>
        ) : (
          <span className={s.codeLang}>{languageLabel[active]}</span>
        )}
        <button type="button" className={s.iconButton} aria-label={state === 'copied' ? 'Copied' : 'Copy code'} onClick={() => void copy(code, 'code').then((ok) => ok && onCopy())}>
          {state === 'copied' ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
        </button>
      </div>
      <div className={s.codeScroll} role={langs.length > 1 ? 'tabpanel' : 'region'} id={`${uid}-panel`} aria-labelledby={langs.length > 1 ? `${uid}-tab-${active}` : undefined} aria-label={langs.length > 1 ? undefined : `${languageLabel[active]} sample`} tabIndex={0}>
        <pre key={active} className={s.pre}>
          <code>
            {lines.map((line, i) => (
              <span key={i} className={s.line} data-hl={marks.includes(i + 1) || undefined}>{line ? highlight(line) : ' '}{'\n'}</span>
            ))}
          </code>
        </pre>
      </div>
      {marks.length > 0 && <span className={s.srOnly}>Highlighted lines: {marks.join(', ')}</span>}
      <span className={s.srOnly} role="status">{state === 'copied' ? 'Code copied' : ''}</span>
    </div>
  )
}

const calloutMeta = { note: { Icon: Info, label: 'Note' }, warning: { Icon: AlertTriangle, label: 'Warning' }, tip: { Icon: Lightbulb, label: 'Tip' } } as const

function toMarkdown(page: DocsPage, version: string) {
  const out = [`# ${page.title}`, '', page.description, '']
  page.blocks.forEach((b) => {
    if (b.type === 'heading') out.push(`${b.level === 3 ? '###' : '##'} ${b.text}`, '')
    else if (b.type === 'paragraph') out.push(b.text, '')
    else if (b.type === 'list') out.push(...b.items.map((i) => `- ${i}`), '')
    else if (b.type === 'callout') out.push(`> **${b.title ?? calloutMeta[b.tone].label}.** ${b.text}`, '')
    else if (b.type === 'params') out.push(...b.items.map((p) => `- \`${p.name}\` (${p.type}${p.required ? ', required' : ''}): ${p.description}`), '')
    else (Object.keys(b.samples) as DocsLanguage[]).forEach((l) => out.push('```' + (l === 'curl' ? 'bash' : l), (b.samples[l] ?? '').replaceAll('{{version}}', version), '```', ''))
  })
  return out.join('\n')
}

/** Ranks pages, then headings, for the search palette. */
function search(entries: Entry[], query: string) {
  const q = query.trim().toLowerCase()
  type Hit = { key: string; entry: Entry; heading?: { id: string; text: string }; score: number }
  if (!q) return entries.slice(0, 8).map<Hit>((entry) => ({ key: entry.page.id, entry, score: 0 }))
  const hits: Hit[] = []
  entries.forEach((entry) => {
    const t = entry.page.title.toLowerCase()
    const score = t.startsWith(q) ? 4 : t.includes(q) ? 3 : entry.page.description.toLowerCase().includes(q) ? 1 : 0
    if (score) hits.push({ key: entry.page.id, entry, score })
    headingsOf(entry.page).forEach((h) => {
      if (h.text.toLowerCase().includes(q)) hits.push({ key: `${entry.page.id}#${h.id}`, entry, heading: h, score: 2 })
    })
  })
  return hits.sort((a, b) => b.score - a.score).slice(0, 8)
}

function Palette({ open, onOpenChange, entries, onPick, onQuery, restoreFocus }: { open: boolean; onOpenChange: (o: boolean) => void; entries: Entry[]; onPick: (page: string, heading?: string) => void; onQuery?: (q: string) => void; restoreFocus: () => void }) {
  const uid = useId()
  const [query, setQuery] = useState('')
  const [index, setIndex] = useState(0)
  const hits = useMemo(() => search(entries, query), [entries, query])
  const active = Math.min(index, Math.max(0, hits.length - 1))
  const change = (value: string) => {
    setQuery(value)
    setIndex(0)
    onQuery?.(value)
  }
  const pick = (i: number) => {
    const hit = hits[i]
    if (!hit) return
    onOpenChange(false)
    onPick(hit.entry.page.id, hit.heading?.id)
  }
  return (
    <Dialog.Root open={open} onOpenChange={(o) => { onOpenChange(o); if (!o) { setQuery(''); setIndex(0) } }}>
      <Dialog.Portal>
        <Dialog.Overlay className={s.overlay} />
        <Dialog.Content className={s.palette} aria-describedby={undefined} onEscapeKeyDown={(e) => { if (query) { e.preventDefault(); change('') } }} onCloseAutoFocus={(e) => { e.preventDefault(); restoreFocus() }}>
          <Dialog.Title className={s.srOnly}>Search the docs</Dialog.Title>
          <div className={s.paletteInput}>
            <Search size={16} aria-hidden="true" />
            <input
              className={s.paletteField}
              role="combobox"
              aria-expanded="true"
              aria-controls={`${uid}-list`}
              aria-activedescendant={hits.length ? `${uid}-hit-${active}` : undefined}
              aria-label="Search the docs"
              placeholder="Search the docs"
              autoComplete="off"
              value={query}
              onChange={(e) => change(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown') { e.preventDefault(); setIndex((active + 1) % Math.max(1, hits.length)) }
                else if (e.key === 'ArrowUp') { e.preventDefault(); setIndex((active - 1 + hits.length) % Math.max(1, hits.length)) }
                else if (e.key === 'Enter') { e.preventDefault(); pick(active) }
              }}
            />
          </div>
          <ul className={s.hits} role="listbox" id={`${uid}-list`} aria-label="Results">
            {hits.map((h, i) => (
              <li key={h.key} id={`${uid}-hit-${i}`} role="option" aria-selected={i === active} className={s.hit} data-active={i === active || undefined} onPointerMove={() => setIndex(i)} onClick={() => pick(i)}>
                <FileText size={14} aria-hidden="true" />
                <span className={s.hitText}>
                  <span className={s.hitTitle}>{h.heading ? `${h.entry.page.title} › ${h.heading.text}` : h.entry.page.title}</span>
                  {!h.heading && <span className={s.hitSub}>{h.entry.page.description}</span>}
                </span>
                <span className={s.hitSection}>{h.entry.section.label}</span>
              </li>
            ))}
            {hits.length === 0 && <li className={s.empty}>No results for “{query}”.</li>}
          </ul>
          <span className={s.srOnly} role="status" aria-live="polite">{hits.length} {hits.length === 1 ? 'result' : 'results'}</span>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

/** A developer documentation site: nav tree, article with tabbed code, outline, version menu and command search. */
export function DocsWebsite({
  sections = sampleSections,
  versions = sampleVersions,
  product = sampleProduct,
  defaultPage,
  onPageChange,
  defaultVersion,
  onVersionChange,
  defaultLanguage = 'curl',
  onLanguageChange,
  onFeedback,
  onSearch,
  onCopy,
  className,
}: {
  /** The nav tree. Each section has pages, and pages can nest. */
  sections?: DocsSection[]
  /** API versions, newest first. */
  versions?: DocsVersion[]
  /** Name, endpoint host, repo for the edit link and a status line. */
  product?: DocsProduct
  /** The page id shown first, at any depth. */
  defaultPage?: string
  /** Called when a page opens. Sync it to your router. */
  onPageChange?: (pageId: string, page: DocsPage) => void
  /** The version id selected first. */
  defaultVersion?: string
  /** Called when the version changes. */
  onVersionChange?: (versionId: string) => void
  /** The language every tabbed code sample starts on. */
  defaultLanguage?: DocsLanguage
  /** Called when a code tab changes. */
  onLanguageChange?: (language: DocsLanguage) => void
  /** Called when a reader answers whether the page was helpful. */
  onFeedback?: (feedback: DocsFeedback) => void
  /** Called on every keystroke in search. */
  onSearch?: (query: string) => void
  /** Called after copying the page, a code sample or an endpoint URL. */
  onCopy?: (kind: 'page' | 'code' | 'endpoint', pageId: string) => void
  /** Class on the root element. The screen fills its parent's height. */
  className?: string
}) {
  const reduced = useReducedMotion()
  const later = useTimeout()
  const laterJump = useTimeout()
  const uid = useId()
  const root = useRef<HTMLDivElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const sidebar = useRef<HTMLElement>(null)
  const opener = useRef<HTMLElement | null>(null)
  const navButton = useRef<HTMLButtonElement>(null)
  const railButton = useRef<HTMLButtonElement>(null)
  const positions = useRef(new Map<string, number>())
  const pending = useRef<string | null>(null)
  const jumping = useRef(false)
  const frame = useRef(0)
  const outlineItems = useRef(new Map<string, HTMLElement>())
  const instant = useRef(true)
  const keyboard = useRef(false)

  const [width, setWidth] = useState(1440)
  const [collapsed, setCollapsed] = useState(false)
  const [navOpen, setNavOpen] = useState(false)
  const [railOpen, setRailOpen] = useState(false)
  const [versionId, setVersionId] = useState(defaultVersion ?? versions[0].id)
  const [language, setLanguage] = useState<DocsLanguage>(defaultLanguage)
  const [searchOpen, setSearchOpen] = useState(false)
  const [announce, setAnnounce] = useState('')
  const [railNote, setRailNote] = useState('')
  const [activeHeading, setActiveHeading] = useState('')
  const [indicator, setIndicator] = useState({ top: 0, height: 0 })
  const [feedback, setFeedback] = useState<{ pageId: string; answer: 'yes' | 'no' | null; note: string; sent: boolean }>({ pageId: '', answer: null, note: '', sent: false })
  const pageCopy = useCopyFeedback()
  const endpointCopy = useCopyFeedback()

  const tree = useMemo(() => sections.map((sec) => ({ ...sec, pages: prune(sec.pages, versionId) })), [sections, versionId])
  const entries = useMemo(() => flatten(tree), [tree])
  const firstId = defaultPage ?? entries.find((e) => e.page.id === 'create-payment')?.page.id ?? entries[0]?.page.id ?? ''
  const [pageId, setPageId] = useState(firstId)
  const [openGroups, setOpenGroups] = useState<Set<string>>(() => new Set(flatten(sections).find((e) => e.page.id === firstId)?.trail.map((p) => p.id) ?? []))

  const index = Math.max(0, entries.findIndex((e) => e.page.id === pageId))
  const entry = entries[index]
  const page = entry.page
  const outline = headingsOf(page)
  const version = versions.find((v) => v.id === versionId) ?? versions[0]
  const latest = versions[0]
  const layout: Layout = width >= 1080 ? 'wide' : width >= 900 ? 'mid' : 'narrow'
  const navShown = layout === 'narrow' ? navOpen : !collapsed
  const railShown = layout === 'wide' || railOpen
  const compact = width - (layout === 'wide' ? 15 * 16 + 15 * 16 : layout === 'mid' && !collapsed ? 15 * 16 : 0) < 620
  const isApiEntry = (e: Entry) => hasEndpoint(e.section.pages)
  const area = isApiEntry(entry) ? 'api' : 'docs'
  const firstDocs = entries.find((e) => !isApiEntry(e))
  const firstApi = entries.find((e) => e.page.endpoint) ?? entries.find(isApiEntry)

  useLayoutEffect(() => {
    const node = root.current
    if (!node) return
    setWidth(node.getBoundingClientRect().width || 1440)
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([e]) => e && setWidth(e.contentRect.width))
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  const say = useCallback((text: string) => setAnnounce(text), [])

  /* Scrolling and the outline. */
  const headingEl = (id: string) => document.getElementById(`${uid}-${id}`)
  const track = useCallback(() => {
    cancelAnimationFrame(frame.current)
    frame.current = requestAnimationFrame(() => {
      const box = scroller.current
      if (!box || jumping.current) return
      const top = box.getBoundingClientRect().top
      let current = outline[0]?.id ?? ''
      for (const h of outline) {
        const el = headingEl(h.id)
        if (el && el.getBoundingClientRect().top - top <= 96) current = h.id
        else break
      }
      if (outline.length && box.scrollTop + box.clientHeight >= box.scrollHeight - 2) current = outline[outline.length - 1].id
      setActiveHeading(current)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [outline, uid])
  useEffect(() => () => cancelAnimationFrame(frame.current), [])

  const jump = (id: string) => {
    const el = headingEl(id)
    const box = scroller.current
    if (!el || !box) return
    jumping.current = true
    instant.current = true
    setActiveHeading(id)
    box.scrollTo({ top: box.scrollTop + el.getBoundingClientRect().top - box.getBoundingClientRect().top - 24, behavior: reduced ? 'auto' : 'smooth' })
    el.focus({ preventScroll: true })
    laterJump(() => { jumping.current = false }, 500)
  }

  const restore = useCallback((node: HTMLElement | null) => {
    if (!node) return
    const box = scroller.current
    if (box) box.scrollTop = positions.current.get(pageId) ?? 0
    const target = pending.current
    pending.current = null
    if (target && headingEl(target)) {
      requestAnimationFrame(() => jump(target))
    } else {
      instant.current = true
      track()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageId])

  useLayoutEffect(() => {
    const el = outlineItems.current.get(activeHeading)
    if (el) setIndicator({ top: el.offsetTop, height: el.offsetHeight })
  }, [activeHeading, pageId, railShown])
  useEffect(() => {
    if (!instant.current) return
    const id = requestAnimationFrame(() => { instant.current = false })
    return () => cancelAnimationFrame(id)
  })

  /* Navigation. */
  const goto = (id: string, heading?: string) => {
    const target = entries.find((e) => e.page.id === id)
    if (!target) return
    if (id !== pageId) {
      positions.current.set(pageId, scroller.current?.scrollTop ?? 0)
      setPageId(id)
      setActiveHeading('')
      pending.current = heading ?? null
      onPageChange?.(id, target.page)
      say(`${target.page.title}, page opened`)
    } else if (heading) jump(heading)
    else scroller.current?.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' })
    setOpenGroups((g) => new Set([...g, ...target.trail.map((p) => p.id)]))
    setNavOpen(false)
    setRailOpen(false)
  }

  const toggleGroup = (id: string) => setOpenGroups((g) => { const next = new Set(g); if (next.has(id)) next.delete(id); else next.add(id); return next })

  const changeVersion = (id: string) => {
    setVersionId(id)
    onVersionChange?.(id)
    const v = versions.find((x) => x.id === id)
    say(`Version ${v?.label ?? id} selected`)
    const stillThere = flatten(sections.map((sec) => ({ ...sec, pages: prune(sec.pages, id) }))).some((e) => e.page.id === pageId)
    if (!stillThere) {
      const first = flatten(sections.map((sec) => ({ ...sec, pages: prune(sec.pages, id) })))[0]
      if (first) setPageId(first.page.id)
    }
  }

  const changeLanguage = (l: DocsLanguage, fromKey: boolean) => {
    keyboard.current = fromKey
    setLanguage(l)
    onLanguageChange?.(l)
  }

  const treeKey = (e: KeyboardEvent<HTMLElement>) => {
    const rows = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('[data-row]')).filter((r) => r.offsetParent !== null)
    const at = rows.indexOf(document.activeElement as HTMLElement)
    if (at < 0) return
    const group = (document.activeElement as HTMLElement).dataset.group
    if (e.key === 'ArrowDown') { e.preventDefault(); rows[Math.min(rows.length - 1, at + 1)]?.focus() }
    else if (e.key === 'ArrowUp') { e.preventDefault(); rows[Math.max(0, at - 1)]?.focus() }
    else if (e.key === 'ArrowRight' && group && !openGroups.has(group)) { e.preventDefault(); toggleGroup(group) }
    else if (e.key === 'ArrowLeft' && group && openGroups.has(group)) { e.preventDefault(); toggleGroup(group) }
  }

  /* Search shortcuts. */
  const openSearch = useCallback(() => {
    opener.current = document.activeElement as HTMLElement | null
    setSearchOpen(true)
  }, [])
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      const typing = !!target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        openSearch()
      } else if (e.key === '/' && !typing && !e.metaKey && !e.ctrlKey && !searchOpen) {
        e.preventDefault()
        openSearch()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [openSearch, searchOpen])

  /* Feedback. */
  const fb = feedback.pageId === page.id ? feedback : { pageId: page.id, answer: null, note: '', sent: false }
  const answer = (helpful: boolean) => {
    if (helpful) {
      setFeedback({ pageId: page.id, answer: 'yes', note: '', sent: true })
      onFeedback?.({ pageId: page.id, helpful: true })
      say('Thanks for the feedback.')
    } else setFeedback({ pageId: page.id, answer: 'no', note: '', sent: false })
  }
  const sendNote = () => {
    onFeedback?.({ pageId: page.id, helpful: false, comment: fb.note.trim() || undefined })
    setFeedback({ ...fb, sent: true })
    say('Thanks for the feedback.')
  }

  const copyPage = async () => {
    if (await pageCopy.copy(toMarkdown(page, versionId), 'page')) {
      onCopy?.('page', page.id)
      say('Page copied as Markdown')
    }
  }
  const copyEndpoint = async () => {
    const url = `${product.baseUrl ?? ''}${page.endpoint?.path ?? ''}`
    if (await endpointCopy.copy(url, 'endpoint')) {
      onCopy?.('endpoint', page.id)
      say('Endpoint copied')
    }
  }
  const prev = entries[index - 1]
  const next = entries[index + 1]
  const fade = reduced ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { duration: 0 } } : { initial: { opacity: 0, y: 4 }, animate: { opacity: 1, y: 0, transition: { duration: duration.fast, ease: easing.enter } }, exit: { opacity: 0, transition: { duration: duration.exit, ease: easing.exit } } }

  const renderNav = (pages: DocsPage[], depth: number): ReactNode => (
    <ul className={s.navList} data-depth={depth}>
      {pages.map((p) => {
        const Icon = pageIcon[p.id] ?? FileText
        const open = openGroups.has(p.id)
        const current = p.id === pageId
        const groupId = `${uid}-group-${p.id}`
        return (
          <li key={p.id}>
            <div className={s.navRow} data-current={current || undefined}>
              <button type="button" className={s.navButton} data-row="" data-group={p.children ? p.id : undefined} aria-current={current ? 'page' : undefined} onClick={() => goto(p.id)}>
                {p.endpoint ? <ArrowRight size={14} aria-hidden="true" /> : depth === 0 ? <Icon size={14} aria-hidden="true" /> : null}
                <span className={s.navLabel}>{p.navLabel ?? p.title}</span>
                {p.endpoint && <span className={s.method}><span className={s.srOnly}>, </span>{p.endpoint.method}</span>}
              </button>
              {p.children && (
                <button type="button" className={s.navToggle} aria-expanded={open} aria-controls={groupId} aria-label={`${open ? 'Fold' : 'Open'} ${p.title}`} onClick={() => toggleGroup(p.id)}>
                  <ChevronRight size={14} aria-hidden="true" />
                </button>
              )}
            </div>
            {p.children && (
              <AnimatePresence initial={false}>
                {open && (
                  <motion.div id={groupId} className={s.fold} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={reduced ? { duration: 0 } : transitions.spring}>
                    <div role="group" aria-label={p.title} className={s.guide}>{renderNav(p.children, depth + 1)}</div>
                  </motion.div>
                )}
              </AnimatePresence>
            )}
          </li>
        )
      })}
    </ul>
  )

  const hideNav = () => {
    if (layout === 'narrow') {
      setNavOpen(false)
      later(() => navButton.current?.focus(), 0)
    } else setCollapsed(true)
  }
  const showNav = () => (layout === 'narrow' ? setNavOpen(true) : setCollapsed(false))

  const closeSheets = () => {
    if (navOpen) { setNavOpen(false); later(() => navButton.current?.focus(), 0) }
    if (railOpen) { setRailOpen(false); later(() => railButton.current?.focus(), 0) }
  }

  return (
    <div
      ref={root}
      className={cx(s.docs, className)}
      data-layout={layout}
      data-compact={compact || undefined}
      data-collapsed={collapsed || undefined}
      onKeyDown={(e) => { keyboard.current = true; if (e.key === 'Escape' && !searchOpen) closeSheets() }}
      onPointerDown={() => { keyboard.current = false }}
    >
      {(navOpen || railOpen) && <button type="button" className={s.scrim} aria-label="Close panel" tabIndex={-1} onClick={closeSheets} />}

      <aside ref={sidebar} className={s.sidebar} data-shown={navShown || undefined} aria-label="Documentation" inert={!navShown}>
        <div className={s.brand}>
          <span className={s.logo} aria-hidden="true">F</span>
          <span className={s.brandName}>{product.name} docs</span>
          <button type="button" className={s.iconButton} aria-label={layout === 'narrow' ? 'Close navigation' : 'Hide sidebar'} onClick={hideNav}>
            <PanelLeft size={16} aria-hidden="true" />
          </button>
        </div>
        <button type="button" className={s.searchButton} onClick={openSearch}>
          <Search size={14} aria-hidden="true" />
          <span className={s.searchLabel}>Search</span>
          <kbd className={s.kbd}>⌘K</kbd>
        </button>
        <nav className={s.nav} aria-label="Documentation pages" onKeyDown={treeKey}>
          {tree.map((sec) => (
            <div key={sec.id} className={s.navSection}>
              <p className={s.navHeading}>{sec.label}</p>
              {renderNav(sec.pages, 0)}
            </div>
          ))}
        </nav>
        <p className={s.status}><span className={s.statusDot} aria-hidden="true" />{product.status ?? 'All systems operational'}</p>
      </aside>

      <div className={s.main}>
        <header className={s.topbar}>
          {(layout === 'narrow' || collapsed) && (
            <button ref={navButton} type="button" className={s.iconButton} aria-label="Open navigation" aria-expanded={navShown} onClick={showNav}>
              <Menu size={16} aria-hidden="true" />
            </button>
          )}
          <nav className={s.areas} aria-label="Docs areas">
            <LayoutGroup id={`${uid}-areas`}>
              {([['docs', 'Docs', firstDocs], ['api', 'API reference', firstApi]] as const).map(([id, label, target]) => (
                <button key={id} type="button" className={s.area} aria-current={area === id ? 'page' : undefined} onClick={() => target && goto(target.page.id)}>
                  {area === id && <motion.span layoutId="area-fill" className={s.areaFill} transition={reduced || keyboard.current ? { duration: 0 } : transitions.layout} />}
                  <span className={s.areaLabel}>{label}</span>
                </button>
              ))}
            </LayoutGroup>
          </nav>
          <div className={s.topRight}>
            <DropdownMenu label={version.label} icon={<CalendarDays size={14} />} items={versions.map((v) => ({ label: `${v.label}${v.detail ? ` · ${v.detail}` : ''}`, onSelect: () => changeVersion(v.id) }))} />
            {layout !== 'wide' && (
              <button ref={railButton} type="button" className={s.iconButton} aria-label="On this page" aria-pressed={railOpen} onClick={() => setRailOpen((o) => !o)}>
                <PanelRight size={16} aria-hidden="true" />
              </button>
            )}
          </div>
        </header>

        <div className={s.body}>
          <div className={s.scroll} ref={scroller} onScroll={track}>
            <AnimatePresence mode="wait" initial={false}>
              <motion.article key={page.id} ref={restore} className={s.article} aria-labelledby={`${uid}-title`} {...fade}>
                <nav aria-label="Breadcrumb">
                  <ol className={s.crumbs}>
                    <li><button type="button" className={s.crumb} onClick={() => goto(entry.section.pages[0].id)}>{entry.section.label}</button></li>
                    {entry.trail.map((t) => <li key={t.id}><button type="button" className={s.crumb} onClick={() => goto(t.id)}>{t.title}</button></li>)}
                  </ol>
                </nav>
                {versionId !== latest.id && (
                  <p className={s.versionNote} role="note">
                    You are reading the docs for version {version.label}. <button type="button" className={s.textButton} onClick={() => changeVersion(latest.id)}>Switch to {latest.label}</button>
                  </p>
                )}
                <h1 id={`${uid}-title`} tabIndex={-1} className={s.h1}>{page.title}{versionId === latest.id && page.addedIn === latest.id && <span className={s.badge}>New in {latest.label}</span>}</h1>
                <p className={s.lede}>{page.description}</p>
                {page.endpoint && (
                  <>
                    <div className={s.endpoint}>
                      <span className={s.methodTag} data-method={page.endpoint.method}>{page.endpoint.method}</span>
                      <code className={s.endpointPath}>{(product.baseUrl ?? '').replace(/^https?:\/\//, '')}{page.endpoint.path}</code>
                      <button type="button" className={s.iconButton} aria-label={endpointCopy.state === 'copied' ? 'Copied' : 'Copy endpoint URL'} onClick={() => void copyEndpoint()}>
                        {endpointCopy.state === 'copied' ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
                      </button>
                    </div>
                    <ul className={s.facts}>
                      {[page.endpoint.auth, page.endpoint.rateLimit, page.endpoint.idempotent ? 'Safe to retry with an Idempotency-Key' : ''].filter(Boolean).map((f) => <li key={f}>{f}</li>)}
                    </ul>
                  </>
                )}
                {page.blocks.map((b, i) => {
                  if (b.type === 'heading') {
                    const H = b.level === 3 ? 'h3' : 'h2'
                    return <H key={i} id={`${uid}-${b.id}`} tabIndex={-1} className={b.level === 3 ? s.h3 : s.h2}>{b.text}</H>
                  }
                  if (b.type === 'paragraph') return <p key={i} className={s.p}><Inline text={b.text} onLink={goto} /></p>
                  if (b.type === 'list') return <ul key={i} className={s.ul}>{b.items.map((t) => <li key={t}><Inline text={t} onLink={goto} /></li>)}</ul>
                  if (b.type === 'callout') {
                    const { Icon, label } = calloutMeta[b.tone]
                    return (
                      <aside key={i} className={s.callout} data-tone={b.tone} aria-label={b.title ?? label}>
                        <Icon size={16} aria-hidden="true" />
                        <p className={s.calloutText}>{b.title && <strong>{b.title}. </strong>}<Inline text={b.text} onLink={goto} /></p>
                      </aside>
                    )
                  }
                  if (b.type === 'params') {
                    return (
                      <dl key={i} className={s.params}>
                        {b.items.map((p) => (
                          <div key={p.name} className={s.param}>
                            <dt><code className={s.paramName}>{p.name}</code><span className={s.paramType}>{p.type}</span>{p.required && <span className={s.required}>Required</span>}</dt>
                            <dd><Inline text={p.description} onLink={goto} /></dd>
                          </div>
                        ))}
                      </dl>
                    )
                  }
                  return <CodeSample key={i} block={b} uid={`${uid}-code-${i}`} language={language} onLanguage={changeLanguage} version={versionId} onCopy={() => onCopy?.('code', page.id)} kbd={keyboard.current} />
                })}

                <section className={s.feedback} aria-label="Page feedback">
                  <AnimatePresence mode="wait" initial={false}>
                    {fb.sent ? (
                      <motion.p key="sent" className={s.thanks} {...fade}><Check size={14} aria-hidden="true" />Thanks for the feedback.</motion.p>
                    ) : fb.answer === 'no' ? (
                      <motion.form key="no" className={s.note} {...fade} onSubmit={(e) => { e.preventDefault(); sendNote() }} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setFeedback({ ...fb, answer: null }) } }}>
                        <label htmlFor={`${uid}-note`}>What was missing?</label>
                        <textarea id={`${uid}-note`} className={s.textarea} rows={2} autoFocus value={fb.note} onChange={(e) => setFeedback({ ...fb, note: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); sendNote() } }} />
                        <div className={s.noteActions}>
                          <button type="button" className={s.button} onClick={() => setFeedback({ ...fb, answer: null })}>Cancel</button>
                          <button type="submit" className={cx(s.button, s.primary)}>Send</button>
                        </div>
                      </motion.form>
                    ) : (
                      <motion.div key="ask" className={s.ask} {...fade}>
                        <span>Was this page helpful?</span>
                        <button type="button" className={s.button} onClick={() => answer(true)}><ThumbsUp size={14} aria-hidden="true" />Yes</button>
                        <button type="button" className={s.button} onClick={() => answer(false)}><ThumbsDown size={14} aria-hidden="true" />No</button>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </section>

                <p className={s.updated}>Updated {formatDate(page.updated)}{page.updatedBy ? ` by ${page.updatedBy.name}` : ''}</p>
                <nav className={s.pager} aria-label="Previous and next pages">
                  {prev ? <button type="button" className={s.pagerLink} onClick={() => goto(prev.page.id)}><span className={s.pagerHint}><ArrowLeft size={12} aria-hidden="true" />Previous</span><span>{prev.page.title}</span></button> : <span />}
                  {next ? <button type="button" className={cx(s.pagerLink, s.pagerNext)} onClick={() => goto(next.page.id)}><span className={s.pagerHint}>Next<ArrowRight size={12} aria-hidden="true" /></span><span>{next.page.title}</span></button> : <span />}
                </nav>
              </motion.article>
            </AnimatePresence>
          </div>

          <aside className={s.rail} data-shown={railShown || undefined} aria-label="Page tools" inert={!railShown}>
            <nav aria-label="On this page" className={s.outline}>
              <p className={s.railHeading}>On this page</p>
              <div className={s.outlineList}>
                <span className={s.indicator} aria-hidden="true" data-instant={instant.current || undefined} style={{ transform: `translateY(${indicator.top}px)`, height: indicator.height }} />
                {outline.map((h) => (
                  <button key={h.id} type="button" ref={(n) => { if (n) outlineItems.current.set(h.id, n); else outlineItems.current.delete(h.id) }} className={s.outlineItem} data-level={h.level ?? 2} aria-current={activeHeading === h.id ? 'location' : undefined} onClick={() => jump(h.id)}>
                    {h.text}
                  </button>
                ))}
              </div>
            </nav>
            <div className={s.actions}>
              <button type="button" className={s.action} onClick={() => { setRailNote('Simulated. No assistant is connected to this sample.'); say('Simulated. No assistant is connected to this sample.'); later(() => setRailNote(''), 4000) }}>
                <Sparkles size={14} aria-hidden="true" />Ask AI about this page
              </button>
              <button type="button" className={s.action} onClick={() => void copyPage()}>
                <span className={s.actionIcon}>{pageCopy.state === 'copied' ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}</span>
                <span className={s.actionLabel}>{pageCopy.state === 'copied' ? 'Copied' : 'Copy page as Markdown'}</span>
              </button>
              {product.repo && page.source && (
                <a className={s.action} href={`${product.repo}/edit/main/${page.source}`} target="_blank" rel="noopener noreferrer">
                  <ExternalLink size={14} aria-hidden="true" />Edit on GitHub
                </a>
              )}
              <p className={s.railNote} aria-hidden={!railNote}>{railNote || 'Sample documentation for a fictional product.'}</p>
            </div>
          </aside>
        </div>
      </div>

      <Palette open={searchOpen} onOpenChange={setSearchOpen} entries={entries} onQuery={onSearch} onPick={goto} restoreFocus={() => (opener.current ?? document.body).focus?.()} />
      <span className={s.srOnly} role="status" aria-live="polite">{announce}</span>
    </div>
  )
}
