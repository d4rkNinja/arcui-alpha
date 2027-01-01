'use client'
import { animate, motion, useMotionValue, type PanInfo } from 'motion/react'
import { Check, ChevronLeft, ChevronRight, Columns3, Dna, GalleryHorizontal, Heart, Layers, LayoutGrid, List, type LucideIcon } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { Button } from '../../components/actions/button/button'
import { InlineCounter } from '../../components/kit/kit'
import { ToggleGroup } from '../../components/inputs/toggle-group/toggle-group'
import { transitions } from '../../design-system/motion/presets'
import { duration, iconSize, spring, stagger } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useTimeout } from '../../hooks/use-timers'
import { clamp, money } from '../../utilities/cx'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import { MORPH_ITEMS, type MorphItem } from './gallery-layouts-data'
import s from './gallery-layouts.module.css'

export type { MorphItem } from './gallery-layouts-data'
/** Layouts. The older names still work: shelf opens as masonry, fan as the stack. */
export type MorphView = 'grid' | 'masonry' | 'list' | 'fan' | 'carousel' | 'helix' | 'shelf' | 'stack'
type Mode = 'grid' | 'masonry' | 'list' | 'stack' | 'carousel' | 'helix'

export interface GalleryLayoutsProps {
  /** Cards to browse. Pieces carry a price and rating, makers a role and notes a short text. */
  items?: MorphItem[]
  /** Layout shown first. */
  initialView?: MorphView
  /** Heading above the gallery. */
  title?: string
  /** Line under the heading. */
  collection?: string
  /** Label of the running saved total. */
  summaryTitle?: string
}

const ALIAS: Record<MorphView, Mode> = { grid: 'grid', masonry: 'masonry', shelf: 'masonry', list: 'list', stack: 'stack', fan: 'stack', carousel: 'carousel', helix: 'helix' }
const VIEWS: Array<{ id: Mode; label: string; Icon: LucideIcon }> = [
  { id: 'grid', label: 'Grid', Icon: LayoutGrid },
  { id: 'masonry', label: 'Masonry', Icon: Columns3 },
  { id: 'list', label: 'List', Icon: List },
  { id: 'stack', label: 'Stack', Icon: Layers },
  { id: 'carousel', label: 'Carousel', Icon: GalleryHorizontal },
  { id: 'helix', label: 'Helix', Icon: Dna },
]
/** Height of the caption under a cover. Cards narrower than CAPTION_MIN show the cover alone. */
const CAPTION = 52
const CAPTION_MIN = 104
const PER_TURN = 12
/** List rows: the inset around the thumbnail and its size. */
const ROW_PAD = 8
const THUMB = 48

interface Slot { x: number; y: number; w: number; h: number; rot: number; rotY: number; z: number; s: number; o: number; zi: number; bare: boolean }
interface Arrangement { slots: Slot[]; height: number; content: number; cols: number }

const slot = (x: number, y: number, w: number, h: number, extra: Partial<Slot> = {}): Slot => ({ x, y, w, h, rot: 0, rotY: 0, z: 0, s: 1, o: 1, zi: 1, bare: false, ...extra })

