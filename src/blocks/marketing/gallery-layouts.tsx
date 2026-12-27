'use client'
import { AnimatePresence, LayoutGroup, animate, motion, useMotionValue, type Variants } from 'motion/react'
import { ArrowDown, Heart, Layers, LayoutGrid, Library, List, Orbit, X, type LucideIcon } from 'lucide-react'
import { useCallback, useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { fade, pop, transitions } from '../../design-system/motion/presets'
import { iconSize, duration, stagger } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useTimeout } from '../../hooks/use-timers'
import { clamp, money } from '../../utilities/cx'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import { MORPH_ITEMS, type MorphItem } from './gallery-layouts-data'
import s from './gallery-layouts.module.css'

export type { MorphItem } from './gallery-layouts-data'
/** Layouts. The older names still work: masonry opens as shelves, fan as the pile and carousel as the ring. */
export type MorphView = 'grid' | 'masonry' | 'list' | 'fan' | 'carousel' | 'helix' | 'shelf' | 'stack'
type Mode = 'grid' | 'shelf' | 'list' | 'stack' | 'helix'

export interface GalleryLayoutsProps {
  /** Goods, makers and yard notes to browse. Goods carry a price and rating, makers carry their craft and notes carry a short text. */
  items?: MorphItem[]
  /** Layout shown first. */
  initialView?: MorphView
  /** Shop heading at the top of the panel. */
  title?: string
  /** Name of the collection, shown beside the heading. */
  collection?: string
  /** Heading of the saved list under the gallery. */
  summaryTitle?: string
}

const LEGACY: Record<MorphView, Mode> = { grid: 'grid', shelf: 'shelf', list: 'list', stack: 'stack', helix: 'helix', masonry: 'shelf', fan: 'stack', carousel: 'helix' }
const VIEWS: Array<{ id: Mode; label: string; Icon: LucideIcon }> = [
  { id: 'grid', label: 'Sheet', Icon: LayoutGrid },
  { id: 'shelf', label: 'Shelves', Icon: Library },
  { id: 'list', label: 'Price list', Icon: List },
  { id: 'stack', label: 'Pile', Icon: Layers },
  { id: 'helix', label: 'Ring', Icon: Orbit },
]
const SHELF_TITLE = { piece: 'Goods', maker: 'Makers', note: 'Yard notes' } as const
const TONES = ['teal', 'sky', 'orchid', 'violet', 'rose', 'amber'] as const
const SHELF_HEAD = 24

interface Slot { x: number; y: number; w: number; h: number; rot: number; rotY: number; z: number; s: number; o: number; zi: number }
interface Box { x: number; y: number; w: number; h: number }
interface Morph { from: Box; to: Box }
interface Label { y: number; text: string }
interface Arrangement { slots: Slot[]; height: number; cols: number; labels: Label[]; pad: number }

const flat = (x: number, y: number, w: number, h: number, i: number): Slot => ({ x, y, w, h, rot: 0, rotY: 0, z: 0, s: 1, o: 1, zi: i })

