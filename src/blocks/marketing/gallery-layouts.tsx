'use client'
import { AnimatePresence, LayoutGroup, animate, motion, useMotionValue, type Variants } from 'motion/react'
import { GalleryHorizontal, Heart, LayoutDashboard, LayoutGrid, Layers, Orbit, Rows3, X, type LucideIcon } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { transitions } from '../../design-system/motion/presets'
import { stagger } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useTimeout } from '../../hooks/use-timers'
import { clamp, money } from '../../utilities/cx'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import { InlineCounter } from '../../components/kit/kit'
import { MORPH_ITEMS, type MorphItem } from './gallery-layouts-data'
import s from './gallery-layouts.module.css'

export type { MorphItem } from './gallery-layouts-data'
export type MorphView = 'grid' | 'masonry' | 'list' | 'fan' | 'carousel' | 'helix'

export interface GalleryLayoutsProps {
  /** Pieces and makers to browse. Pieces carry a price and rating; makers carry their craft. */
  items?: MorphItem[]
  /** Layout shown first. */
  initialView?: MorphView
  /** Brand heading above the gallery. */
  title?: string
  /** Name of the collection, shown under the heading. */
  collection?: string
  /** Heading of the totals card under the gallery. */
  summaryTitle?: string
}

const VIEWS: Array<{ id: MorphView; label: string; Icon: LucideIcon }> = [
  { id: 'grid', label: 'Grid', Icon: LayoutGrid },
  { id: 'masonry', label: 'Masonry', Icon: LayoutDashboard },
  { id: 'list', label: 'List', Icon: Rows3 },
  { id: 'fan', label: 'Fan', Icon: Layers },
  { id: 'carousel', label: 'Carousel', Icon: GalleryHorizontal },
  { id: 'helix', label: 'Helix', Icon: Orbit },
]
const TONES = ['teal', 'sky', 'orchid', 'violet', 'rose', 'amber'] as const
const RATIOS = [1, 1.35, 1.15, 1.6, 1.05, 1.4]

interface Slot { x: number; y: number; w: number; h: number; rot: number; rotY: number; z: number; s: number; o: number; zi: number }
interface Box { x: number; y: number; w: number; h: number }
interface Morph { from: Box; to: Box }

const flat = (x: number, y: number, w: number, h: number, i: number): Slot => ({ x, y, w, h, rot: 0, rotY: 0, z: 0, s: 1, o: 1, zi: i })

/** Where every card goes in a layout. `pos` is the carousel position, `hot` the lifted fan card. */
function arrange(view: MorphView, n: number, W: number, H: number, pos: number, hot: number | null): { slots: Slot[]; height: number } {
  const indices = Array.from({ length: n }, (_, i) => i)
  const cols = W >= 560 ? 6 : W >= 400 ? 4 : 3
  const gap = W >= 400 ? 14 : 10
  const pad = W >= 400 ? 24 : 16
  const size = (W - pad * 2 - (cols - 1) * gap) / cols
  if (view === 'grid') {
    const rows = Math.ceil(n / cols)
    const total = rows * size + (rows - 1) * gap
    const y0 = Math.max(pad, (H - total) / 2)
    return { slots: indices.map((i) => flat(pad + (i % cols) * (size + gap), y0 + Math.floor(i / cols) * (size + gap), size, size, i)), height: Math.max(H, y0 * 2 + total) }
  }
  if (view === 'masonry') {
    const colY = Array.from({ length: cols }, () => 0)
    const placed = indices.map((i) => {
      const h = Math.round(size * RATIOS[i % RATIOS.length])
      const c = colY.indexOf(Math.min(...colY))
      const y = colY[c]
      colY[c] += h + gap
      return { c, y, h }
    })
    const total = Math.max(...colY) - gap
    const y0 = Math.max(pad, (H - total) / 2)
    return { slots: placed.map((p, i) => flat(pad + p.c * (size + gap), y0 + p.y, size, p.h, i)), height: Math.max(H, y0 * 2 + total) }
  }
  if (view === 'list') {
    const w = Math.min(W - pad * 2, 560)
    const row = 52
    return { slots: indices.map((i) => flat((W - w) / 2, pad + i * (row + 8), w, row, i)), height: pad * 2 + n * (row + 8) - 8 }
  }
  if (view === 'fan') {
    const w = W < 400 ? 72 : 96
    const h = W < 400 ? 96 : 128
    const spread = W < 500 ? 76 : 92
    const R = W < 500 ? 300 : 380
    const top = H * 0.36
    return {
      slots: indices.map((i) => {
        const a = ((i / (n - 1) - 0.5) * spread * Math.PI) / 180
        const lift = hot === i ? 22 : 0
        return { x: W / 2 + R * Math.sin(a) - w / 2, y: top + R * (1 - Math.cos(a)) - lift, w, h, rot: (a * 180) / Math.PI, rotY: 0, z: 0, s: hot === i ? 1.06 : 1, o: 1, zi: i + (hot === i ? 100 : 0) }
      }),
      height: H,
    }
  }
  if (view === 'carousel') {
    const w = W < 400 ? 96 : 120
    const h = Math.round(w * 1.3)
    return {
      slots: indices.map((i) => {
        const d = i - pos
        const ad = Math.abs(d)
        return { x: W / 2 + d * (w + 16) - w / 2, y: (H - h) / 2, w, h, rot: 0, rotY: clamp(-d * 14, -50, 50), z: -ad * 30, s: Math.max(0.74, 1 - ad * 0.1), o: ad > 4 ? 0 : 1 - ad * 0.14, zi: Math.round(100 - ad * 10) }
      }),
      height: H,
    }
  }
  const w = W < 400 ? 56 : 72
  const R = Math.min(W * 0.34, 200)
  const span = H * 0.62
  return {
    slots: indices.map((i) => {
      const phi = i * (720 / n)
      const rad = (phi * Math.PI) / 180
      return { x: W / 2 + R * Math.sin(rad) - w / 2, y: H / 2 - span / 2 + (i / (n - 1)) * span - w / 2, w, h: w, rot: 0, rotY: phi, z: R * Math.cos(rad), s: 1, o: 1, zi: i }
    }),
    height: H,
  }
}

