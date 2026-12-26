'use client'
import { ArrowUpRight } from 'lucide-react'
import { motion } from 'motion/react'
import { useCallback, useEffect, useRef, useState, type FocusEvent, type KeyboardEvent, type PointerEvent } from 'react'
import { spring } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import { InlineCounter } from '../../components/kit/kit'
import { Dialog, DialogContent } from '../../components/overlays/dialog/dialog'
import { sampleBrands, shapePaths, type LogoFieldBrand } from './customer-logos-data'
import s from './customer-logos.module.css'

export type { LogoFieldBrand, LogoCaseStudy, LogoShape } from './customer-logos-data'
export { sampleBrands } from './customer-logos-data'

export type CustomerLogosProps = {
  /** Logos to show. Only brands with a caseStudy become buttons. */
  brands?: LogoFieldBrand[]
  /** Customer count that rolls up in the heading when it scrolls into view. */
  count?: number
  /** Heading text. {count} is replaced by the rolling number. */
  title?: string
  /** Line under the heading. */
  description?: string
  /** Called when a case study opens. Return false to handle it yourself, such as routing, instead of opening the panel. */
  onOpenCaseStudy?: (brand: LogoFieldBrand) => boolean | void
  /** Extra class on the section. */
  className?: string
}

const RADIUS = 230
const PUSH = 44
const { stiffness: K, damping: C } = spring.responsive

type Body = { x: number; y: number; vx: number; vy: number }

function Mark({ brand }: { brand: LogoFieldBrand }) {
  return (
    <svg viewBox="0 0 24 24" className={s.svg} aria-hidden="true" style={{ color: `var(--${brand.tone})` }}>
      <path d={shapePaths[brand.shape]} fill="currentColor" fillRule="evenodd" />
    </svg>
  )
}