/** Where every card goes in a layout. `lead` is the card lifted to the top of the pile. */
function arrange(view: Mode, items: MorphItem[], W: number, H: number, lead: number | null): Arrangement {
  const n = items.length
  const indices = Array.from({ length: n }, (_, i) => i)
  const cols = W >= 640 ? 6 : W >= 440 ? 5 : W >= 340 ? 4 : 3
  const gap = W >= 400 ? 12 : 8
  const pad = W >= 400 ? 24 : 16
  const size = (W - pad * 2 - (cols - 1) * gap) / cols
  const base = { cols: 1, labels: [] as Label[], pad }
  if (view === 'grid') {
    const rows = Math.ceil(n / cols)
    const total = rows * size + (rows - 1) * gap
    return { ...base, cols, slots: indices.map((i) => flat(pad + (i % cols) * (size + gap), pad + Math.floor(i / cols) * (size + gap), size, size, i)), height: Math.max(H, pad * 2 + total) }
  }
  if (view === 'shelf') {
    const slots: Slot[] = []
    const labels: Label[] = []
    let y = pad
    for (const kind of ['piece', 'maker', 'note'] as const) {
      const mine = indices.filter((i) => items[i].kind === kind)
      if (!mine.length) continue
      labels.push({ y, text: SHELF_TITLE[kind] })
      y += SHELF_HEAD + gap
      const w = kind === 'note' ? Math.min(size * 1.8, W - pad * 2) : size
      const h = kind === 'piece' ? size * 1.25 : kind === 'note' ? size * 1.1 : size
      let x = pad
      mine.forEach((i) => {
        if (x + w > W - pad + 0.5 && x > pad) {
          x = pad
          y += h + gap
        }
        slots[i] = flat(x, y, w, h, i)
        x += w + gap
      })
      y += h + gap * 2
    }
    return { ...base, slots, labels, height: Math.max(H, y - gap + pad) }
  }
  if (view === 'list') {
    const w = Math.min(W - pad * 2, 620)
    const row = 56
    return { ...base, slots: indices.map((i) => flat((W - w) / 2, pad + i * (row + 6), w, row, i)), height: Math.max(H, pad * 2 + n * (row + 6) - 6) }
  }
  if (view === 'stack') {
    const w = W < 400 ? 104 : 128
    const h = Math.round(w * 1.25)
    return {
      ...base,
      slots: indices.map((i) => {
        const top = lead === i
        const rot = top ? 0 : (((i * 37) % 17) - 8) * 0.9
        const dx = top ? 0 : (((i * 53) % 23) - 11) * 4
        const dy = top ? -18 : (((i * 29) % 19) - 9) * 3
        return { x: W / 2 - w / 2 + dx, y: (H - h) / 2 + dy, w, h, rot, rotY: 0, z: 0, s: top ? 1.06 : 1, o: 1, zi: top ? 100 : i }
      }),
      height: H,
    }
  }
  const w = W < 400 ? 60 : 76
  const h = Math.round(w * 1.2)
  const R = Math.min(W * 0.34, 200)
  return {
    ...base,
    slots: indices.map((i) => {
      const phi = i * (360 / n)
      const rad = (phi * Math.PI) / 180
      return { x: W / 2 + R * Math.sin(rad) - w / 2, y: H / 2 - h / 2 + Math.sin(rad * 2) * H * 0.07, w, h, rot: 0, rotY: phi, z: R * Math.cos(rad), s: 1, o: 1, zi: i }
    }),
    height: H,
  }
}

const sheetVariants: Variants = {
  from: (c: Morph) => ({ x: c.from.x, y: c.from.y, width: c.from.w, height: c.from.h }),
  open: (c: Morph) => ({ x: c.to.x, y: c.to.y, width: c.to.w, height: c.to.h }),
}

const subOf = (item: MorphItem) => (item.kind === 'piece' ? `by ${item.by}` : item.by)
const priceOf = (item: MorphItem) => (item.kind === 'piece' ? money(item.price ?? 0) : '')
const labelOf = (item: MorphItem) =>
  item.kind === 'piece' ? `${item.name}, by ${item.by}, ${money(item.price ?? 0)}` : item.kind === 'maker' ? `${item.name}, ${item.by.toLowerCase()} maker` : `${item.note ?? ''} ${item.name}, ${item.by}, yard note`