/** Where every card goes in a layout. */
function arrange(view: Mode, items: MorphItem[], W: number, active: number): Arrangement {
  const n = items.length
  const narrow = W < 440
  const pad = narrow ? 12 : 20
  const gap = narrow ? 8 : 12
  const tall = narrow ? 520 : 620
  const inner = W - pad * 2
  const columns = (count: number) => (inner - (count - 1) * gap) / count
  const fit = (slots: Slot[], content: number, cols: number): Arrangement => ({ slots, content, cols, height: Math.min(content, tall) })

  if (view === 'grid') {
    /* Two columns on phones keep every card's name and price on screen. */
    const cols = W >= 760 ? 6 : W >= 440 ? 4 : W >= 260 ? 2 : 1
    const w = columns(cols)
    const bare = w < CAPTION_MIN
    const h = bare ? w : w + CAPTION
    const slots = items.map((_, i) => slot(pad + (i % cols) * (w + gap), pad + Math.floor(i / cols) * (h + gap), w, h, { bare }))
    return fit(slots, pad * 2 + Math.ceil(n / cols) * (h + gap) - gap, cols)
  }
  if (view === 'masonry') {
    const cols = W >= 760 ? 5 : W >= 520 ? 4 : W >= 400 ? 3 : 2
    const w = columns(cols)
    const bare = w < CAPTION_MIN
    const tops: number[] = Array.from({ length: cols }, () => pad)
    const slots = items.map((item) => {
      const c = tops.indexOf(Math.min(...tops))
      const h = Math.round(w * (item.ratio ?? 1)) + (bare ? 0 : CAPTION)
      const at = slot(pad + c * (w + gap), tops[c], w, h, { bare })
      tops[c] += h + gap
      return at
    })
    return fit(slots, Math.max(...tops) - gap + pad, cols)
  }
  if (view === 'list') {
    const cols = W >= 760 ? 2 : 1
    const w = columns(cols)
    const rows = Math.ceil(n / cols)
    const row = 64
    const slots = items.map((_, i) => slot(pad + Math.floor(i / rows) * (w + gap), pad + (i % rows) * (row + gap), w, row))
    return fit(slots, pad * 2 + rows * (row + gap) - gap, 1)
  }

  const height = narrow ? 400 : 480
  const cx = W / 2
  if (view === 'stack') {
    const w = Math.min(240, W * 0.62)
    const h = Math.min(w + CAPTION, height - 64)
    const slots = items.map((_, i) => {
      const depth = (i - active + n) % n
      const side = i % 2 ? 1 : -1
      return slot(cx - w / 2 + (depth ? side * (16 + ((i * 7) % 16)) : 0), (height - h) / 2 + Math.min(depth, 4) * 6, w, h, {
        rot: depth ? side * (4 + ((i * 5) % 6)) : 0,
        s: 1 - Math.min(depth, 4) * 0.025,
        o: depth > 4 ? 0 : 1,
        zi: n - depth,
      })
    })
    return { slots, height, content: height, cols: 1 }
  }
  if (view === 'carousel') {
    const w = Math.min(260, W * 0.62)
    const h = w + CAPTION
    const slots = items.map((_, i) => {
      const d = i - active
      const near = Math.abs(d)
      return slot(cx - w / 2 + Math.sign(d) * (near ? w * 0.86 + (near - 1) * w * 0.66 : 0), (height - h) / 2, w, h, {
        rotY: -Math.sign(d) * 22,
        s: d ? 0.8 : 1,
        o: near > 3 ? 0 : 1,
        zi: n - near,
      })
    })
    return { slots, height, content: height, cols: 1 }
  }
  const size = narrow ? 64 : 92
  const radius = Math.min(W * 0.32, 220)
  const rise = (height - size - 72) / Math.max(1, n - 1)
  const slots = items.map((_, i) => {
    const phi = i * (360 / PER_TURN)
    const rad = (phi * Math.PI) / 180
    return slot(cx + radius * Math.sin(rad) - size / 2, 56 + i * rise, size, size, { rotY: phi, z: radius * Math.cos(rad), bare: true })
  })
  return { slots, height: height + 40, content: height + 40, cols: 1 }
}