/** A logo wall that behaves like a field: logos part around the pointer and spring back, and each one opens a case study. Sample brands are plain names with generic marks. */
export function CustomerLogos({ brands = sampleBrands, count = 24000, title = 'Loved by {count} teams', description = 'Explore customer stories.', onOpenCaseStudy, className }: CustomerLogosProps) {
  const reduced = useReducedMotion()
  const [openId, setOpenId] = useState<string | null>(null)
  const [active, setActive] = useState(0)
  const bodies = useRef<Body[]>([])
  const inner = useRef<(HTMLElement | null)[]>([])
  const cells = useRef<(HTMLElement | null)[]>([])
  const focusables = useRef<(HTMLElement | null)[]>([])
  const pointer = useRef<{ x: number; y: number; speed: number; at: number } | null>(null)
  const frame = useRef(0)
  const last = useRef(0)
  const listRef = useRef<HTMLUListElement>(null)

  const tick = useCallback((now: number) => {
    const dt = Math.min((now - last.current) / 1000, 1 / 30)
    last.current = now
    const p = pointer.current
    const gain = p ? 1 + Math.min(1, p.speed / 2) : 1
    let moving = !!p
    brands.forEach((_, i) => {
      const body = (bodies.current[i] ??= { x: 0, y: 0, vx: 0, vy: 0 })
      const cell = cells.current[i]
      let tx = 0
      let ty = 0
      if (p && cell) {
        const r = cell.getBoundingClientRect()
        const dx = r.left + r.width / 2 - p.x
        const dy = r.top + r.height / 2 - p.y
        const d = Math.hypot(dx, dy)
        if (d > 0 && d < RADIUS) {
          const force = (1 - d / RADIUS) ** 2 * PUSH * gain
          tx = (dx / d) * force
          ty = (dy / d) * force
        }
      }
      body.vx += (K * (tx - body.x) - C * body.vx) * dt
      body.vy += (K * (ty - body.y) - C * body.vy) * dt
      body.x += body.vx * dt
      body.y += body.vy * dt
      if (Math.abs(body.x) > 0.05 || Math.abs(body.y) > 0.05 || Math.abs(body.vx) > 0.5 || Math.abs(body.vy) > 0.5) moving = true
      else { body.x = body.y = body.vx = body.vy = 0 }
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
    if (reduced) {
      pointer.current = null
      inner.current.forEach((n) => { if (n) n.style.transform = '' })
      bodies.current = []
    }
  }, [reduced])

  const move = (e: PointerEvent<HTMLElement>) => {
    if (reduced || openId) return
    const now = performance.now()
    const prev = pointer.current
    const speed = prev ? Math.hypot(e.clientX - prev.x, e.clientY - prev.y) / Math.max(1, now - prev.at) : 0
    pointer.current = { x: e.clientX, y: e.clientY, speed: prev ? prev.speed * 0.6 + speed * 0.4 : 0, at: now }
    wake()
  }
  const leave = () => { pointer.current = null; wake() }
  const focusIn = (i: number) => (e: FocusEvent<HTMLElement>) => {
    setActive(i)
    if (reduced || !e.currentTarget.matches(':focus-visible')) return
    const r = e.currentTarget.getBoundingClientRect()
    pointer.current = { x: r.left + r.width / 2, y: r.top + r.height / 2, speed: 0, at: performance.now() }
    wake()
  }

  const open = (brand: LogoFieldBrand) => {
    if (!brand.caseStudy) return
    if (onOpenCaseStudy?.(brand) === false) return
    pointer.current = null
    wake()
    setOpenId(brand.id)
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

  const current = brands.find((b) => b.id === openId)
  // Keep the last brand mounted while the dialog animates out.
  const [remembered, setRemembered] = useState(current)
  if (current && current !== remembered) setRemembered(current)
  const chosen = current ?? remembered
  const [before, after] = title.split('{count}')
  const hasCount = title.includes('{count}')

  return (
    <section className={`${s.root} ${className ?? ''}`} aria-labelledby="logo-field-title">
      <header className={s.header}>
        <h2 id="logo-field-title" className={s.title}>
          {hasCount ? <>{before}<InlineCounter value={count} animateOnView />{after}</> : title}
        </h2>
        {description && <p className={s.description}>{description}</p>}
      </header>
      <ul ref={listRef} className={s.field} data-dim={!!openId} onPointerMove={move} onPointerLeave={leave} onPointerCancel={leave} onKeyDown={key}>
        {brands.map((brand, i) => {
          const body = (
            <span className={s.body} ref={(n) => { inner.current[i] = n }}>
              <span className={s.mark}>
                <motion.span className={s.glyph} layoutId={reduced ? undefined : `logo-${brand.id}`} transition={spring.smooth}><Mark brand={brand} /></motion.span>
              </span>
              <span className={s.names}>
                <span className={s.name}>{brand.name}</span>
                {brand.caseStudy && <span className={s.cta} aria-hidden="true">Read story <ArrowUpRight size={12} /></span>}
              </span>
            </span>
          )
          return (
            <li key={brand.id} className={s.cell} ref={(n) => { cells.current[i] = n }}>
              {brand.caseStudy ? (
                <button type="button" className={s.hit} ref={(n) => { focusables.current[i] = n }} tabIndex={active === i ? 0 : -1} aria-haspopup="dialog" aria-label={`${brand.name}: read case study`} onFocus={focusIn(i)} onBlur={leave} onClick={() => open(brand)}>{body}</button>
              ) : (
                <div className={s.hit} data-static="">{body}</div>
              )}
            </li>
          )
        })}
      </ul>
      <Dialog open={!!current} onOpenChange={(v) => { if (!v) setOpenId(null) }}>
        {chosen?.caseStudy && (
          <DialogContent title={chosen.name} description="Customer story" className={s.dialog} onCloseAutoFocus={(e) => { e.preventDefault(); const i = brands.findIndex((b) => b.id === chosen.id); focusables.current[i]?.focus() }}>
            <div className={s.story}>
              <motion.span className={s.bigMark} layoutId={reduced ? undefined : `logo-${chosen.id}`} transition={spring.smooth}><Mark brand={chosen} /></motion.span>
              <p className={s.stat}><span>{chosen.caseStudy.stat}</span> {chosen.caseStudy.statLabel}</p>
              <blockquote className={s.quote}>{chosen.caseStudy.quote}</blockquote>
              <div className={s.person}>
                <img className={s.avatar} src={v2Avatar(chosen.caseStudy.person.name)} alt="" />
                <span><span className={s.personName}>{chosen.caseStudy.person.name}</span><span className={s.personRole}>{chosen.caseStudy.person.role}</span></span>
              </div>
              {chosen.caseStudy.href && <a className={s.link} href={chosen.caseStudy.href}>Read the full story <ArrowUpRight size={14} /></a>}
            </div>
          </DialogContent>
        )}
      </Dialog>
    </section>
  )
}
