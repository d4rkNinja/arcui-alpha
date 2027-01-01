'use client'
import { ArrowDown } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { motion, useMotionValueEvent, useScroll, useSpring, useTransform, type MotionValue } from 'motion/react'
import { distance, iconSize, spring } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { clamp, cx } from '../../utilities/cx'
import s from './scroll-statement.module.css'

export interface ManifestoSignatory {
  name: string
  role?: string
}

export interface ScrollStatementProps {
  /** Sentences in reading order. Wrap a phrase in asterisks to keep it highlighted once its sentence locks. */
  sentences?: string[]
  /** Who signs it, shown beside the drawn signature. */
  signatory?: ManifestoSignatory
  /** Accessible name of the section. */
  title?: string
  /** "container" scrolls inside its own frame, "page" pins to the viewport and reads the page scroll. */
  scroll?: 'container' | 'page'
  /** Scroll distance as a multiple of the frame height. */
  length?: number
  /** Called with the number of locked sentences whenever it changes. */
  onLockedChange?: (count: number) => void
  /** Class on the root section. */
  className?: string
}

export const manifesto = [
  'We build tools for people who *finish things.*',
  'Fewer features, *made properly.*',
  'Software should feel *quiet, quick and honest.*',
  'If it does not help you think, *we do not ship it.*',
]

/** How many words the reading head softens across, and where it starts. */
const WINDOW = 3.2
const LEAD = 5.4
/** Share of the scroll used to read; the rest draws the signature. */
const READ = 0.86

interface WordInfo {
  text: string
  marked: boolean
  index: number
  sentence: number
}

function parse(sentences: string[]): { words: WordInfo[]; last: number[] } {
  const words: WordInfo[] = []
  const last: number[] = []
  sentences.forEach((sentence, si) => {
    sentence.split('*').forEach((part, pi) => {
      for (const text of part.split(/\s+/).filter(Boolean)) words.push({ text, marked: pi % 2 === 1, index: words.length, sentence: si })
    })
    last.push(words.length - 1)
  })
  return { words, last }
}

/** One word: it rises into place and takes the accent as the reading head passes, then settles to ink when its sentence locks. */
function Word({ word, pos, locked, reduced }: { word: WordInfo; pos: MotionValue<number>; locked: boolean; reduced: boolean }) {
  const lit = useTransform(pos, (p) => clamp((p - word.index) / WINDOW, 0, 1))
  const y = useTransform(lit, (v) => (reduced ? 0 : (1 - v) * distance.md))
  const share = useTransform(lit, (v) => `${Math.round(v * 100)}%`)
  return (
    <motion.span className={cx(s.word, locked && !word.marked && s.settled)} style={{ y, ['--lit' as string]: share }}>
      {word.text}
    </motion.span>
  )
}

/** A manifesto in large type: words slide into place and light up as you scroll, lock sentence by sentence and end with a signature that draws itself. */
export function ScrollStatement({
  sentences = manifesto,
  signatory = { name: 'Priya Raman', role: 'Co-founder' },
  title = 'What we believe',
  scroll = 'container',
  length = 3,
  onLockedChange,
  className,
}: ScrollStatementProps) {
  const reduced = useReducedMotion()
  const frame = useRef<HTMLDivElement>(null)
  const track = useRef<HTMLDivElement>(null)
  const { words, last } = useMemo(() => parse(sentences), [sentences])
  const total = words.length
  const { scrollYProgress } = useScroll(scroll === 'container' ? { container: frame, target: track, offset: ['start start', 'end end'] } : { target: track, offset: ['start start', 'end end'] })
  const eased = useSpring(scrollYProgress, spring.smooth)
  const progress = reduced ? scrollYProgress : eased
  const pos = useTransform(progress, (v) => LEAD + clamp(v / READ, 0, 1) * (total + WINDOW - LEAD))
  const draw = useTransform(progress, [READ - 0.02, 0.99], [0, 1])
  const ink = useTransform(draw, [0, 0.03], [0, 1])
  const signed = useTransform(progress, [0.9, 0.98], [0, 1])
  const rail = useTransform(progress, [0, 1], [0.04, 1])
  const hint = useTransform(progress, [0, 0.05], [1, 0])
  const [locked, setLocked] = useState(0)
  const countAt = (p: number) => last.filter((i) => p - i >= WINDOW).length
  useMotionValueEvent(pos, 'change', (p) => setLocked((prev) => (countAt(p) === prev ? prev : countAt(p))))
  const notify = useRef(onLockedChange)
  useEffect(() => {
    notify.current = onLockedChange
  })
  useEffect(() => notify.current?.(locked), [locked])

  const body = (
    <div ref={track} className={s.track} style={{ ['--length' as string]: length } as CSSProperties}>
      <div className={s.stage}>
        <div className={s.content}>
          <p className={s.text}>
            {words.map((w) => (
              <span key={w.index}>
                <Word word={w} pos={pos} locked={locked > w.sentence} reduced={reduced} />{' '}
              </span>
            ))}
          </p>
          <div className={s.sign}>
            <svg className={s.signature} viewBox="0 0 180 56" aria-hidden="true" focusable="false">
              <motion.path d="M8 44C18 26 26 8 34 10s-4 36 4 34 14-24 22-22-6 20 4 20 12-18 20-16-2 14 8 14 14-12 22-12 2 10 12 10 22-16 44-22" pathLength={draw} style={{ opacity: ink }} />
            </svg>
            <motion.p className={s.name} style={{ opacity: signed }}>
              <span>{signatory.name}</span>
              {signatory.role && <span className={s.role}>{signatory.role}</span>}
            </motion.p>
          </div>
        </div>
        {/* The scrollbar is hidden, so say how to move. The hint leaves as soon as reading starts. */}
        {scroll === 'container' && <motion.span className={s.hint} style={{ opacity: hint }} aria-hidden="true"><ArrowDown size={iconSize.sm} /> Scroll to read</motion.span>}
        <span className={s.rail} aria-hidden="true">
          <motion.span className={s.railFill} style={{ scaleY: rail }} />
        </span>
      </div>
    </div>
  )

  return (
    <section data-house="" className={cx(s.root, scroll === 'container' ? s.container : s.page, className)} aria-label={title}>
      {scroll === 'container' ? (
        <div ref={frame} className={s.frame} tabIndex={0} role="region" aria-label={`${title}, scroll to read`}>
          {body}
        </div>
      ) : body}
    </section>
  )
}

export default ScrollStatement
