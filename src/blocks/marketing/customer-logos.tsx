'use client'
import { ArrowUpRight, ChevronLeft, ChevronRight } from 'lucide-react'
import { useCallback, useEffect, useId, useRef, useState, type CSSProperties, type FocusEvent, type KeyboardEvent, type PointerEvent } from 'react'
import { GlideHighlight } from '../../design-system/motion/indicator'
import { iconSize, spring } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import { Button } from '../../components/actions/button/button'
import { Dialog, DialogContent } from '../../components/overlays/dialog/dialog'
import { InlineCounter } from '../../components/kit/kit'
import { sampleBrands, shapePaths, type LogoFieldBrand } from './customer-logos-data'
import { useReveal } from './customer-logos-reveal'
import s from './customer-logos.module.css'

export type { LogoFieldBrand, LogoCaseStudy, LogoShape } from './customer-logos-data'
export { sampleBrands } from './customer-logos-data'

export type CustomerLogosProps = {
  /** Customers to list. Only entries with a caseStudy become buttons. */
  brands?: LogoFieldBrand[]
  /** Number that rolls up in the heading when it scrolls into view. */
  count?: number
  /** Heading text. {count} is replaced by the rolling number. */
  title?: string
  /** Line under the heading. */
  description?: string
  /** Quiet line under the wall, used to label sample data. Pass an empty string to hide it. */
  note?: string
  /** Called when a story opens. Return false to handle it yourself, such as routing, instead of showing the dialog. */
  onOpenCaseStudy?: (brand: LogoFieldBrand) => boolean | void
  /** Extra class on the section. */
  className?: string
}

const RADIUS = 200
const PUSH = 24
const K = spring.responsive.stiffness
const C = spring.responsive.damping

type Body = { x: number; y: number; vx: number; vy: number }

function Mark({ brand }: { brand: LogoFieldBrand }) {
  return (
    <svg viewBox="0 0 24 24" className={s.svg} aria-hidden="true" style={{ color: `var(--${brand.tone})` }}>
      <path d={shapePaths[brand.shape]} fill="currentColor" fillRule="evenodd" />
    </svg>
  )
}

