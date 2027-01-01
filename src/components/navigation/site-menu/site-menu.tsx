'use client'
import { blur, iconSize } from '../../../design-system/tokens/tokens'
import { AnimatePresence, motion } from 'motion/react'
import { Activity, ArrowRight, BookOpen, Braces, Building2, ChartColumn, ChevronDown, ChevronUp, Code, FolderKanban, Layers, Menu, PenTool, ReceiptText, Wallet, Webhook, Workflow, X } from 'lucide-react'
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type FocusEvent as ReactFocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from 'react'
import { GlideHighlight } from '../../../design-system/motion/indicator'
import { defocus, transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { cx } from '../../../utilities/cx'
import s from './site-menu.module.css'

/** One link inside a menu. */
export type MegaMenuLink = { label: string; description?: string; icon?: ReactNode; href?: string; badge?: string }
/** A titled column of links. */
export type MegaMenuGroup = { title?: string; links: MegaMenuLink[] }
/** A section of the header: a menu, or a plain link when it has no groups and no feature. */
export type MegaMenuItem = {
  value: string
  label: string
  href?: string
  groups?: MegaMenuGroup[]
  feature?: { title: string; description?: string; cta?: string; href?: string }
  footer?: ReactNode
}
/** An action at the end of the header. */
export type MegaMenuAction = { label: string; href?: string; onClick?: () => void; variant?: 'primary' | 'quiet' }
/** Where a press leads, reported to `onNavigate`. */
export type MegaMenuDestination = { label: string; href?: string; section?: string }
/** The first version of the menu data, kept so existing callers still work. */
export type MenuSection = { label: string; links: { label: string; description: string; href: string }[] }

/** Sample sections of a product site header. */
export const megaMenuSampleItems: MegaMenuItem[] = [
  {
    value: 'product',
    label: 'Product',
    groups: [
      {
        title: 'Workspace',
        links: [
          { label: 'Projects', description: 'Plan work and track progress', icon: <FolderKanban size={iconSize.md} />, href: '#projects' },
          { label: 'Invoices', description: 'Send and reconcile payments', icon: <ReceiptText size={iconSize.md} />, href: '#invoices' },
        ],
      },
      {
        title: 'Automate',
        links: [
          { label: 'Automations', description: 'Run steps when data changes', icon: <Workflow size={iconSize.md} />, href: '#automations', badge: 'New' },
          { label: 'Reports', description: 'Charts from workspace data', icon: <ChartColumn size={iconSize.md} />, href: '#reports' },
        ],
      },
    ],
    feature: { title: 'Release notes', description: 'Version 4.2 adds approval steps to invoices.', cta: 'Read the notes', href: '#release-notes' },
  },
  {
    value: 'solutions',
    label: 'Solutions',
    groups: [
      {
        title: 'By team',
        links: [
          { label: 'Agencies', description: 'Client projects and retainers', icon: <PenTool size={iconSize.md} />, href: '#agencies' },
          { label: 'Finance', description: 'Approvals and month end close', icon: <Wallet size={iconSize.md} />, href: '#finance' },
          { label: 'Operations', description: 'Vendors, assets and requests', icon: <Building2 size={iconSize.md} />, href: '#operations' },
        ],
      },
    ],
    feature: { title: 'Import a spreadsheet', description: 'Match your columns once, then review before saving.', cta: 'See the steps', href: '#import' },
  },
  {
    value: 'developers',
    label: 'Developers',
    groups: [
      {
        title: 'Build',
        links: [
          { label: 'Documentation', description: 'Guides and examples', icon: <BookOpen size={iconSize.md} />, href: '#docs' },
          { label: 'API reference', description: 'Endpoints and errors', icon: <Braces size={iconSize.md} />, href: '#api' },
        ],
      },
      {
        title: 'Connect',
        links: [
          { label: 'Webhooks', description: 'Events sent to your server', icon: <Webhook size={iconSize.md} />, href: '#webhooks' },
          { label: 'Client libraries', description: 'TypeScript and Python', icon: <Code size={iconSize.md} />, href: '#libraries' },
        ],
      },
    ],
    footer: (
      <span className={s.status}>
        <Activity size={iconSize.sm} aria-hidden="true" />
        Sample status: all systems running
      </span>
    ),
  },
  { value: 'pricing', label: 'Pricing', href: '#pricing' },
]
const sampleActions: MegaMenuAction[] = [
  { label: 'Sign in', href: '#sign-in', variant: 'quiet' },
  { label: 'Start free', href: '#start', variant: 'primary' },
]

const fromSections = (sections: MenuSection[]): MegaMenuItem[] =>
  sections.map((section) => ({ value: section.label.toLowerCase(), label: section.label, groups: [{ links: section.links }] }))

const hasMenu = (item: MegaMenuItem) => !!(item.groups?.length || item.feature)

/** Measures its content so the shared panel can morph to it. Reports width and height. */
function Measured({ children, max, onSize, className }: { children: ReactNode; max: number; onSize: (w: number, h: number) => void; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const report = useRef(onSize)
  useEffect(() => {
    report.current = onSize
  })
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const read = () => report.current(el.offsetWidth, el.offsetHeight)
    read()
    const ro = new ResizeObserver(read)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return (
    <div ref={ref} className={className} style={{ maxWidth: max }}>
      {children}
    </div>
  )
}

/** The link rows, groups, feature band and footer of one menu. */
function MenuBody({ item, onPick }: { item: MegaMenuItem; onPick: (d: MegaMenuDestination, e: MouseEvent<HTMLAnchorElement>) => void }) {
  return (
    <>
      <div className={s.cols}>
        <GlideHighlight hover={`.${s.link}`} className={s.rowHighlight} />
        {item.groups?.map((group, gi) => (
          <div key={gi} className={s.group}>
            {group.title && <p className={s.groupTitle}>{group.title}</p>}
            <ul className={s.links}>
              {group.links.map((link) => (
                <li key={link.label}>
                  <a data-mm-link className={s.link} href={link.href ?? '#'} onClick={(e) => onPick({ label: link.label, href: link.href, section: item.value }, e)}>
                    {link.icon && <span className={s.linkIcon} aria-hidden="true">{link.icon}</span>}
                    <span className={s.linkLabel}>
                      {link.label}
                      {link.badge && <span className={s.badge}>{link.badge}</span>}
                    </span>
                    {link.description && <span className={s.linkDesc}>{link.description}</span>}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      {item.feature && (
        <a data-mm-link className={s.feature} href={item.feature.href ?? '#'} onClick={(e) => onPick({ label: item.feature?.title ?? '', href: item.feature?.href, section: item.value }, e)}>
          <span className={s.featureText}>
            <span className={s.featureTitle}>{item.feature.title}</span>
            {item.feature.description && <span className={s.featureDesc}>{item.feature.description}</span>}
          </span>
          {item.feature.cta && (
            <span className={s.featureCta}>
              {item.feature.cta}
              <ArrowRight size={iconSize.sm} aria-hidden="true" />
            </span>
          )}
        </a>
      )}
      {item.footer && <div className={s.footer}>{item.footer}</div>}
    </>
  )
}

const inTriangle = (px: number, py: number, a: [number, number], b: [number, number], c: [number, number]) => {
  const d = (p1: [number, number], p2: [number, number], p3: [number, number]) => (p1[0] - p3[0]) * (p2[1] - p3[1]) - (p2[0] - p3[0]) * (p1[1] - p3[1])
  const p: [number, number] = [px, py]
  const d1 = d(p, a, b)
  const d2 = d(p, b, c)
  const d3 = d(p, c, a)
  return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0))
}

/** A site header whose menus share one floating panel. The panel morphs between sections, the next menu slides in from that side and a caret follows the trigger, with hover intent, a safe triangle and an accordion sheet when narrow. */
export function SiteMenu({
  sections,
  items,
  brand = { name: 'Atlas', mark: <Layers size={iconSize.lg} />, href: '#home' },
  actions = sampleActions,
  value,
  defaultValue = null,
  onValueChange,
  current,
  openDelay = 90,
  closeDelay = 240,
  collapseBelow = 660,
  showSafeArea = false,
  placement = 'top',
  onNavigate,
  label = 'Site sections',
  className,
  style,
}: {
  /** Sections from the first version of this component, shown as menus. Use `items` for new work. */
  sections?: MenuSection[]
  /** Sections of the header, in order. An item with groups or a feature opens a menu; the others are plain links. */
  items?: MegaMenuItem[]
  /** Mark and name at the start of the header. */
  brand?: { name: string; mark?: ReactNode; href?: string }
  /** Actions at the end of the header. When the header folds, quiet ones move into the sheet. */
  actions?: MegaMenuAction[]
  /** The open menu, controlled. null keeps every menu closed. */
  value?: string | null
  /** The menu open on first render when uncontrolled. */
  defaultValue?: string | null
  /** Called with the menu that should open, or null when menus close. */
  onValueChange?: (value: string | null) => void
  /** Value of the section that holds the current page. */
  current?: string
  /** How long in ms the pointer rests on a trigger before the first menu opens. */
  openDelay?: number
  /** Grace period in ms after the pointer leaves the header and the menu before the menu closes. */
  closeDelay?: number
  /** Header width in px below which the sections fold into the accordion sheet. */
  collapseBelow?: number
  /** Draws the safe triangle from the pointer to the near corners of the open menu. A tuning aid. */
  showSafeArea?: boolean
  /** A header with menus that drop down, or a dock at the bottom edge with menus that rise. */
  placement?: 'top' | 'bottom'
  /** Called with every destination. When set, default link navigation is prevented so you can route yourself. */
  onNavigate?: (destination: MegaMenuDestination) => void
  /** Accessible name of the navigation landmark. */
  label?: string
  /** Class on the root element. */
  className?: string
  /** Inline styles on the root element. */
  style?: CSSProperties
}) {
  const reduced = useReducedMotion()
  const uid = useId()
  const list = items ?? (sections ? fromSections(sections) : megaMenuSampleItems)
  const [inner, setInner] = useState<string | null>(defaultValue)
  const open = value !== undefined ? value : inner
  const [dir, setDir] = useState(1)
  const [width, setWidth] = useState(0)
  const [sizes, setSizes] = useState<Record<string, { w: number; h: number }>>({})
  const [sheet, setSheet] = useState(false)
  const [accordion, setAccordion] = useState<string | null>(null)
  const hover = useRef<string | null>(null)
  const top = placement === 'top'
  const root = useRef<HTMLElement>(null)
  const bar = useRef<HTMLDivElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const triggers = useRef(new Map<string, HTMLElement>())
  const menuButton = useRef<HTMLButtonElement>(null)
  const openTimer = useRef<number | undefined>(undefined)
  const closeTimer = useRef<number | undefined>(undefined)
  const switchTimer = useRef<number | undefined>(undefined)
  const apex = useRef<[number, number] | null>(null)
  const focusEdge = useRef<'first' | 'last' | null>(null)
  const polygon = useRef<SVGPolygonElement>(null)
  const openRef = useRef(open)
  useEffect(() => {
    openRef.current = open
  })

  /* The width the open row needs. `collapseBelow` is a floor: larger type, roomier density or longer labels fold earlier. */
  const [needed, setNeeded] = useState(0)
  const folded = width > 0 && (width < collapseBelow || width < needed)

  useEffect(() => {
    const el = root.current
    if (!el) return
    const ro = new ResizeObserver(() => setWidth(el.offsetWidth))
    ro.observe(el)
    setWidth(el.offsetWidth)
    return () => ro.disconnect()
  }, [])
  useEffect(() => {
    const row = bar.current
    const sections = row?.querySelector('ul')
    // A folded row has no sections to measure, so the last reading stands until there is room for them again.
    if (!row || !sections || !root.current) return
    const measure = () => {
      if (!sections.offsetWidth || !root.current) return
      const style = getComputedStyle(row)
      const parts = [row.firstElementChild, sections, row.lastElementChild] as HTMLElement[]
      const natural = parts.reduce((sum, part) => sum + (part?.offsetWidth ?? 0), 0)
      const spacing = (parts.length - 1) * (parseFloat(style.columnGap) || 0) + (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0)
      setNeeded(Math.ceil(natural + spacing + root.current.offsetWidth - row.offsetWidth))
    }
    const ro = new ResizeObserver(measure)
    for (const part of [sections, row.firstElementChild, row.lastElementChild]) if (part) ro.observe(part)
    measure()
    return () => ro.disconnect()
  }, [folded, list])
  useEffect(
    () => () => {
      window.clearTimeout(openTimer.current)
      window.clearTimeout(closeTimer.current)
      window.clearTimeout(switchTimer.current)
    },
    [],
  )

  const setOpen = useCallback(
    (next: string | null) => {
      if (next === openRef.current) return
      const at = (v: string | null) => list.findIndex((i) => i.value === v)
      setDir(at(next) >= at(openRef.current) ? 1 : -1)
      if (value === undefined) setInner(next)
      openRef.current = next
      onValueChange?.(next)
    },
    [value, onValueChange, list],
  )
  const closeAll = useCallback(() => {
    window.clearTimeout(openTimer.current)
    window.clearTimeout(switchTimer.current)
    setOpen(null)
    setSheet(false)
  }, [setOpen])

  // Close on a press outside, and when folding makes the open menu meaningless.
  useEffect(() => {
    if (open === null && !sheet) return
    const down = (e: globalThis.PointerEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) closeAll()
    }
    document.addEventListener('pointerdown', down)
    return () => document.removeEventListener('pointerdown', down)
  }, [open, sheet, closeAll])
  useEffect(() => {
    if (folded && openRef.current !== null) setOpen(null)
    if (!folded) setSheet(false)
  }, [folded, setOpen])
  useEffect(() => {
    if (open !== null && focusEdge.current) {
      const all = panel.current?.querySelectorAll<HTMLElement>('[data-mm-link]')
      if (all && all.length) (focusEdge.current === 'first' ? all[0] : all[all.length - 1]).focus()
      focusEdge.current = null
    }
  }, [open])

  const navigate = (dest: MegaMenuDestination, e?: MouseEvent) => {
    if (e && (onNavigate || (dest.href ?? '#').startsWith('#'))) e.preventDefault()
    onNavigate?.(dest)
    closeAll()
  }

  const onRootMove = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return
    const el = root.current
    const p = panel.current
    if (hover.current !== null && hover.current === openRef.current) apex.current = [e.clientX, e.clientY]
    if (!showSafeArea || !el || !polygon.current) return
    if (openRef.current === null || !p || !apex.current) {
      polygon.current.setAttribute('points', '')
      return
    }
    const r = el.getBoundingClientRect()
    const pr = p.getBoundingClientRect()
    const a = apex.current
    polygon.current.setAttribute('points', `${a[0] - r.left},${a[1] - r.top} ${pr.left - r.left},${(top ? pr.top : pr.bottom) - r.top} ${pr.right - r.left},${(top ? pr.top : pr.bottom) - r.top}`)
  }
  const hoverTrigger = (item: MegaMenuItem, e: PointerEvent) => {
    if (e.pointerType !== 'mouse' || folded) return
    hover.current = item.value
    window.clearTimeout(closeTimer.current)
    window.clearTimeout(switchTimer.current)
    const target = hasMenu(item) ? item.value : null
    if (openRef.current === null) {
      window.clearTimeout(openTimer.current)
      if (target) openTimer.current = window.setTimeout(() => setOpen(target), openDelay)
      return
    }
    const p = panel.current?.getBoundingClientRect()
    const a = apex.current
    if (p && a && inTriangle(e.clientX, e.clientY, a, [p.left, top ? p.top : p.bottom], [p.right, top ? p.top : p.bottom])) {
      polygon.current?.setAttribute('data-holding', '')
      switchTimer.current = window.setTimeout(() => {
        polygon.current?.removeAttribute('data-holding')
        setOpen(target)
      }, closeDelay / 2)
      return
    }
    setOpen(target)
  }
  const leaveRoot = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return
    window.clearTimeout(openTimer.current)
    window.clearTimeout(switchTimer.current)
    hover.current = null
    if (openRef.current !== null) closeTimer.current = window.setTimeout(() => setOpen(null), closeDelay)
  }
  const enterRoot = () => window.clearTimeout(closeTimer.current)

  const focusTrigger = (v: string) => triggers.current.get(v)?.focus()
  const moveTrigger = (from: number, delta: number | 'first' | 'last') => {
    const to = delta === 'first' ? 0 : delta === 'last' ? list.length - 1 : (from + delta + list.length) % list.length
    const item = list[to]
    focusTrigger(item.value)
    if (openRef.current !== null) setOpen(hasMenu(item) ? item.value : null)
  }
  const onTriggerKey = (e: KeyboardEvent, item: MegaMenuItem, i: number) => {
    if (e.key === 'ArrowRight') moveTrigger(i, 1)
    else if (e.key === 'ArrowLeft') moveTrigger(i, -1)
    else if (e.key === 'Home') moveTrigger(i, 'first')
    else if (e.key === 'End') moveTrigger(i, 'last')
    else if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && hasMenu(item)) {
      if (openRef.current === item.value) {
        const all = panel.current?.querySelectorAll<HTMLElement>('[data-mm-link]')
        if (all && all.length) (e.key === 'ArrowUp' ? all[all.length - 1] : all[0]).focus()
      } else {
        focusEdge.current = e.key === 'ArrowUp' ? 'last' : 'first'
        setOpen(item.value)
      }
    } else return
    e.preventDefault()
  }
  const onPanelKey = (e: KeyboardEvent) => {
    const links = [...(panel.current?.querySelectorAll<HTMLElement>('[data-mm-link]') ?? [])]
    const at = links.indexOf(document.activeElement as HTMLElement)
    const menus = list.filter(hasMenu)
    const m = menus.findIndex((x) => x.value === openRef.current)
    if (e.key === 'ArrowUp') links[Math.max(0, at - 1)]?.focus()
    else if (e.key === 'ArrowDown') {
      if (at >= links.length - 1 && openRef.current) focusTrigger(openRef.current)
      else links[at + 1]?.focus()
    } else if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && menus.length > 1) {
      const next = menus[(m + (e.key === 'ArrowRight' ? 1 : -1) + menus.length) % menus.length]
      focusEdge.current = 'last'
      setOpen(next.value)
    } else return
    e.preventDefault()
  }
  const onRootKey = (e: KeyboardEvent) => {
    if (e.key !== 'Escape') return
    if (openRef.current !== null) {
      const v = openRef.current
      setOpen(null)
      focusTrigger(v)
    } else if (sheet) {
      setSheet(false)
      menuButton.current?.focus()
    }
  }
  const onBlur = (e: ReactFocusEvent) => {
    if (!root.current?.contains(e.relatedTarget as Node | null) && e.relatedTarget) closeAll()
  }

  const menuItem = list.find((i) => i.value === open)
  const size = menuItem ? sizes[menuItem.value] : undefined
  const trigger = open ? triggers.current.get(open) : undefined
  const maxW = Math.max(240, width - 16)
  const panelW = size ? Math.min(size.w, maxW) : 0
  const centre = trigger && root.current ? trigger.getBoundingClientRect().left - root.current.getBoundingClientRect().left + trigger.offsetWidth / 2 : 0
  const panelX = Math.max(8, Math.min(width - panelW - 8, centre - panelW / 2))
  const caretX = trigger ? Math.max(16, Math.min(panelW - 16, centre - panelX)) : 0
  const spring = reduced ? transitions.instant : transitions.morph
  const primary = actions.filter((a) => a.variant === 'primary')
  const quiet = actions.filter((a) => a.variant !== 'primary')
  const Chevron = top ? ChevronDown : ChevronUp
  // Menus leave from, and return towards, the bar.
  const away = top ? -1 : 1

  const actionEl = (a: MegaMenuAction, cls: string) => (
    <a
      key={a.label}
      className={cx(s.action, cls)}
      href={a.href ?? '#'}
      onClick={(e) => {
        a.onClick?.()
        navigate({ label: a.label, href: a.href }, e)
      }}
    >
      {a.label}
    </a>
  )

  return (
    <nav
      data-house=""
      ref={root}
      aria-label={label}
      data-folded={folded || undefined}
      data-placement={placement}
      className={cx(s.root, className)}
      style={style}
      onKeyDown={onRootKey}
      onBlur={onBlur}
      onPointerMove={onRootMove}
      onPointerLeave={leaveRoot}
      onPointerEnter={enterRoot}
    >
      <div ref={bar} className={s.bar}>
        <a className={s.brand} href={brand.href ?? '#'} onClick={(e) => navigate({ label: brand.name, href: brand.href }, e)}>
          <span className={s.mark} aria-hidden="true">{brand.mark}</span>
          <span className={s.brandName}>{brand.name}</span>
        </a>
        {!folded && (
          <div className={s.triggers} onPointerLeave={() => { hover.current = null }}>
          <GlideHighlight hover={'[data-mm-trigger]'} className={s.highlight} />
          <ul className={s.triggerList}>
            {list.map((item, i) => {
              const menu = hasMenu(item)
              const isOpen = open === item.value
              const props = {
                ref: (n: HTMLElement | null) => {
                  if (n) triggers.current.set(item.value, n)
                  else triggers.current.delete(item.value)
                },
                'data-mm-trigger': '',
                // The open section keeps the highlight while the pointer is in its menu.
                'data-highlighted': isOpen || undefined,
                className: s.trigger,
                'data-current': current === item.value || undefined,
                onKeyDown: (e: KeyboardEvent) => onTriggerKey(e, item, i),
              }
              return (
                <li key={item.value} className={s.item} onPointerEnter={(e) => hoverTrigger(item, e)}>
                  {menu ? (
                    <button
                      {...props}
                      type="button"
                      aria-expanded={isOpen}
                      aria-controls={isOpen ? `${uid}-panel` : undefined}
                      onClick={() => {
                        window.clearTimeout(openTimer.current)
                        setOpen(isOpen ? null : item.value)
                      }}
                    >
                      {item.label}
                      <Chevron className={s.chevron} data-open={isOpen || undefined} size={iconSize.sm} aria-hidden="true" />
                    </button>
                  ) : (
                    <a {...props} href={item.href ?? '#'} aria-current={current === item.value ? 'page' : undefined} onClick={(e) => navigate({ label: item.label, href: item.href, section: item.value }, e)}>
                      {item.label}
                    </a>
                  )}
                </li>
              )
            })}
          </ul>
          </div>
        )}
        <div className={s.actions}>
          {(folded ? primary : actions).map((a) => actionEl(a, a.variant === 'primary' ? s.primary : s.quiet))}
          {folded && (
            <button ref={menuButton} type="button" className={s.burger} aria-expanded={sheet} aria-controls={`${uid}-sheet`} onClick={() => setSheet((v) => !v)}>
              <AnimatePresence initial={false} mode="popLayout">
                <motion.span key={sheet ? 'x' : 'menu'} className={s.burgerIcon} initial={reduced ? { opacity: 0 } : { opacity: 0, rotate: -45 }} animate={{ opacity: 1, rotate: 0 }} exit={reduced ? { opacity: 0 } : { opacity: 0, rotate: 45 }} transition={transitions.instant}>
                  {sheet ? <X size={iconSize.md} aria-hidden="true" /> : <Menu size={iconSize.md} aria-hidden="true" />}
                </motion.span>
              </AnimatePresence>
              <span className={s.burgerText}>Menu</span>
            </button>
          )}
        </div>
      </div>

      {!folded && (
        <div className={s.ghost} aria-hidden="true" inert>
          {list.filter(hasMenu).map((item) => (
            <Measured key={item.value} max={maxW} className={s.content} onSize={(w, h) => setSizes((prev) => (prev[item.value]?.w === w && prev[item.value]?.h === h ? prev : { ...prev, [item.value]: { w, h } }))}>
              <MenuBody item={item} onPick={() => undefined} />
            </Measured>
          ))}
        </div>
      )}

      {!folded && (
        <AnimatePresence>
          {menuItem && size && (
            <motion.div
              key="panel"
              data-house=""
              ref={panel}
              id={`${uid}-panel`}
              className={s.panel}
              // The panel grows from the caret, which sits under its trigger.
              style={{ transformOrigin: `${caretX}px ${top ? 'top' : 'bottom'}` }}
              initial={reduced ? { opacity: 0, width: panelW, height: size.h, x: panelX } : { opacity: 0, y: 6 * away, scale: 0.98, width: panelW, height: size.h, x: panelX, filter: defocus(blur.soft) }}
              animate={{ opacity: 1, y: 0, scale: 1, width: panelW, height: size.h, x: panelX, ...(reduced ? {} : { filter: 'blur(0px)', transitionEnd: { filter: 'none' } }) }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, y: 4 * away, scale: 0.98, filter: defocus(blur.exit), transition: transitions.instant }}
              transition={{ ...spring, opacity: transitions.instant, filter: transitions.instant }}
              onKeyDown={onPanelKey}
              onPointerEnter={() => window.clearTimeout(closeTimer.current)}
            >
              <motion.span className={s.marker} aria-hidden="true" initial={false} animate={{ x: caretX, rotate: 45 }} transition={spring} />
              <div className={s.clip}>
              <AnimatePresence initial={false} mode="popLayout" custom={dir}>
                <motion.div
                  key={menuItem.value}
                  custom={dir}
                  className={s.content}
                  style={{ width: size.w }}
                  variants={{
                    enter: (d: number) => ({ opacity: 0, x: reduced ? 0 : 24 * d }),
                    // The old links clear before the new ones arrive, so the two sets of words never cross.
                    center: { opacity: 1, x: 0, transition: reduced ? transitions.instant : { ...transitions.enter, delay: transitions.instant.duration } },
                    exit: (d: number) => ({ opacity: 0, x: reduced ? 0 : -24 * d, transition: transitions.instant }),
                  }}
                  initial="enter"
                  animate="center"
                  exit="exit"
                >
                  <MenuBody item={menuItem} onPick={navigate} />
                </motion.div>
              </AnimatePresence>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      )}

      <AnimatePresence initial={false}>
        {folded && sheet && (
          <motion.div
            key="sheet"
            data-house=""
            id={`${uid}-sheet`}
            className={s.sheet}
            initial={reduced ? { opacity: 0 } : { opacity: 0, height: 0 }}
            animate={reduced ? { opacity: 1 } : { opacity: 1, height: 'auto' }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, height: 0 }}
            transition={reduced ? transitions.instant : transitions.collapse}
          >
            <ul className={s.sheetList}>
              {list.map((item) => {
                const isOpen = accordion === item.value
                return (
                  <li key={item.value} className={s.sheetItem}>
                    {hasMenu(item) ? (
                      <>
                        <button type="button" className={s.sheetTrigger} aria-expanded={isOpen} aria-controls={`${uid}-acc-${item.value}`} onClick={() => setAccordion(isOpen ? null : item.value)}>
                          {item.label}
                          <ChevronDown className={s.chevron} data-open={isOpen || undefined} size={iconSize.md} aria-hidden="true" />
                        </button>
                        <AnimatePresence initial={false}>
                          {isOpen && (
                            <motion.div
                              id={`${uid}-acc-${item.value}`}
                              className={s.sheetBody}
                              initial={reduced ? { opacity: 0 } : { opacity: 0, height: 0 }}
                              animate={reduced ? { opacity: 1 } : { opacity: 1, height: 'auto' }}
                              exit={reduced ? { opacity: 0 } : { opacity: 0, height: 0 }}
                              transition={reduced ? transitions.instant : transitions.collapse}
                            >
                              <MenuBody item={item} onPick={navigate} />
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </>
                    ) : (
                      <a className={s.sheetTrigger} href={item.href ?? '#'} aria-current={current === item.value ? 'page' : undefined} onClick={(e) => navigate({ label: item.label, href: item.href, section: item.value }, e)}>
                        {item.label}
                      </a>
                    )}
                  </li>
                )
              })}
            </ul>
            {quiet.length > 0 && <div className={s.sheetActions}>{quiet.map((a) => actionEl(a, s.sheetAction))}</div>}
          </motion.div>
        )}
      </AnimatePresence>

      {showSafeArea && (
        <svg className={s.safe} aria-hidden="true">
          <polygon ref={polygon} points="" />
        </svg>
      )}
    </nav>
  )
}

const invoices = [
  { id: 'INV-2041', client: 'Northwind Studio', total: '$1,280.00', status: 'Paid' },
  { id: 'INV-2042', client: 'Harbor Legal', total: '$420.00', status: 'Due Friday' },
  { id: 'INV-2043', client: 'Meridian Labs', total: '$3,150.00', status: 'Draft' },
]

/** The header over a small product page. Hover or focus a section to open its menu. Sample data. */
export function SiteMenuDemo({ initialSafeArea = false }: {
  /** Whether the safe triangle starts visible. */
  initialSafeArea?: boolean
}) {
  return (
    <div className={s.demo}>
      <div className={s.frame}>
        <SiteMenu showSafeArea={initialSafeArea} collapseBelow={640} />
        <div className={s.page}>
          <h3 className={s.pageTitle}>Projects and billing in one workspace</h3>
          <p className={s.pageLead}>Sample site for the Atlas workspace.</p>
          <ul className={s.rows} aria-label="Sample invoices">
            {invoices.map((x) => (
              <li key={x.id} className={s.row}>
                <span className={s.rowName}>{x.client}</span>
                <span className={s.rowMeta}>{x.id}, {x.status}</span>
                <span className={s.rowTotal}>{x.total}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  )
}
