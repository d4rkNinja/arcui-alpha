'use client'
import { ScrollArea } from '../../disclosure/scroll-area/scroll-area'
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ChevronLeft, ChevronRight, ChevronsUpDown, Circle, Menu, PanelLeftClose, PanelLeftOpen, Plus, Search, X } from 'lucide-react'
import { Button } from '../../actions/button/button'
import { Input } from '../../inputs/input/input'
import { SearchField } from '../../inputs/search-field/search-field'
import { Select } from '../../inputs/select/select'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { Collapse, kit } from '../../kit/kit'
import { ElasticIndicator, GlideHighlight } from '../../../design-system/motion/indicator'
import { enter, page, transitions } from '../../../design-system/motion/presets'
import { distance, iconSize } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { alternateMenus, presets, variants, type SidebarItem, type SidebarVariant } from './sidebar-data'
import { panels, ProjectCover, Branches } from './sidebar-panels'
import { portraits } from './sidebar-art'
import s from './sidebar.module.css'

export type { SidebarItem, SidebarVariant } from './sidebar-data'

export interface SidebarProps {
  /** Research (default), voice, automation, hiring, evaluation, sales, commerce or architecture. */
  variant?: SidebarVariant
  /** Product or workspace name in the header. */
  brand?: string
  /** Replace sample navigation and widgets with your own destinations. */
  items?: SidebarItem[]
  /** Controlled active destination id. */
  value?: string
  /** Receives the selected destination. */
  onNavigate?: (item: SidebarItem) => void
  /** Controlled icon rail state. */
  collapsed?: boolean
  /** Use the surrounding drawer title and close control, keeping search visible. */
  inDrawer?: boolean
  /** Requests an expanded panel or a compact rail. */
  onCollapsedChange?: (collapsed: boolean) => void
  /** Custom content beneath the destinations. */
  children?: ReactNode
  /** Custom footer in place of the sample profile. */
  footer?: ReactNode
  /** Force a palette. By default the panel follows the parent theme, except the voice layout, which is dark. */
  appearance?: 'light' | 'dark' | 'inherit'
  /** Additional class on the sidebar. */
  className?: string
}

/** A collapsible navigation panel with eight workspace layouts, search and an animated selection. */
export function Sidebar(props: SidebarProps = {}) {
  return <Workspace key={props.variant ?? 'research'} {...props} />
}

