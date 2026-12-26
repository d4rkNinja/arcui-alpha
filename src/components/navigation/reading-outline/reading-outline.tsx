'use client'
import { motion, useMotionValue, useSpring } from 'motion/react'
import { useId, useRef, useState, type UIEvent } from 'react'
import { spring } from '../../../design-system/tokens/tokens'
import { transitions } from '../../../design-system/motion/presets'
import { clamp, cx } from '../../../utilities/cx'
import { kit } from '../../kit/kit'

export type Section = { id: string; title: string; body: string }
const filler = 'Every state change keeps its position, so the eye can follow it. Motion explains where something came from and where it went, then gets out of the way. '
const sample: Section[] = ['Overview', 'Principles', 'Timing', 'Accessibility'].map((title) => ({ id: title.toLowerCase(), title, body: filler.repeat(4) }))

/** Article with an outline that tracks the visible section and a reading progress bar. */
export function ReadingOutline({ sections = sample }: { sections?: Section[] }) {
  const uid = useId()
  const body = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState(sections[0]?.id)
  const progress = useMotionValue(0)
  const smooth = useSpring(progress, spring.gentle)
  const onScroll = (e: UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget
    progress.set(clamp(el.scrollTop / Math.max(1, el.scrollHeight - el.clientHeight), 0, 1))
    const heads = [...el.querySelectorAll<HTMLElement>('[data-section]')]
    const current = heads.filter((h) => h.offsetTop - el.offsetTop <= el.scrollTop + 24).pop()
    setActive(current?.dataset.section ?? sections[0]?.id)
  }
  const jump = (id: string) => {
    setActive(id)
    body.current?.querySelector(`[data-section="${id}"]`)?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' })
  }
  return (
    <div className={kit.split} style={{ ['--split-a' as string]: '1fr', ['--split-b' as string]: '3fr' }}>
      <nav aria-label="On this page">
        <ul className={kit.list}>
          {sections.map((s) => (
            <li key={s.id} style={{ position: 'relative' }}>
              <button type="button" className={cx(kit.bare, active !== s.id && kit.muted)} aria-current={active === s.id ? 'location' : undefined} onClick={() => jump(s.id)} style={{ paddingInlineStart: 'var(--space-3)' }}>
                {s.title}
              </button>
              {active === s.id && <motion.span layoutId={`${uid}-bar`} transition={transitions.layout} style={{ position: 'absolute', insetBlock: 0, left: 0, width: 'var(--space-1)', borderRadius: 'var(--radius-pill)', background: 'var(--accent)' }} />}
            </li>
          ))}
        </ul>
      </nav>
      <div>
        <div className={kit.meter} aria-hidden="true">
          <motion.div className={kit.meterFill} style={{ scaleX: smooth }} />
        </div>
        <div ref={body} onScroll={onScroll} className={kit.scroll} tabIndex={0} role="region" aria-label="Article" style={{ maxHeight: 'var(--height-chart)' }}>
          {sections.map((s) => (
            <section key={s.id} data-section={s.id}>
              <h4 className={kit.heading}>{s.title}</h4>
              <p className={kit.secondary}>{s.body}</p>
            </section>
          ))}
        </div>
      </div>
    </div>
  )
}
