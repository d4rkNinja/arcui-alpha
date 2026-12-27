'use client'
import { ArrowUpRight, X } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useCallback, useEffect, useId, useRef, useState, type FocusEvent, type KeyboardEvent, type PointerEvent } from 'react'
import { transitions } from '../../design-system/motion/presets'
import { iconSize, spring } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import { Button } from '../../components/actions/button/button'
import { InlineCounter } from '../../components/kit/kit'
import { sampleBrands, shapePaths, type LogoFieldBrand } from './customer-logos-data'
import s from './customer-logos.module.css'

export type { LogoFieldBrand, LogoCaseStudy, LogoShape } from './customer-logos-data'
export { sampleBrands } from './customer-logos-data'

export type CustomerLogosProps = {
  /** Collections to list. Only entries with a caseStudy become buttons. */
  brands?: LogoFieldBrand[]
  /** Reel count that rolls up in the heading when it scrolls into view. */
  count?: number
  /** Heading text. {count} is replaced by the rolling number. */
  title?: string
  /** Line under the heading. */
  description?: string
  /** Called when a story opens. Return false to handle it yourself, such as routing, instead of showing it beside the index. */
  onOpenCaseStudy?: (brand: LogoFieldBrand) => boolean | void
  /** Extra class on the section. */
  className?: string
}

const RADIUS = 230
const PUSH = 36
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

/** An index of depositing collections laid out as a ruled ledger. Entries drift away from the pointer and settle back, and choosing one shows its restoration story in the margin column beside the index. */
export function CustomerLogos({ brands = sampleBrands, count = 24000, title = 'We have restored {count} reels for these collections', description = 'Choose a collection to read how its hardest reel came back.', onOpenCaseStudy, className }: CustomerLogosProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const titleId = `${uid}-title`
  const storyId = `${uid}-story`
  const [openId, setOpenId] = useState<string | null>(null)
  const [active, setActive] = useState(0)
  const bodies = useRef<Body[]>([])
  const inner = useRef<(HTMLElement | null)[]>([])
  const cells = useRef<(HTMLElement | null)[]>([])
  const focusables = useRef<(HTMLElement | null)[]>([])
  const storyHead = useRef<HTMLHeadingElement>(null)
  const pointer = useRef<{ x: number; y: number; speed: number; at: number } | null>(null)
  const frame = useRef(0)
  const last = useRef(0)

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
    if (reduced) return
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
  const close = () => {
    const i = brands.findIndex((b) => b.id === openId)
    setOpenId(null)
    if (i >= 0) focusables.current[i]?.focus()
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
  const [before, after] = title.split('{count}')
  const hasCount = title.includes('{count}')

  return (
    <section className={`${s.root} ${className ?? ''}`} data-house="" aria-labelledby={titleId}>
      <div className={s.margin}>
        <header className={s.header}>
          <h2 id={titleId} className={s.title}>
            {hasCount ? <>{before}<InlineCounter value={count} animateOnView />{after}</> : title}
          </h2>
          {description && <p className={s.description}>{description}</p>}
        </header>
        <AnimatePresence initial={false}>
          {current?.caseStudy && (
            <motion.article
              key={current.id}
              id={storyId}
              className={s.story}
              aria-label={`Restoration story, ${current.name}`}
              onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); close() } }}
              initial={reduced ? { opacity: 0 } : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={reduced ? transitions.instant : transitions.enter}
              onAnimationStart={() => storyHead.current?.focus({ preventScroll: true })}
            >
              <div className={s.storyHead}>
                {/* reuse-ok: shared-element flight of the logo from its tile into the story, not a selection marker. */}
                <motion.span className={s.bigMark} layoutId={reduced ? undefined : `logo-${current.id}`} transition={spring.smooth}><Mark brand={current} /></motion.span>
                <h3 ref={storyHead} tabIndex={-1} className={s.storyTitle}>{current.name}</h3>
                <Button type="button" variant="ghost" size="sm" iconOnly aria-label="Close story" onClick={close}><X size={iconSize.sm} aria-hidden="true" /></Button>
              </div>
              <p className={s.stat}><span>{current.caseStudy.stat}</span> {current.caseStudy.statLabel}</p>
              <blockquote className={s.quote}>{current.caseStudy.quote}</blockquote>
              <div className={s.person}>
                <img className={s.avatar} src={v2Avatar(current.caseStudy.person.name)} alt="" />
                <span><span className={s.personName}>{current.caseStudy.person.name}</span><span className={s.personRole}>{current.caseStudy.person.role}</span></span>
              </div>
              {current.caseStudy.href && <a className={s.link} href={current.caseStudy.href}>Read the full story <ArrowUpRight size={iconSize.sm} aria-hidden="true" /></a>}
            </motion.article>
          )}
        </AnimatePresence>
      </div>
      <div className={s.panel}>
        <div className={s.panelHead}><span className={s.panelTitle}>Depositor index</span><span className={s.panelMeta}>{brands.length} collections</span></div>
        <ul className={s.field} onPointerMove={move} onPointerLeave={leave} onPointerCancel={leave} onKeyDown={key}>
          {brands.map((brand, i) => {
            const body = (
              <span className={s.body} ref={(n) => { inner.current[i] = n }}>
                <span className={s.mark}>
                  {/* reuse-ok: shared-element flight of the logo from its tile into the story, not a selection marker. */}
                  {openId !== brand.id && <motion.span className={s.glyph} layoutId={reduced ? undefined : `logo-${brand.id}`} transition={spring.smooth}><Mark brand={brand} /></motion.span>}
                </span>
                <span className={s.names}>
                  <span className={s.name}>{brand.name}</span>{' '}
                  {brand.caseStudy && <span className={s.meta}>{brand.caseStudy.stat}</span>}
                </span>
                {brand.caseStudy && <ArrowUpRight className={s.arrow} size={iconSize.sm} aria-hidden="true" />}
              </span>
            )
            return (
              <li key={brand.id} className={s.cell} data-open={openId === brand.id || undefined} ref={(n) => { cells.current[i] = n }}>
                {brand.caseStudy ? (
                  // reuse-ok: the whole logo tile is one hit area that opens its story.
                  <button type="button" className={s.hit} ref={(n) => { focusables.current[i] = n }} tabIndex={active === i ? 0 : -1} aria-expanded={openId === brand.id} aria-controls={openId === brand.id ? storyId : undefined} aria-label={`${brand.name}. ${brand.caseStudy.stat}. Read story`} onFocus={focusIn(i)} onBlur={leave} onClick={() => (openId === brand.id ? close() : open(brand))}>{body}</button>
                ) : (
                  <div className={s.hit} data-static="">{body}</div>
                )}
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}
