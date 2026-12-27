'use client'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { animate, motion, useMotionValue, useMotionValueEvent, useScroll, useSpring, useTransform, type MotionValue } from 'motion/react'
import { duration, easing, spring, stagger } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { clamp, cx } from '../../utilities/cx'
import s from './scroll-statement.module.css'

export interface ManifestoSignatory {
  name: string
  role?: string
}

export interface ScrollStatementProps {
  /** Promises in reading order. Wrap a phrase in asterisks to keep it highlighted once its line locks. */
  sentences?: string[]
  /** Who signs it, shown beside the drawn signature. */
  signatory?: ManifestoSignatory
  /** "container" scrolls inside its own frame, "page" pins to the viewport and reads the page scroll. */
  scroll?: 'container' | 'page'
  /** Scroll distance as a multiple of the frame height. */
  length?: number
  /** Called with the number of locked lines whenever it changes. */
  onLockedChange?: (count: number) => void
  /** Class on the root section. */
  className?: string
}

export const manifesto = [
  'Most tools spend their lives *waiting in a cupboard.*',
  'So we keep them *on one shelf* for the whole street.',
  'Borrow it, mend it, *bring it back sharper.*',
  'A neighbourhood that shares *needs far less.*',
]

/** How many words the reading head softens across, and where it starts. */
const WINDOW = 3.2
const LEAD = 5.4
/** Share of the scroll used to read; the rest draws the signature. */
const READ = 0.88

interface WordInfo {
  text: string
  marked: boolean
  index: number
  sentence: number
  inSentence: number
}

function parse(sentences: string[]): { words: WordInfo[]; last: number[] } {
  const words: WordInfo[] = []
  const last: number[] = []
  sentences.forEach((sentence, si) => {
    let inSentence = 0
    sentence.split('*').forEach((part, pi) => {
      for (const text of part.split(/\s+/).filter(Boolean)) words.push({ text, marked: pi % 2 === 1, index: words.length, sentence: si, inSentence: inSentence++ })
    })
    last.push(words.length - 1)
  })
  return { words, last }
}

function Word({ word, pos, locked, reduced }: { word: WordInfo; pos: MotionValue<number>; locked: boolean; reduced: boolean }) {
  const lit = useTransform(pos, (p) => clamp((p - word.index) / WINDOW, 0, 1))
  const y = useTransform(lit, (v) => (reduced ? 0 : (1 - v) * 10))
  const rotate = useTransform(lit, (v) => (reduced ? 0 : (1 - v) * (word.index % 2 ? 1.6 : -1.6)))
  const fade = useMotionValue(1)
  const hide = locked && !word.marked
  useEffect(() => {
    if (reduced) {
      fade.set(hide ? 0 : 1)
      return undefined
    }
    const controls = animate(fade, hide ? 0 : 1, { duration: duration.standard, ease: easing.standard })
    return () => controls.stop()
  }, [hide, reduced, fade])
  return (
    <motion.span
      className={s.word}
      style={{ y, rotate }}
      initial={false}
      animate={locked && !reduced ? { scale: [1, 0.94, 1] } : { scale: 1 }}
      transition={{ duration: duration.considered, ease: easing.enter, delay: stagger.item * 0.6 * word.inSentence }}
    >
      <span className={cx(s.base, locked && (word.marked ? s.marked : s.ink))}>{word.text}</span>
      <motion.span className={s.overlay} aria-hidden style={{ ['--lit' as string]: lit, opacity: fade }}>{word.text}</motion.span>
    </motion.span>
  )
}

/** Large type for a lending library's promises: words slide into place and light up as you scroll, each numbered line locks in turn, and a signature draws itself at the end. */
export function ScrollStatement({
  sentences = manifesto,
  signatory = { name: 'Odalys Ferreira-Kane', role: 'Founder, Spare Hands Tool Library' },
  scroll = 'container',
  length = 3.6,
  onLockedChange,
  className,
}: ScrollStatementProps) {
  const reduced = useReducedMotion()
  const frame = useRef<HTMLDivElement>(null)
  const track = useRef<HTMLDivElement>(null)
  const { words, last } = useMemo(() => parse(sentences), [sentences])
  const total = words.length
  const { scrollYProgress } = useScroll(scroll === 'container' ? { container: frame, target: track, offset: ['start start', 'end end'] } : { target: track, offset: ['start start', 'end end'] })
  const smooth = useSpring(scrollYProgress, spring.smooth)
  const progress = reduced ? scrollYProgress : smooth
  const pos = useTransform(progress, (v) => LEAD + clamp(v / READ, 0, 1) * (total + WINDOW - LEAD))
  const draw = useTransform(progress, [READ - 0.02, 1], [0, 1])
  const dot = useTransform(draw, [0, 0.03], [0, 1])
  const rise = useTransform(progress, [0.97, 1], [0, 1])
  const riseY = useTransform(rise, (v) => (reduced ? 0 : (1 - v) * 8))
  const rail = useTransform(progress, [0, 1], [0, 1])
  const [locked, setLocked] = useState(0)
  const countAt = (p: number) => last.filter((i) => p - i >= WINDOW).length
  useMotionValueEvent(pos, 'change', (p) => setLocked((prev) => (countAt(p) === prev ? prev : countAt(p))))
  const notify = useRef(onLockedChange)
  useEffect(() => {
    notify.current = onLockedChange
  })
  useEffect(() => notify.current?.(locked), [locked])

  const lines: ReactNode[] = sentences.map((_, si) => (
    <li key={si} className={s.line}>
      <span className={cx(s.num, locked > si && s.numOn)} aria-hidden>{String(si + 1).padStart(2, '0')}</span>
      <span className={s.sentence}>
        {words.filter((w) => w.sentence === si).map((w) => (
          <span key={w.index}>
            <Word word={w} pos={pos} locked={locked > si} reduced={reduced} />
            {' '}
          </span>
        ))}
      </span>
    </li>
  ))

  const body = (
    <div ref={track} className={s.track} style={{ ['--length' as string]: length }}>
      <div className={s.stage}>
        <span className={s.rail} aria-hidden>
          <motion.span className={s.railFill} style={{ scaleY: rail }} />
        </span>
        <div className={s.content}>
          <ol className={s.text}>{lines}</ol>
          <div className={s.sign}>
            <motion.p className={s.name} style={{ opacity: rise, y: riseY }}>
              <span>{signatory.name}</span>
              {signatory.role && <span className={s.role}>{signatory.role}</span>}
            </motion.p>
            <svg className={s.signature} viewBox="0 0 200 60" role="img" aria-label="Signed">
              <motion.path d="M6 40C20 12 30 8 34 30S44 54 58 28 76 10 84 34s14 18 30-6 22-14 34 2 24 12 48-10" pathLength={draw} style={{ opacity: dot }} />
            </svg>
          </div>
        </div>
      </div>
    </div>
  )

  return scroll === 'container' ? (
    <section data-house="" className={cx(s.root, s.container, className)} style={{ ['--length' as string]: length }}>
      <header className={s.head}>
        <h2 className={s.title}>Our promises</h2>
        <span className={s.tally}>{locked} of {sentences.length} read</span>
      </header>
      <div ref={frame} className={s.frame} tabIndex={0} role="region" aria-label="Our promises, scroll to read">
        {body}
      </div>
    </section>
  ) : (
    <section data-house="" className={cx(s.root, s.page, className)} aria-label="Our promises">
      {body}
    </section>
  )
}

export default ScrollStatement