function Workspace({ variant = 'research', brand, items, value, onNavigate, inDrawer = false, collapsed, onCollapsedChange, children, footer, appearance, className }: SidebarProps) {
  const preset = presets[variant]
  const name = brand ?? preset.name
  const Mark = preset.mark
  const Panel = panels[variant]
  const sample = items === undefined
  const tabs = sample && 'tabs' in preset ? preset.tabs : undefined
  const action = sample && 'action' in preset ? preset.action : undefined
  const placeholder = 'search' in preset && sample ? preset.search : 'Search ' + name
  const [tab, setTab] = useState(tabs?.[0] ?? '')
  const [active, setActive] = useState(items?.[0]?.id ?? preset.selected)
  const [small, setSmall] = useState(false)
  const [filter, setFilter] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const [drawings, setDrawings] = useState(true)
  const [profile, setProfile] = useState(false)
  const [creating, setCreating] = useState(false)
  const [draft, setDraft] = useState('')
  const [created, setCreated] = useState<SidebarItem[]>([])
  const [instant, setInstant] = useState(false)
  const search = useRef<HTMLInputElement>(null)
  const toggle = useRef<HTMLButtonElement>(null)
  const reduced = useReducedMotion()
  const compact = collapsed ?? small
  const rail = !inDrawer && variant === 'evaluation'
  const darkHead = !inDrawer && variant === 'commerce'
  const permanentSearch = inDrawer || (sample && 'search' in preset)
  const query = filter.trim().toLowerCase()
  const destinations = items ?? [...created, ...(alternateMenus[tab] ?? preset.menu)]
  const selected = value ?? (destinations.some(item => item.id === active) ? active : destinations[0]?.id)
  const visible = destinations.filter(item => item.label.toLowerCase().includes(query))
  // Voice is drawn dark by design. Every other layout follows the page, so dark mode never shows a white panel.
  const theme = appearance ?? (variant === 'voice' ? 'dark' : 'inherit')
  function resize(next: boolean) {
    setSmall(next)
    onCollapsedChange?.(next)
    if (next) {
      setFilter('')
      setSearchOpen(false)
    }
    requestAnimationFrame(() => toggle.current?.focus({ preventScroll: true }))
  }
  function navigate(item: SidebarItem, keyboard: boolean) {
    if (sample && variant === 'architecture') setDrawings(item.id === 'drawings' && (selected !== item.id || !drawings))
    setInstant(keyboard)
    setActive(item.id)
    onNavigate?.(item)
  }
  function navigation(iconOnly: boolean) {
    return <nav aria-label={name + (iconOnly ? ' rail' : ' navigation')} className={s.list}>
      <GlideHighlight hover="button" selector="button:focus-visible" className={s.hover} />
      <ElasticIndicator selector='button[aria-current="page"]' instant={instant} className={s.selected} />
      {(iconOnly ? destinations : visible).map(item => {
        const Icon = item.icon ?? Circle
        const branch = sample && variant === 'architecture' && !iconOnly && item.id === 'drawings'
        return (
          <Fragment key={item.id}>
            <Button type="button" aria-expanded={branch ? drawings && !query : undefined} size="sm" iconOnly={iconOnly} variant="ghost" className={iconOnly ? s.railButton : s.row}
              title={item.label} aria-label={iconOnly ? item.label : undefined} aria-current={selected === item.id ? 'page' : undefined}
              onClick={event => navigate(item, event.detail === 0)}>
              <Icon size={iconSize.md} aria-hidden />
              {!iconOnly && <><span className={s.label}>{item.label}</span>{item.badge !== undefined && <small>{item.badge}</small>}</>}
            </Button>
            {branch && <Collapse open={drawings && !query}><Branches items={['A1   Plans', 'A2   Elevations', 'A3   Sections']} /></Collapse>}
          </Fragment>
        )
      })}
      {!iconOnly && !visible.length && <p className={s.detail} role="status">{query ? 'No matching destinations' : 'No destinations'}</p>}
    </nav>
  }
  const fold = <Button type="button" ref={toggle} size="sm" variant="ghost" iconOnly aria-label={compact ? 'Expand sidebar' : 'Collapse sidebar'}
    aria-expanded={!compact} onClick={() => resize(!compact)}>
    {compact ? <PanelLeftOpen size={iconSize.md} /> : <PanelLeftClose size={iconSize.md} />}
  </Button>
  const searchField = <div className={s.search}>
    <SearchField ref={search} label={placeholder} placeholder={placeholder} value={filter} onValueChange={setFilter}
      onKeyDown={e => {
        if (e.key === 'Enter' && visible[0]) navigate(visible[0], true)
        if (e.key === 'Escape') { setFilter(''); setSearchOpen(false) }
      }} />
  </div>
  return (
    <motion.aside aria-label={name} className={[s.frame, className].filter(Boolean).join(' ')} data-variant={variant}
      data-theme={theme === 'inherit' ? undefined : theme} data-accent="neutral" data-compact={compact}
      onKeyDown={event => {
        if (event.key === 'Escape') { setCreating(false); setProfile(false); setSearchOpen(false); setFilter('') }
        if (!compact && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
          event.preventDefault()
          setSearchOpen(true)
          requestAnimationFrame(() => search.current?.focus())
        }
      }}>
      {/* A variant with a permanent rail keeps it dark; a folded sidebar stays in its own theme. */}
      {(rail || compact) && <div className={s.rail} data-theme={rail ? 'dark' : undefined} data-accent="neutral">
        {fold}
        {navigation(true)}
        {sample && <img className={s.photo} src={portraits[preset.photo]} alt={preset.person} />}
      </div>}
      <motion.div className={s.body} hidden={compact} initial={false}
        animate={reduced ? undefined : compact ? enter.initial : enter.animate} transition={transitions.enter}>
        <header className={s.head} data-theme={darkHead ? 'dark' : undefined} data-accent="neutral">
          {!inDrawer && <div className={s.brand}>
            <Mark size={iconSize.xl} aria-hidden /><strong data-brand={['research', 'sales', 'architecture'].includes(variant) ? 'editorial' : undefined}>{name}</strong>
            {!permanentSearch && <Button type="button" size="sm" variant="ghost" iconOnly aria-label="Toggle search" title="Search (Ctrl+K)"
              aria-expanded={searchOpen} onClick={() => {
                if (searchOpen) setFilter('')
                else requestAnimationFrame(() => search.current?.focus())
                setSearchOpen(!searchOpen)
              }}><Search size={iconSize.md} /></Button>}
            {!rail && !compact && fold}
          </div>}
          {permanentSearch ? searchField : <Collapse open={searchOpen}>{searchField}</Collapse>}
        </header>
        <ScrollArea className={s.scrollFrame} viewportClassName={s.scroll} label={name + ' sections'}>
          {action && <>
            <Button type="button" size="sm" aria-expanded={creating} onClick={() => setCreating(!creating)}>
              {creating ? <X size={iconSize.md} /> : <Plus size={iconSize.md} />}{creating ? 'Cancel' : action}
            </Button>
            <Collapse open={creating}>
              <form className={s.create} onSubmit={event => {
                event.preventDefault()
                if (!draft.trim()) return
                const entry = { id: 'draft-' + created.length, label: draft.trim(), icon: Menu }
                setCreated([entry, ...created])
                navigate(entry, true)
                setCreating(false)
                setDraft('')
                setFilter('')
              }}>
                <Input label="Draft name" value={draft} onChange={e => setDraft(e.target.value)} maxLength={80} />
                <Button size="sm" type="submit" disabled={!draft.trim()}>Add draft</Button>
              </form>
            </Collapse>
          </>}
          {tabs && <SegmentedControl fullWidth label={name + ' view'} value={tab} onValueChange={next => {
            setTab(next)
            setFilter('')
            setActive(alternateMenus[next]?.[0].id ?? preset.selected)
          }} options={tabs.map(label => ({ label, value: label }))} />}
          {sample && variant === 'architecture' && <ProjectCover />}
          {navigation(false)}
          {children ?? (sample && <Panel query={query} tab={tab} />)}
        </ScrollArea>
        {footer ?? (sample && !rail && <footer className={s.footer}>
          <Collapse open={profile}><div className={s.detail}>{name} · {preset.role}<br />Sample workspace. Changes stay in this preview.</div></Collapse>
          <Button type="button" className={s.row} size="sm" variant="ghost" aria-expanded={profile} onClick={() => setProfile(!profile)}>
            <img className={s.photo} src={portraits[preset.photo]} alt="" />
            <span className={s.label}>{preset.person}<small>{preset.role}</small></span>
            <ChevronsUpDown size={iconSize.sm} />
          </Button>
        </footer>)}
      </motion.div>
    </motion.aside>
  )
}