/** A customer logo wall. The logos part around the pointer and spring back, and each one opens its story in a dialog that steps through the rest. */
export function CustomerLogos({ brands = sampleBrands, count = 2400, title = 'Where {count} teams plan their work', description = 'Choose a logo to read that team’s story.', note = 'Sample customers and figures.', onOpenCaseStudy, className }: CustomerLogosProps) {
  const reduced = useReducedMotion()
  const reveal = useReveal<HTMLUListElement>()
  const titleId = useId()
  const [openId, setOpenId] = useState<string | null>(null)
  const [shownId, setShownId] = useState<string | null>(null)
  const [active, setActive] = useState(0)
  const bodies = useRef<Body[]>([])
  const inner = useRef<(HTMLElement | null)[]>([])
  const cells = useRef<(HTMLElement | null)[]>([])
  const focusables = useRef<(HTMLElement | null)[]>([])
  const pointer = useRef<{ x: number; y: number } | null>(null)
  const frame = useRef(0)
  const last = useRef(0)

  const tick = useCallback((now: number) => {
    const dt = Math.min((now - last.current) / 1000, 1 / 30)
    last.current = now
    const p = pointer.current
    // Read every cell before writing any transform, so one frame costs one layout.
    const centres = cells.current.map((cell) => {
      if (!p || !cell) return null
      const r = cell.getBoundingClientRect()
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
    })
    let moving = false
    brands.forEach((_, i) => {
      const body = (bodies.current[i] ??= { x: 0, y: 0, vx: 0, vy: 0 })
      const centre = centres[i]
      let tx = 0
      let ty = 0
      if (p && centre) {
        const dx = centre.x - p.x
        const dy = centre.y - p.y
        const d = Math.hypot(dx, dy)
        // The logo under the pointer stays put so it can be clicked; its neighbours make room.
        if (d > 40 && d < RADIUS) {
          const force = Math.sin((Math.PI * (d - 40)) / (RADIUS - 40)) * PUSH
          tx = (dx / d) * force
          ty = (dy / d) * force
        }
      }
      body.vx += (K * (tx - body.x) - C * body.vx) * dt
      body.vy += (K * (ty - body.y) - C * body.vy) * dt
      body.x += body.vx * dt
      body.y += body.vy * dt
      if (Math.abs(tx - body.x) > 0.05 || Math.abs(ty - body.y) > 0.05 || Math.abs(body.vx) > 0.5 || Math.abs(body.vy) > 0.5) moving = true
      else { body.x = tx; body.y = ty; body.vx = body.vy = 0 }
      const node = inner.current[i]
      if (node) node.style.transform = body.x || body.y ? `translate3d(${body.x.toFixed(2)}px, ${body.y.toFixed(2)}px, 0)` : ''
    })
    frame.current = moving ? requestAnimationFrame(tick) : 0
  }, [brands])

  const wake = useCallback(() => {
    if (frame.current) return
    last.current = performance.now()
    frame.current = requestAnimationFrame(tick)
  }, [tick])

  useEffect(() => () => cancelAnimationFrame(frame.current), [])
  useEffect(() => {
    if (!reduced) return
    pointer.current = null
    inner.current.forEach((n) => { if (n) n.style.transform = '' })
    bodies.current = []
  }, [reduced])

  const move = (e: PointerEvent<HTMLElement>) => {
    if (reduced || e.pointerType === 'touch') return
    pointer.current = { x: e.clientX, y: e.clientY }
    wake()
  }
  const leave = () => { pointer.current = null; wake() }
  const focusIn = (i: number) => (e: FocusEvent<HTMLElement>) => {
    setActive(i)
    if (reduced || !e.currentTarget.matches(':focus-visible')) return
    const r = e.currentTarget.getBoundingClientRect()
    pointer.current = { x: r.left + r.width / 2, y: r.top + r.height / 2 }
    wake()
  }

  const stories = brands.filter((b) => b.caseStudy)
  const current = brands.find((b) => b.id === (openId ?? shownId))
  const at = current ? stories.findIndex((b) => b.id === current.id) : -1

  const open = (brand: LogoFieldBrand) => {
    if (!brand.caseStudy) return
    if (onOpenCaseStudy?.(brand) === false) return
    leave()
    setOpenId(brand.id)
    setShownId(brand.id)
    setActive(brands.indexOf(brand))
  }
  const step = (by: number) => {
    const next = stories[(at + by + stories.length) % stories.length]
    if (next) open(next)
  }

  const columns = () => {
    const first = cells.current[0]
    if (!first) return 1
    return Math.max(1, cells.current.filter((c) => c && c.offsetTop === first.offsetTop).length)
  }
  const key = (e: KeyboardEvent<HTMLUListElement>) => {
    const cols = columns()
    const end = brands.length - 1
    const next = { ArrowRight: active + 1, ArrowLeft: active - 1, ArrowDown: active + cols, ArrowUp: active - cols, Home: 0, End: end }[e.key]
    if (next === undefined) return
    e.preventDefault()
    const target = Math.max(0, Math.min(end, next))
    setActive(target)
    focusables.current[target]?.focus()
  }

  const [before, after] = title.split('{count}')
  const study = current?.caseStudy

  return (
    <section className={`${s.root} ${className ?? ''}`} data-house="" aria-labelledby={titleId}>
      <header className={s.header}>
        <h2 id={titleId} className={s.title}>
          {title.includes('{count}') ? <>{before}<InlineCounter value={count} animateOnView={!reduced} />{after}</> : title}
        </h2>
        {description && <p className={s.description}>{description}</p>}
      </header>

      <ul className={s.field} ref={reveal.ref} data-reveal={reveal['data-reveal']} onPointerMove={move} onPointerLeave={leave} onPointerCancel={leave} onKeyDown={key}>
        <GlideHighlight hover="li[data-story]" className={s.highlight} />
        {brands.map((brand, i) => {
          const body = (
            <span className={s.body} ref={(n) => { inner.current[i] = n }}>
              <span className={s.mark}><Mark brand={brand} /></span>
              <span className={s.name}>{brand.name}</span>
            </span>
          )
          return (
            <li key={brand.id} className={s.cell} style={{ '--i': Math.min(i, 12) } as CSSProperties} data-story={brand.caseStudy ? '' : undefined} ref={(n) => { cells.current[i] = n }}>
              {brand.caseStudy ? (
                // reuse-ok: the whole logo tile is one hit area that opens its story.
                <button type="button" className={s.hit} ref={(n) => { focusables.current[i] = n }} tabIndex={active === i ? 0 : -1} aria-haspopup="dialog" aria-label={`${brand.name}. Read story`} onFocus={focusIn(i)} onBlur={leave} onClick={() => open(brand)}>{body}</button>
              ) : (
                <div className={s.hit} data-static="">{body}</div>
              )}
            </li>
          )
        })}
      </ul>

      {note && <p className={s.note}>{note}</p>}

      <Dialog open={openId !== null} onOpenChange={(next) => { if (!next) setOpenId(null) }}>
        {current && study && (
          <DialogContent
            title={current.name}
            size="sm"
            icon={<span className={s.dialogMark}><Mark brand={current} /></span>}
            onCloseAutoFocus={(e) => { e.preventDefault(); focusables.current[brands.indexOf(current)]?.focus() }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight') step(1)
              if (e.key === 'ArrowLeft') step(-1)
            }}
            footer={
              <div className={s.pager}>
                <span className={s.position} aria-live="polite">{at + 1} of {stories.length}</span>
                <Button type="button" variant="secondary" iconOnly aria-label="Previous story" onClick={() => step(-1)}><ChevronLeft size={iconSize.sm} aria-hidden="true" /></Button>
                <Button type="button" variant="secondary" iconOnly aria-label="Next story" onClick={() => step(1)}><ChevronRight size={iconSize.sm} aria-hidden="true" /></Button>
              </div>
            }
          >
            <div className={s.story} key={current.id}>
              <p className={s.stat}><span className={s.statValue}>{study.stat}</span><span>{study.statLabel}</span></p>
              <blockquote className={s.quote}>{study.quote}</blockquote>
              <div className={s.person}>
                <img className={s.avatar} src={v2Avatar(study.person.name)} alt="" />
                <span><span className={s.personName}>{study.person.name}</span><span className={s.personRole}>{study.person.role}</span></span>
              </div>
              {study.href && <a className={s.link} href={study.href}>Read the full story <ArrowUpRight size={iconSize.sm} aria-hidden="true" /></a>}
            </div>
          </DialogContent>
        )}
      </Dialog>
    </section>
  )
}