const sheetVariants: Variants = {
  from: (c: Morph) => ({ x: c.from.x, y: c.from.y, width: c.from.w, height: c.from.h }),
  open: (c: Morph) => ({ x: c.to.x, y: c.to.y, width: c.to.w, height: c.to.h }),
}

/** A catalogue that flies between grid, masonry, list, fan, carousel and a 3D helix, with an open view for each card. */
export function GalleryLayouts({ items = MORPH_ITEMS, initialView = 'grid', title = 'Kiln & Loom', collection = 'Autumn collection', summaryTitle = 'Autumn edit' }: GalleryLayoutsProps) {
  const id = useId()
  const reduced = useReducedMotion()
  const later = useTimeout()
  const n = items.length
  const [view, setView] = useState<MorphView>(initialView)
  const [pos, setPos] = useState(Math.floor(n / 2))
  const [hot, setHot] = useState<number | null>(null)
  const [active, setActive] = useState(0)
  const [wave, setWave] = useState<number | null>(null)
  const [size, setSize] = useState({ w: 648, h: 540 })
  const [open, setOpen] = useState<number | null>(null)
  const [morph, setMorph] = useState<Morph | null>(null)
  const [dimmed, setDimmed] = useState<number | null>(null)
  const [saved, setSaved] = useState<Set<string>>(() => new Set())
  const [status, setStatus] = useState('')
  const stage = useRef<HTMLDivElement>(null)
  const wrap = useRef<HTMLDivElement>(null)
  const cards = useRef<Array<HTMLButtonElement | null>>([])
  const radios = useRef<Array<HTMLButtonElement | null>>([])
  const closeBtn = useRef<HTMLButtonElement>(null)
  const drag = useRef({ x: 0, moved: 0, on: false })
  const live = useRef({ view, pos, size, paused: false })
  const spin = useMotionValue(0)

  useEffect(() => {
    live.current = { view, pos, size, paused: hot !== null || open !== null || drag.current.on }
  }, [view, pos, size, hot, open])

  useEffect(() => {
    const el = stage.current
    if (!el) return
    const measure = () => setSize({ w: el.clientWidth || 648, h: el.clientHeight || 540 })
    measure()
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    ro?.observe(el)
    return () => ro?.disconnect()
  }, [])

  // Wheel only turns the carousel and helix for horizontal or shift scrolls.
  useEffect(() => {
    const el = stage.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      const { view: v, size: sz } = live.current
      if (v !== 'carousel' && v !== 'helix') return
      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.shiftKey ? e.deltaY : 0
      if (!delta) return
      e.preventDefault()
      if (v === 'carousel') setPos((p) => clamp(p + delta / ((sz.w < 400 ? 96 : 120) + 16), 0, n - 1))
      else spin.set(spin.get() - delta * 0.2)
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [n, spin])

  // The helix drifts on one camera transform; leaving it eases the camera back.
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

  const chooseView = (next: MorphView, origin = active) => {
    if (next === view) return
    setWave(origin)
    later(() => setWave(null), 1200)
    setPos(origin)
    setView(next)
    setStatus(`${VIEWS.find((v) => v.id === next)?.label} layout`)
  }
  const radioKey = (e: KeyboardEvent<HTMLButtonElement>, at: number) => {
    const next = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? (at + 1) % VIEWS.length : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? (at + VIEWS.length - 1) % VIEWS.length : e.key === 'Home' ? 0 : e.key === 'End' ? VIEWS.length - 1 : -1
    if (next < 0) return
    e.preventDefault()
    chooseView(VIEWS[next].id)
    radios.current[next]?.focus()
  }

  const { slots, height } = useMemo(() => arrange(view, n, size.w, size.h, pos, view === 'fan' ? hot : null), [view, n, size, pos, hot])

  const focusCard = (i: number) => {
    const next = clamp(i, 0, n - 1)
    setActive(next)
    if (view === 'carousel') setPos(next)
    cards.current[next]?.focus()
  }
  const cardKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const at = VIEWS.findIndex((v) => v.id === view)
    if (e.key === 'ArrowLeft') chooseView(VIEWS[(at + VIEWS.length - 1) % VIEWS.length].id, i)
    else if (e.key === 'ArrowRight') chooseView(VIEWS[(at + 1) % VIEWS.length].id, i)
    else if (e.key === 'ArrowUp') focusCard(i - 1)
    else if (e.key === 'ArrowDown') focusCard(i + 1)
    else if (e.key === 'Home') focusCard(0)
    else if (e.key === 'End') focusCard(n - 1)
    else return
    e.preventDefault()
  }

  const openCard = (i: number) => {
    if (drag.current.moved > 6) return
    if (view === 'carousel' && Math.round(pos) !== i) { setPos(i); setActive(i); return }
    const el = cards.current[i]
    const box = wrap.current?.getBoundingClientRect()
    if (!el || !box) return
    const r = el.getBoundingClientRect()
    const w = Math.min(360, size.w - 32)
    const h = Math.min(450, size.h - 32)
    setActive(i)
    setDimmed(i)
    setMorph({ from: { x: r.left - box.left, y: r.top - box.top, w: r.width, h: r.height }, to: { x: (box.width - w) / 2, y: (box.height - h) / 2, w, h } })
    setOpen(i)
    setStatus(`${items[i].name} opened`)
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
    setStatus('Card closed')
  }
  useEffect(() => { if (open !== null) closeBtn.current?.focus() }, [open])

  // Drag turns the carousel and the helix.
  const down = (e: ReactPointerEvent<HTMLDivElement>) => {
    drag.current = { x: e.clientX, moved: 0, on: true }
  }
  const move = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d.on || (view !== 'carousel' && view !== 'helix')) return
    const dx = e.clientX - d.x
    d.x = e.clientX
    d.moved += Math.abs(dx)
    if (d.moved < 6) return
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) { e.currentTarget.setPointerCapture(e.pointerId); stage.current?.setAttribute('data-dragging', 'true') }
    if (view === 'carousel') setPos((p) => clamp(p - dx / ((size.w < 400 ? 96 : 120) + 16), 0, n - 1))
    else spin.set(spin.get() + dx * 0.4)
  }
  const up = () => {
    drag.current.on = false
    stage.current?.removeAttribute('data-dragging')
    if (view === 'carousel') setPos((p) => Math.round(p))
    window.setTimeout(() => { drag.current.moved = 0 }, 0)
  }

  const pieces = items.filter((x) => x.kind === 'piece')
  const makers = items.filter((x) => x.kind === 'maker')
  const rating = pieces.length ? Math.round((pieces.reduce((a, x) => a + (x.rating ?? 0), 0) / pieces.length) * 10) / 10 : 0
  const opened = open !== null ? items[open] : null
  const toneOf = (i: number) => ({ '--tone': `var(--tone-${TONES[i % TONES.length]})` }) as CSSProperties
  const toggleSaved = (item: MorphItem) => setSaved((prev) => { const next = new Set(prev); if (next.has(item.id)) next.delete(item.id); else next.add(item.id); return next })

  return (
    <div className={s.root}>
      <header>
        <h2 className={s.title}>{title}</h2>
        <p className={s.sub}>{collection} · {pieces.length} pieces by {makers.length} makers</p>
      </header>
      <LayoutGroup id={id}>
        <div className={s.switch} role="radiogroup" aria-label="Layout">
          {VIEWS.map(({ id: v, label, Icon }, at) => (
            <button key={v} ref={(el) => { radios.current[at] = el }} type="button" role="radio" aria-checked={view === v} aria-label={label} tabIndex={view === v ? 0 : -1} className={s.opt} onClick={() => chooseView(v)} onKeyDown={(e) => radioKey(e, at)}>
              {view === v && <motion.span layoutId="morph-pill" className={s.pill} transition={reduced ? transitions.instant : transitions.layout} />}
              <span className={s.optInner}><Icon size={16} aria-hidden="true" /><span className={s.optLabel}>{label}</span></span>
            </button>
          ))}
        </div>
      </LayoutGroup>
      <p className={s.hint}>Select a card for details</p>
      <div ref={wrap} className={s.wrap} onKeyDown={(e) => { if (e.key === 'Escape' && open !== null) { e.stopPropagation(); close() } }}>
        <div
          ref={stage}
          className={s.stage}
          data-view={view}
          role="group"
          aria-roledescription="gallery"
          aria-label={`${n} cards shown as ${view}. Left and right arrows on a card change the layout, up and down move between cards, Enter opens the card.`}
          inert={open !== null ? true : undefined}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
        >
          <motion.div className={s.ring} style={{ height, rotateY: spin }}>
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
                  aria-label={item.kind === 'piece' ? `${item.name}, ${money(item.price ?? 0)}, by ${item.by}` : `${item.name}, maker of ${item.by.toLowerCase()}`}
                  initial={false}
                  animate={{ x: t.x, y: t.y, z: t.z, width: t.w, height: t.h, rotate: t.rot, rotateY: t.rotY, scale: t.s, opacity: t.o }}
                  transition={reduced ? transitions.instant : { ...transitions.layout, delay }}
                  style={{ zIndex: t.zi, pointerEvents: t.o === 0 ? 'none' : undefined, ...toneOf(i) }}
                  onClick={() => openCard(i)}
                  onKeyDown={(e) => cardKey(e, i)}
                  onFocus={() => { setActive(i); setHot(i); if (view === 'carousel') setPos(i) }}
                  onBlur={() => setHot(null)}
                  onPointerEnter={() => setHot(i)}
                  onPointerLeave={() => setHot(null)}
                >
                  {item.picture ? <img className={s.vis} src={item.picture} alt="" draggable={false} /> : item.kind === 'maker' ? <img className={s.vis} src={v2Avatar(item.name)} alt="" draggable={false} /> : <span className={s.swatch} aria-hidden="true" />}
                  <span className={s.meta} aria-hidden="true">
                    <span className={s.name}>{item.name}</span>
                    <span className={s.price}>{item.kind === 'piece' ? money(item.price ?? 0) : item.by}</span>
                  </span>
                </motion.button>
              )
            })}
          </motion.div>
        </div>

        <AnimatePresence custom={morph ?? undefined} onExitComplete={() => setDimmed(null)}>
          {open !== null && opened && morph && (
            <motion.div key="scrim" className={s.scrim} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={transitions.enter} onClick={close} />
          )}
          {open !== null && opened && morph && (
            <motion.div
              key="sheet"
              className={s.sheet}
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
              <button ref={closeBtn} type="button" className={s.close} aria-label="Close" onClick={close}><X size={16} aria-hidden="true" /></button>
              <div className={s.hero} data-kind={opened.kind} data-plain={!opened.picture && opened.kind === 'piece'}>
                {opened.picture || opened.kind === 'maker' ? <img src={opened.picture ?? v2Avatar(opened.name)} alt="" /> : <span className={s.heroText}>{opened.name}</span>}
              </div>
              <motion.div className={s.body} initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { ...transitions.enter, delay: reduced ? 0 : 0.12 } }} exit={{ opacity: 0, transition: transitions.instant }}>
                <h3 className={s.sheetTitle}>{opened.name}</h3>
                <p className={s.facts}>
                  {opened.kind === 'piece' ? (
                    <><b>{money(opened.price ?? 0)}</b><span>by {opened.by}</span><span>{opened.rating?.toFixed(1)} rating</span></>
                  ) : (
                    <><span>{opened.by}</span><span>{pieces.filter((p) => p.by === opened.name).length} pieces</span></>
                  )}
                </p>
                <div className={s.actions}>
                  <button type="button" className={s.btn} aria-pressed={saved.has(opened.id)} onClick={() => toggleSaved(opened)}>
                    <Heart size={16} aria-hidden="true" fill={saved.has(opened.id) ? 'currentColor' : 'none'} />
                    {opened.kind === 'piece' ? (saved.has(opened.id) ? 'Saved' : 'Save') : saved.has(opened.id) ? 'Following' : 'Follow'}
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <section className={s.edit} aria-labelledby={`${id}-edit`}>
        <div className={s.editHead}>
          <h3 id={`${id}-edit`} className={s.editTitle}>{summaryTitle}</h3>
          <p className={s.editSub}>Objects and makers</p>
        </div>
        <dl className={s.stats}>
          <div className={s.stat}><dt>Pieces</dt><dd><InlineCounter value={pieces.length} /></dd></div>
          <div className={s.stat}><dt>Makers</dt><dd><InlineCounter value={makers.length} /></dd></div>
          <div className={s.stat}><dt>Avg rating</dt><dd><InlineCounter value={rating} decimals={1} /></dd></div>
        </dl>
      </section>
      <span className={s.srOnly} role="status" aria-live="polite">{status}</span>
    </div>
  )
}