/** A chandlery catalogue that regroups into a contact sheet, shelves, a price list, a loose pile and a turning ring. A tab strip picks the layout, each card opens into a panel, and anything you add collects in a refit list underneath. */
export function GalleryLayouts({ items = MORPH_ITEMS, initialView = 'grid', title = 'Kelp Row chandlery', collection = 'Autumn refit list', summaryTitle = 'Refit list' }: GalleryLayoutsProps) {
  const id = useId()
  const reduced = useReducedMotion()
  const later = useTimeout()
  const n = items.length
  const [view, setView] = useState<Mode>(LEGACY[initialView])
  const [hot, setHot] = useState<number | null>(null)
  const [active, setActive] = useState(0)
  const [wave, setWave] = useState<number | null>(null)
  const [size, setSize] = useState({ w: 648, h: 480 })
  const [open, setOpen] = useState<number | null>(null)
  const [morph, setMorph] = useState<Morph | null>(null)
  const [dimmed, setDimmed] = useState<number | null>(null)
  const [saved, setSaved] = useState<Set<string>>(() => new Set())
  const [moreBelow, setMoreBelow] = useState(false)
  const [status, setStatus] = useState('')
  const stage = useRef<HTMLDivElement>(null)
  const wrap = useRef<HTMLDivElement>(null)
  const cards = useRef<Array<HTMLButtonElement | null>>([])
  const radios = useRef<Array<HTMLButtonElement | null>>([])
  const closeBtn = useRef<HTMLButtonElement>(null)
  const drag = useRef({ x: 0, moved: 0, on: false })
  const live = useRef({ view, size, paused: false })
  const spin = useMotionValue(0)

  useEffect(() => {
    live.current = { view, size, paused: hot !== null || open !== null || drag.current.on }
  }, [view, size, hot, open])

  useEffect(() => {
    const el = stage.current
    if (!el) return
    const measure = () => setSize({ w: el.clientWidth || 648, h: el.clientHeight || 480 })
    measure()
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    ro?.observe(el)
    return () => ro?.disconnect()
  }, [])

  // Shift or sideways wheel turns the ring.
  useEffect(() => {
    const el = stage.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      if (live.current.view !== 'helix') return
      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.shiftKey ? e.deltaY : 0
      if (!delta) return
      e.preventDefault()
      spin.set(spin.get() - delta * 0.2)
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [spin])

  // The ring drifts on one camera transform; leaving it eases the camera back.
  useEffect(() => {
    if (view !== 'helix') {
      const cur = spin.get()
      if (cur === 0) return
      spin.set(((((cur + 180) % 360) + 360) % 360) - 180)
      const a = animate(spin, 0, reduced ? transitions.instant : transitions.layout)
      return () => a.stop()
    }
    if (reduced) return
    let raf = 0
    let last = performance.now()
    let visible = true
    const io = typeof IntersectionObserver === 'undefined' || !stage.current ? null : new IntersectionObserver(([e]) => { visible = e.isIntersecting })
    if (stage.current) io?.observe(stage.current)
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick)
      if (!visible || document.hidden || live.current.paused) { last = now; return }
      spin.set(spin.get() - ((now - last) / 1000) * 10)
      last = now
    }
    raf = requestAnimationFrame(tick)
    return () => { cancelAnimationFrame(raf); io?.disconnect() }
  }, [view, reduced, spin])

  const chooseView = (next: Mode, origin = active) => {
    if (next === view) return
    setWave(origin)
    later(() => setWave(null), 1200)
    setView(next)
    setStatus(`${VIEWS.find((v) => v.id === next)?.label} layout chosen`)
  }
  const radioKey = (e: KeyboardEvent<HTMLButtonElement>, at: number) => {
    const next = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? (at + 1) % VIEWS.length : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? (at + VIEWS.length - 1) % VIEWS.length : e.key === 'Home' ? 0 : e.key === 'End' ? VIEWS.length - 1 : -1
    if (next < 0) return
    e.preventDefault()
    chooseView(VIEWS[next].id)
    radios.current[next]?.focus()
  }

  const { slots, height, cols, labels, pad } = useMemo(() => arrange(view, items, size.w, size.h, view === 'stack' ? (hot ?? active) : null), [view, items, size, hot, active])

  // Show a cue while there are cards below the visible part of the frame.
  const measureScroll = useCallback(() => {
    const el = stage.current
    if (!el) return
    setMoreBelow(el.scrollHeight - el.scrollTop - el.clientHeight > 12)
  }, [])
  useEffect(() => {
    const el = stage.current
    if (el && (view === 'helix' || view === 'stack') && el.scrollTop) el.scrollTop = 0
    measureScroll()
  }, [height, view, size, measureScroll])

  const focusCard = (i: number) => {
    const next = clamp(i, 0, n - 1)
    setActive(next)
    cards.current[next]?.focus()
  }
  const cardKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const step = view === 'grid' ? cols : 1
    if (e.key === 'ArrowRight') focusCard(i + 1)
    else if (e.key === 'ArrowLeft') focusCard(i - 1)
    else if (e.key === 'ArrowDown') focusCard(i + step)
    else if (e.key === 'ArrowUp') focusCard(i - step)
    else if (e.key === 'Home') focusCard(0)
    else if (e.key === 'End') focusCard(n - 1)
    else return
    e.preventDefault()
  }

  const openCard = (i: number) => {
    if (drag.current.moved > 6) return
    const el = cards.current[i]
    const box = wrap.current?.getBoundingClientRect()
    if (!el || !box) return
    const r = el.getBoundingClientRect()
    const w = Math.min(300, size.w - 32)
    const h = Math.min(400, size.h - 32)
    setActive(i)
    setDimmed(i)
    setMorph({ from: { x: r.left - box.left, y: r.top - box.top, w: r.width, h: r.height }, to: { x: 16, y: 16, w, h } })
    setOpen(i)
    setStatus(`${items[i].name} panel opened`)
  }
  const close = () => {
    if (open === null) return
    const el = cards.current[open]
    const box = wrap.current?.getBoundingClientRect()
    if (el && box && morph) {
      const r = el.getBoundingClientRect()
      setMorph({ ...morph, from: { x: r.left - box.left, y: r.top - box.top, w: r.width, h: r.height } })
    }
    cards.current[open]?.focus()
    setOpen(null)
    setStatus('Panel closed')
  }
  useEffect(() => { if (open !== null) closeBtn.current?.focus() }, [open])

  // Drag turns the ring.
  const down = (e: ReactPointerEvent<HTMLDivElement>) => {
    drag.current = { x: e.clientX, moved: 0, on: true }
  }
  const move = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d.on || view !== 'helix') return
    const dx = e.clientX - d.x
    d.x = e.clientX
    d.moved += Math.abs(dx)
    if (d.moved < 6) return
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) { e.currentTarget.setPointerCapture(e.pointerId); stage.current?.setAttribute('data-dragging', 'true') }
    spin.set(spin.get() + dx * 0.4)
  }
  const up = () => {
    drag.current.on = false
    stage.current?.removeAttribute('data-dragging')
    window.setTimeout(() => { drag.current.moved = 0 }, 0)
  }

  const opened = open !== null ? items[open] : null
  const toneOf = (i: number) => ({ '--tone': `var(--tone-${TONES[i % TONES.length]})` }) as CSSProperties
  const pieces = items.filter((x) => x.kind === 'piece')
  const savedItems = items.filter((x) => saved.has(x.id))
  const subtotal = savedItems.reduce((sum, x) => sum + (x.kind === 'piece' ? x.price ?? 0 : 0), 0)
  const toggleSaved = (item: MorphItem) => {
    const had = saved.has(item.id)
    setSaved((prev) => { const next = new Set(prev); if (next.has(item.id)) next.delete(item.id); else next.add(item.id); return next })
    setStatus(had ? `${item.name} taken off the ${summaryTitle.toLowerCase()}` : `${item.name} added to the ${summaryTitle.toLowerCase()}`)
  }
  const verb = (item: MorphItem, on: boolean) => (item.kind === 'piece' ? (on ? 'On the list' : 'Add to list') : item.kind === 'maker' ? (on ? 'Following' : 'Follow') : on ? 'Pinned' : 'Pin note')

  return (
    <section className={s.root} data-house="" aria-labelledby={`${id}-title`}>
      <header className={s.head}>
        <h2 id={`${id}-title`} className={s.title}>{title}</h2>
        <p className={s.sub}>{collection}</p>
      </header>

      <div className={s.bar}>
        <LayoutGroup id={id}>
          <div className={s.switch} role="radiogroup" aria-label="Layout">
            {VIEWS.map(({ id: v, label, Icon }, at) => (
              <button key={v} ref={(el) => { radios.current[at] = el }} type="button" role="radio" aria-checked={view === v} tabIndex={view === v ? 0 : -1} className={s.opt} onClick={() => chooseView(v)} onKeyDown={(e) => radioKey(e, at)}>
                <Icon size={iconSize.md} aria-hidden="true" />
                <span>{label}</span>
                {view === v && <motion.span layoutId="morph-rule" className={s.rule} transition={reduced ? transitions.instant : transitions.layout} />}
              </button>
            ))}
          </div>
        </LayoutGroup>
        <p className={s.hint}>Enter opens a card. Arrow keys step between cards.</p>
      </div>

      <div ref={wrap} className={s.wrap} onKeyDown={(e) => { if (e.key === 'Escape' && open !== null) { e.stopPropagation(); close() } }}>
        <div
          ref={stage}
          className={s.stage}
          data-view={view}
          role="group"
          aria-roledescription="gallery"
          aria-label={`${n} cards shown as ${VIEWS.find((v) => v.id === view)?.label.toLowerCase()}. Arrow keys step between cards, Enter opens a card.`}
          inert={open !== null ? true : undefined}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          onScroll={measureScroll}
        >
          <motion.div className={s.ring} style={{ height, rotateY: spin }}>
            <AnimatePresence initial={false}>
              {view === 'shelf' && labels.map((l) => (
                <motion.h3 key={l.text} className={s.shelfLabel} style={{ top: l.y, left: pad, width: size.w - pad * 2, height: SHELF_HEAD }} {...(reduced ? {} : fade)}>{l.text}</motion.h3>
              ))}
            </AnimatePresence>
            {items.map((item, i) => {
              const t = slots[i]
              const delay = wave === null || reduced ? 0 : Math.min(Math.abs(i - wave), 12) * stagger.item
              return (
                <motion.button
                  key={item.id}
                  ref={(el) => { cards.current[i] = el }}
                  type="button"
                  className={s.card}
                  data-kind={item.kind}
                  data-view={view}
                  data-art={!!item.picture}
                  data-dim={dimmed === i}
                  tabIndex={active === i ? 0 : -1}
                  aria-label={labelOf(item)}
                  initial={false}
                  animate={{ x: t.x, y: t.y, z: t.z, width: t.w, height: t.h, rotate: t.rot, rotateY: t.rotY, scale: t.s, opacity: t.o }}
                  transition={reduced ? transitions.instant : { ...transitions.layout, delay }}
                  style={{ zIndex: t.zi, pointerEvents: t.o === 0 ? 'none' : undefined, ...toneOf(i) }}
                  onClick={() => openCard(i)}
                  onKeyDown={(e) => cardKey(e, i)}
                  onFocus={() => { setActive(i); setHot(i) }}
                  onBlur={() => setHot(null)}
                  onPointerEnter={() => setHot(i)}
                  onPointerLeave={() => setHot(null)}
                >
                  {item.picture ? <img className={s.vis} src={item.picture} alt="" draggable={false} /> : item.kind === 'maker' ? <img className={s.vis} src={v2Avatar(item.name)} alt="" draggable={false} /> : item.kind === 'piece' ? <span className={s.swatch} aria-hidden="true" /> : null}
                  {item.kind === 'note' && <span className={s.noteText} aria-hidden="true">{item.note}</span>}{' '}
                  <span className={s.meta} aria-hidden="true">
                    <span className={s.name}>{item.name}</span>{' '}
                    <span className={s.subline}>{subOf(item)}</span>{' '}
                    <span className={s.price}>{priceOf(item)}</span>
                  </span>
                </motion.button>
              )
            })}
          </motion.div>
        </div>

        <AnimatePresence initial={false}>
          {moreBelow && open === null && (
            <motion.button
              key="more"
              type="button"
              className={s.more}
              {...(reduced ? {} : fade)}
              onClick={() => stage.current?.scrollBy({ top: Math.max(120, size.h * 0.7), behavior: reduced ? 'auto' : 'smooth' })}
            >
              <ArrowDown size={iconSize.sm} aria-hidden="true" />
              More below
            </motion.button>
          )}
        </AnimatePresence>

        <AnimatePresence custom={morph ?? undefined} onExitComplete={() => setDimmed(null)}>
          {open !== null && opened && morph && (
            <motion.div key="scrim" className={s.scrim} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={transitions.enter} onClick={close} />
          )}
          {open !== null && opened && morph && (
            <motion.div
              key="sheet"
              className={s.sheet}
              data-house=""
              role="dialog"
              aria-modal="true"
              aria-label={opened.name}
              custom={morph}
              variants={sheetVariants}
              initial="from"
              animate="open"
              exit="from"
              transition={reduced ? transitions.instant : transitions.layout}
              style={toneOf(open)}
            >
              <button ref={closeBtn} type="button" className={s.close} aria-label="Close" onClick={close}><X size={iconSize.md} aria-hidden="true" /></button>
              <div className={s.hero} data-kind={opened.kind} data-plain={!opened.picture && opened.kind !== 'maker'}>
                {opened.picture || opened.kind === 'maker' ? <img src={opened.picture ?? v2Avatar(opened.name)} alt="" /> : <span className={s.heroText}>{opened.kind === 'note' ? opened.note : opened.name}</span>}
              </div>
              <motion.div className={s.body} initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { ...transitions.enter, delay: reduced ? 0 : duration.exit } }} exit={{ opacity: 0, transition: transitions.instant }}>
                <h3 className={s.sheetTitle}>{opened.name}</h3>
                <p className={s.facts}>
                  {opened.kind === 'piece' ? (
                    <><b>{money(opened.price ?? 0)}</b><span>made by {opened.by}</span><span>{opened.rating?.toFixed(1)} out of 5 from buyers</span></>
                  ) : opened.kind === 'maker' ? (
                    <><span>{opened.by}</span><span>{pieces.filter((p) => p.by === opened.name).length} goods in this list</span></>
                  ) : (
                    <span>{opened.by}</span>
                  )}
                </p>
                <div className={s.actions}>
                  <button type="button" className={s.btn} aria-pressed={saved.has(opened.id)} onClick={() => toggleSaved(opened)}>
                    <Heart size={iconSize.md} aria-hidden="true" fill={saved.has(opened.id) ? 'currentColor' : 'none'} />
                    {verb(opened, saved.has(opened.id))}
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <footer className={s.list}>
        <h3 className={s.listTitle}>{summaryTitle}</h3>
        <div className={s.listBody}>
          {savedItems.length === 0 ? (
            <p className={s.empty}>Nothing saved yet. Open a card and add it here.</p>
          ) : (
            <ul className={s.chips}>
              <AnimatePresence initial={false} mode="popLayout">
                {savedItems.map((x) => (
                  <motion.li key={x.id} layout={reduced ? false : 'position'} {...(reduced ? {} : pop)}>
                    <button type="button" className={s.chip} aria-label={`Remove ${x.name}`} onClick={() => toggleSaved(x)}>
                      {x.name}
                      <X size={iconSize.xs} aria-hidden="true" />
                    </button>
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>
          )}
          {subtotal > 0 && <p className={s.subtotal}>Goods on the list: {money(subtotal)}</p>}
        </div>
      </footer>
      <span className={s.srOnly} role="status" aria-live="polite">{status}</span>
    </section>
  )
}