export function SidebarDemo() {
  const [index, setIndex] = useState(0)
  const [pair, setPair] = useState(false)
  const [direction, setDirection] = useState(1)
  const swipe = useRef<{ x: number; y: number } | null>(null)
  const demo = useRef<HTMLDivElement>(null)
  const reduced = useReducedMotion()
  useEffect(() => {
    const node = demo.current
    if (!node || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => setPair(getComputedStyle(node).getPropertyValue('--paired').trim() === '1'))
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  const start = pair ? index - index % 2 : index
  const shown = variants.slice(start, start + (pair ? 2 : 1))
  const label = (i: number) => variants.slice(i, i + (pair ? 2 : 1)).map(id => presets[id].name).join(' + ')
  function move(delta: number) {
    setDirection(delta)
    setIndex((start + delta * shown.length + variants.length) % variants.length)
  }
  return <div className={s.demo}>
    <div ref={demo} className={s.gallery}>
      <div className={s.controls}>
        <Button type="button" iconOnly variant="secondary" size="sm" aria-label="Previous sidebar" onClick={() => move(-1)}><ChevronLeft size={iconSize.md} /></Button>
        <Select variant="inline" label="Sidebar design" value={String(start)}
          options={variants.flatMap((_, i) => pair && i % 2 ? [] : [{ value: String(i), label: label(i) }])}
          onValueChange={value => { setDirection(Number(value) > start ? 1 : -1); setIndex(Number(value)) }} />
        <Button type="button" iconOnly variant="secondary" size="sm" aria-label="Next sidebar" onClick={() => move(1)}><ChevronRight size={iconSize.md} /></Button>
      </div>
      <div className={s.stage}
        onTouchStart={event => {
          const touch = event.touches[0]
          swipe.current = event.touches.length === 1 && !(event.target as HTMLElement).closest('input, [role="radiogroup"]')
            ? { x: touch.clientX, y: touch.clientY } : null
        }}
        onTouchCancel={() => { swipe.current = null }}
        onTouchEnd={event => {
          const origin = swipe.current
          swipe.current = null
          if (!origin) return
          const touch = event.changedTouches[0]
          const dx = touch.clientX - origin.x
          const dy = touch.clientY - origin.y
          if (Math.abs(dx) > Math.max(distance.xl * 2, Math.abs(dy) * 2)) move(dx < 0 ? 1 : -1)
        }}>
        <AnimatePresence initial={false} mode="popLayout" custom={direction}>
          <motion.div key={start} className={s.pair} {...(reduced ? {} : page(direction))}
            variants={{ leave: (d: number) => page(d).exit }} exit={reduced ? undefined : 'leave'}>
            {shown.map(variant => <Sidebar key={variant} variant={variant} />)}
          </motion.div>
        </AnimatePresence>
      </div>
      <p className={s.caption} role="status"><span className={kit.srOnly}>{label(start)}. </span>Sample workspaces · {pair ? start + 1 + '–' + (start + 2) : start + 1} of {variants.length}</p>
    </div>
  </div>
}