/** One set of cards that flies between a grid, masonry, list, stack, carousel and helix. The chosen card stays chosen across layouts, with its details and a save action underneath. */
export function GalleryLayouts({ items = MORPH_ITEMS, initialView = 'grid', title = 'Template library', collection = 'Sample templates made by the community', summaryTitle = 'Saved' }: GalleryLayoutsProps) {
  const id = useId()
  const reduced = useReducedMotion()
  const later = useTimeout()
  const n = items.length
  const [view, setView] = useState<Mode>(ALIAS[initialView])
  const [active, setActive] = useState(0)
  const [wave, setWave] = useState<number | null>(null)
  const [width, setWidth] = useState(880)
  const [saved, setSaved] = useState<Set<string>>(() => new Set())
  const [atEnd, setAtEnd] = useState(false)
  const [status, setStatus] = useState('')
  const stage = useRef<HTMLDivElement>(null)
  const cards = useRef<Array<HTMLButtonElement | null>>([])
  const panned = useRef(false)
  const hovering = useRef(false)
  const from = useRef(0)
  const spin = useMotionValue(0)
  const dragX = useMotionValue(0)

  useEffect(() => {
    const el = stage.current
    if (!el) return
    const measure = () => setWidth(el.clientWidth || 880)
    measure()
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    ro?.observe(el)
    return () => ro?.disconnect()
  }, [])

  const { slots, height, content, cols } = useMemo(() => arrange(view, items, width, active), [view, items, width, active])
  const scrolls = content > height + 1

  // The helix drifts on one camera transform and pauses under the pointer or keyboard.
  useEffect(() => {
    if (view !== 'helix') {
      spin.set(((((spin.get() + 180) % 360) + 360) % 360) - 180)
      const back = animate(spin, 0, reduced ? transitions.instant : transitions.layout)
      return () => back.stop()
    }
    if (reduced) return
    let raf = 0
    let last = performance.now()
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick)
      if (!hovering.current && !document.hidden) spin.set(spin.get() - ((now - last) / 1000) * 8)
      last = now
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [view, reduced, spin])

  const measureEnd = () => {
    const el = stage.current
    if (el) setAtEnd(el.scrollHeight - el.scrollTop - el.clientHeight < 8)
  }

  const chooseView = (next: Mode) => {
    if (next === view) return
    setWave(active)
    later(() => setWave(null), 900)
    stage.current?.scrollTo({ top: 0 })
    setAtEnd(false)
    setView(next)
    setStatus(`${VIEWS.find((v) => v.id === next)?.label} layout`)
  }

  const select = (i: number) => {
    setActive(i)
    // Turning the helix brings the chosen card to the front.
    if (view === 'helix') {
      const target = -i * (360 / PER_TURN)
      const turns = Math.round((spin.get() - target) / 360)
      animate(spin, target + turns * 360, reduced ? transitions.instant : spring.smooth)
    }
  }
  const focusCard = (i: number) => {
    const next = view === 'stack' || view === 'carousel' || view === 'helix' ? (i + n) % n : clamp(i, 0, n - 1)
    select(next)
    cards.current[next]?.focus({ preventScroll: view === 'stack' || view === 'carousel' || view === 'helix' })
  }
  const key = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const down = view === 'grid' ? cols : 1
    const next = { ArrowRight: i + 1, ArrowLeft: i - 1, ArrowDown: i + down, ArrowUp: i - down, Home: 0, End: n - 1 }[e.key]
    if (next === undefined) return
    e.preventDefault()
    focusCard(next)
  }

  const browsing = view === 'stack' || view === 'carousel' || view === 'helix'
  const panStart = () => { panned.current = true; hovering.current = true; from.current = spin.get() }
  const pan = (_: unknown, info: PanInfo) => {
    if (view === 'helix') spin.set(from.current + info.offset.x * 0.4)
    else if (view === 'carousel' || view === 'stack') dragX.set(info.offset.x * (view === 'stack' ? 0.5 : 1))
  }
  const panEnd = (_: unknown, info: PanInfo) => {
    hovering.current = false
    const throwX = info.offset.x + info.velocity.x * 0.1
    if (view === 'helix') {
      if (!reduced) animate(spin, spin.get() + info.velocity.x * 0.08, { ...spring.smooth, velocity: info.velocity.x * 0.4 })
      return
    }
    if (view === 'carousel') select(clamp(active - Math.round(throwX / 220), 0, n - 1))
    else if (view === 'stack' && Math.abs(throwX) > 80) select((active + (throwX < 0 ? 1 : -1) + n) % n)
    animate(dragX, 0, reduced ? transitions.instant : { ...spring.smooth, velocity: info.velocity.x })
  }

  const current = items[Math.min(active, n - 1)]
  const isSaved = current ? saved.has(current.id) : false
  const savedItems = items.filter((x) => saved.has(x.id))
  const total = savedItems.reduce((sum, x) => sum + (x.price ?? 0), 0)
  const toggleSaved = () => {
    setSaved((prev) => { const next = new Set(prev); if (next.has(current.id)) next.delete(current.id); else next.add(current.id); return next })
    setStatus(isSaved ? `${current.name} removed from ${summaryTitle.toLowerCase()}` : `${current.name} added to ${summaryTitle.toLowerCase()}`)
  }
  const image = (item: MorphItem) => item.picture ?? (item.kind === 'maker' ? v2Avatar(item.name) : undefined)

  return (
    <section className={s.root} data-house="" aria-labelledby={`${id}-title`}>
      <header className={s.head}>
        <div className={s.heading}>
          <h2 id={`${id}-title`} className={s.title}>{title}</h2>
          <p className={s.sub}>{collection}</p>
        </div>
        <ToggleGroup label="Layout" value={view} onValueChange={(v) => v && chooseView(v as Mode)}>
          {VIEWS.map(({ id: v, label, Icon }) => (
            <ToggleGroup.Item key={v} value={v} label={label}>
              <Icon size={iconSize.md} aria-hidden="true" />
              <span className={s.optLabel}>{label}</span>
            </ToggleGroup.Item>
          ))}
        </ToggleGroup>
      </header>

      <motion.div
        ref={stage}
        className={s.stage}
        data-view={view}
        data-fade={scrolls && !atEnd ? '' : undefined}
        role="group"
        aria-roledescription="gallery"
        aria-label={`${n} cards as ${view}. Arrow keys move between cards.`}
        initial={false}
        animate={{ height }}
        transition={reduced ? transitions.instant : transitions.layout}
        onScroll={measureEnd}
        onPointerDown={() => { panned.current = false }}
        onPointerEnter={() => { hovering.current = true }}
        onPointerLeave={() => { hovering.current = false }}
        onPanStart={browsing ? panStart : undefined}
        onPan={browsing ? pan : undefined}
        onPanEnd={browsing ? panEnd : undefined}
      >
        <motion.div className={s.ring} style={{ height: content, rotateY: spin, x: dragX }}>
          {items.map((item, i) => {
            const t = slots[i]
            const delay = wave === null || reduced ? 0 : Math.min(Math.abs(i - wave), 10) * stagger.item
            const picture = image(item)
            const row = view === 'list'
            const move = reduced ? transitions.instant : { ...transitions.layout, delay }
            return (
              // reuse-ok: each card is a positioned artwork tile that flies between layouts.
              <motion.button
                key={item.id}
                ref={(el) => { cards.current[i] = el }}
                type="button"
                className={s.card}
                data-view={view}
                data-bare={t.bare || undefined}
                data-selected={i === active || undefined}
                tabIndex={active === i ? 0 : -1}
                aria-current={i === active || undefined}
                aria-hidden={t.o === 0 || undefined}
                initial={false}
                animate={{ x: t.x, y: t.y, z: t.z, width: t.w, height: t.h, rotate: t.rot, rotateY: t.rotY, scale: t.s, opacity: t.o }}
                transition={move}
                style={{ zIndex: t.zi, pointerEvents: t.o === 0 ? 'none' : undefined }}
                onClick={() => {
                  if (panned.current) return
                  if (view === 'stack' && i === active) select((active + 1) % n)
                  else select(i)
                }}
                onKeyDown={(e) => key(e, i)}
              >
                {/* The cover travels between tile and thumbnail on the same spring as its card. */}
                <motion.span
                  className={s.cover}
                  initial={false}
                  animate={row ? { x: ROW_PAD, y: ROW_PAD, width: THUMB, height: THUMB } : { x: 0, y: 0, width: t.w, height: t.bare ? t.h : t.h - CAPTION }}
                  transition={move}
                >
                  {picture ? <img src={picture} alt="" draggable={false} data-maker={item.kind === 'maker' || undefined} /> : <span className={s.noteText}>{item.note}</span>}
                </motion.span>
                {/* Row text is set at the final row width from the start, so it is never squeezed into a tile; it fades in as the box arrives. */}
                <motion.span
                  key={row ? 'row' : 'tile'}
                  className={s.meta}
                  style={row ? { left: ROW_PAD + THUMB, width: t.w - THUMB - ROW_PAD * 2 } : undefined}
                  initial={wave === null || reduced ? false : { opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ ...transitions.enter, delay: delay + duration.fast }}
                >
                  <span className={s.name}>{item.name}</span>{' '}
                  <span className={s.by}>{item.by}</span>{' '}
                  {item.price !== undefined && <span className={s.price}>{money(item.price)}</span>}
                </motion.span>
              </motion.button>
            )
          })}
        </motion.div>
      </motion.div>

      {current && (
        <div className={s.detail}>
          {browsing && (
            <div className={s.steps}>
              <Button type="button" variant="secondary" iconOnly aria-label="Previous card" onClick={() => select((active - 1 + n) % n)}><ChevronLeft size={iconSize.md} aria-hidden="true" /></Button>
              <Button type="button" variant="secondary" iconOnly aria-label="Next card" onClick={() => select((active + 1) % n)}><ChevronRight size={iconSize.md} aria-hidden="true" /></Button>
            </div>
          )}
          <div className={s.about} key={current.id}>
            <h3 className={s.aboutName}>{current.name}</h3>
            <p className={s.aboutBy}>{current.kind === 'piece' ? `By ${current.by}` : current.by}{current.rating !== undefined && `, rated ${current.rating.toFixed(1)} of 5`}</p>
          </div>
          {current.price !== undefined && <span className={s.aboutPrice}><InlineCounter value={current.price} prefix="$" label="Price" /></span>}
          <Button type="button" variant={isSaved ? 'soft' : 'primary'} aria-pressed={isSaved} onClick={toggleSaved}>
            {isSaved ? <Check size={iconSize.md} aria-hidden="true" /> : <Heart size={iconSize.md} aria-hidden="true" />}
            {isSaved ? 'Saved' : 'Save'}
          </Button>
        </div>
      )}
      <p className={s.total} data-empty={!savedItems.length || undefined}>
        {savedItems.length ? `${summaryTitle}: ${savedItems.length} ${savedItems.length === 1 ? 'card' : 'cards'}, ${money(total)} in total` : 'Choose a card, then save it for later.'}
      </p>
      <span className={s.srOnly} role="status">{status}</span>
    </section>
  )
}
