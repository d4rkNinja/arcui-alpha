'use client'
import { animate, motion, useMotionValue } from 'motion/react'
import { Check, RotateCw } from 'lucide-react'
import { createContext, useContext, useLayoutEffect, useRef, useState, type CSSProperties, type ElementType, type ReactNode } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { iconSize, duration, easing, stagger as staggers } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useTimeout } from '../../../hooks/use-timers'
import { cx } from '../../../utilities/cx'
import { v2Avatar } from '../../../utilities/arc/v2-avatars'
import { Button } from '../../actions/button/button'
import styles from './content-loader.module.css'

interface MorphContext { loading: boolean; stagger: number }
const Ctx = createContext<MorphContext>({ loading: false, stagger: staggers.word })

export interface SkeletonMorphProps {
  /** While true, blocks show their skeletons and the region is aria-busy. */
  loading?: boolean
  /** The loaded layout, with each visible piece wrapped in a MorphBlock. */
  children?: ReactNode
  /** Seconds between blocks as they resolve in reading order. */
  stagger?: number
  /** Status text read by screen readers while loading. */
  loadingLabel?: string
  /** The root element. Style it as the card so its border follows the eased height. */
  as?: ElementType
  /** Extra class on the root. */
  className?: string
  /** Inline styles on the root. */
  style?: CSSProperties
}

/** A loading region whose placeholder blocks turn into the real content. It marks itself busy while loading and eases to the new height when blocks change size. */
export function SkeletonMorph({ loading = false, children, stagger = staggers.word, loadingLabel = 'Loading', as: Tag = 'div', className, style }: SkeletonMorphProps) {
  const reduced = useReducedMotion()
  const measure = useRef<HTMLDivElement>(null)
  const height = useMotionValue<number | string>('auto')
  const first = useRef(true)

  useLayoutEffect(() => {
    const el = measure.current
    if (!el) return
    const apply = () => {
      const h = el.offsetHeight
      if (first.current || reduced) { height.set(h); first.current = false } else void animate(height, h, transitions.spring)
    }
    apply()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(apply)
    ro.observe(el)
    return () => ro.disconnect()
  }, [height, reduced])

  return (
    <Ctx.Provider value={{ loading, stagger }}>
      <Tag className={cx(styles.shell, className)} style={style} aria-busy={loading} data-morph-root="" data-house="">
        <motion.div className={styles.clip} style={{ height }}>
          <div ref={measure} className={styles.measure}>{children}</div>
        </motion.div>
        <span className={styles.visuallyHidden} role="status" aria-live="polite">{loading ? loadingLabel : ''}</span>
      </Tag>
    </Ctx.Provider>
  )
}

export interface MorphBlockProps {
  /** The loaded content. It is not rendered while loading. */
  children?: ReactNode
  /** Skeleton width. */
  width?: number | string
  /** Skeleton height. Defaults to 12px, or the lines height. */
  height?: number | string
  /** Skeleton corner radius. "circle" makes a round avatar placeholder. */
  radius?: number | string | 'circle'
  /** Shows a text skeleton with this many lines. The last of several is shorter. */
  lines?: number
  /** Line height of the text in px, so the skeleton is exactly as tall as the loaded text. */
  lineHeight?: number
  /** The block element. */
  as?: 'div' | 'span' | 'p' | 'li' | 'section' | 'article' | 'header' | 'footer' | 'h2' | 'h3' | 'h4'
  /** Extra class on the block. */
  className?: string
  /** Inline styles on the block. */
  style?: CSSProperties
}

type Phase = 'loading' | 'morph' | 'done'
const css = (v: number | string) => (typeof v === 'number' ? `${v}px` : v)

function Bars({ lines, lineHeight }: { lines: number; lineHeight: number }) {
  return (
    <>
      {Array.from({ length: lines }, (_, i) => (
        <span key={i} className={styles.line} style={{ height: lineHeight }}>
          <span className={styles.bar} style={{ height: Math.round(lineHeight * 0.6), width: lines > 1 && i === lines - 1 ? '62%' : '100%' }} />
        </span>
      ))}
    </>
  )
}

/** One piece of the layout. A size matched skeleton while loading; when it resolves the placeholder stretches to the content's box and fades while the content sharpens in. */
export function MorphBlock({ children, width = '100%', height, radius = 'var(--frame-radius)', lines, lineHeight = 20, as = 'div', className, style }: MorphBlockProps) {
  const { loading, stagger } = useContext(Ctx)
  const reduced = useReducedMotion()
  const Tag = as as ElementType
  const ref = useRef<HTMLElement>(null)
  const skel = useRef<HTMLSpanElement>(null)
  const content = useRef<HTMLSpanElement>(null)
  const [phase, setPhase] = useState<Phase>(loading ? 'loading' : 'done')
  const [skipIntro] = useState(!loading)
  const start = useRef({ w: 0, h: 0 })
  const [end, setEnd] = useState<{ w: number; h: number } | null>(null)
  const [delay, setDelay] = useState(0)
  const isLines = typeof lines === 'number' && lines > 0
  const boxHeight = height ?? (isLines ? lines * lineHeight : 12) // token-ok: ternary on the lineHeight prop, 12 is a default box height in px and not a line height
  const borderRadius = radius === 'circle' ? '50%' : css(radius)

  useLayoutEffect(() => {
    if (loading) { setPhase('loading'); setEnd(null); return }
    if (phase !== 'loading') return
    const s = skel.current
    if (s) start.current = { w: s.offsetWidth, h: s.offsetHeight }
    const all = ref.current?.closest('[data-morph-root]')?.querySelectorAll('[data-morph-block]')
    const index = all && ref.current ? Array.from(all).indexOf(ref.current) : 0
    setDelay(Math.max(0, index) * stagger)
    setPhase('morph')
  }, [loading, phase, stagger])

  useLayoutEffect(() => {
    if (phase !== 'morph') return
    const c = content.current
    if (c) setEnd({ w: c.offsetWidth, h: c.offsetHeight })
  }, [phase])

  const fit = width !== '100%' && !isLines ? 'fit-content' : undefined
  const rest = { duration: duration.considered, ease: easing.enter, delay }

  return (
    <Tag ref={ref} data-morph-block="" className={cx(styles.block, className)} style={style}>
      {phase === 'loading' ? (
        <span
          ref={skel}
          className={cx(styles.skel, !isLines && styles.fill)}
          aria-hidden="true"
          style={{ width: css(width), height: css(boxHeight), borderRadius: isLines ? undefined : borderRadius }}
        >
          {isLines && <Bars lines={lines} lineHeight={lineHeight} />}
        </span>
      ) : (
        <>
          <motion.span
            ref={content}
            className={styles.content}
            style={{ width: fit }}
            initial={skipIntro ? false : reduced ? { opacity: 0 } : { opacity: 0, filter: 'blur(4px)' }}
            animate={{ opacity: 1, filter: 'blur(0px)' }}
            transition={reduced ? { duration: duration.fast, delay } : rest}
          >
            {children}
          </motion.span>
          {phase === 'morph' && (
            <motion.span
              className={cx(styles.overlay, !isLines && styles.fill)}
              aria-hidden="true"
              initial={{ width: start.current.w, height: start.current.h, opacity: 1 }}
              animate={end ? { width: reduced || isLines ? start.current.w : end.w, height: reduced || isLines ? start.current.h : end.h, opacity: 0 } : { opacity: 1 }}
              transition={reduced ? { duration: duration.fast, delay } : { ...rest, duration: duration.considered }}
              style={{ borderRadius: isLines ? undefined : borderRadius }}
              onAnimationComplete={() => { if (end) setPhase('done') }}
            >
              {isLines && <Bars lines={lines} lineHeight={lineHeight} />}
            </motion.span>
          )}
        </>
      )}
    </Tag>
  )
}

export interface ContentLoaderProps {
  /** While true, the session ledger shows its skeleton blocks. */
  loading?: boolean
  /** How long the preview keeps loading after Reload, in ms. */
  delay?: number
}

const sessionRows: Array<{ key: string; value: string; width: number }> = [
  { key: 'Target', value: 'Comet Ashby-Lind', width: 132 },
  { key: 'Seeing', value: 'Steady, 1.4 arcseconds', width: 156 },
  { key: 'Starts', value: '9:30 pm local time', width: 128 },
]

/** A ledger for tonight's observing session. Header, operator, rows and the join button start as skeletons and grow into the real content, block by block. */
export function ContentLoader({ loading = false }: ContentLoaderProps) {
  const [joined, setJoined] = useState(false)
  return (
    <SkeletonMorph loading={loading} className={styles.card} loadingLabel="Loading session">
      <div className={styles.band}>
        <MorphBlock width={120} lines={1} lineHeight={20}><span className={styles.bandTitle}>Session 214</span></MorphBlock>
        <MorphBlock width={64} height={22} radius="var(--radius-pill)"><span className={styles.chip}>Open</span></MorphBlock>
      </div>
      <div className={styles.body}>
        <div className={styles.operator}>
          <MorphBlock radius="circle" width={40} height={40}>
            <img className={styles.avatar} src={v2Avatar('Wanjiru Kamau', 192)} alt="" width={40} height={40} />
          </MorphBlock>
          <MorphBlock width={92} lines={1} lineHeight={20}><span className={styles.name}>Wanjiru Kamau</span></MorphBlock>
          <MorphBlock width={80} lines={1} lineHeight={20}><span className={styles.role}>Operator</span></MorphBlock>
        </div>
        <dl className={styles.ledger}>
          {sessionRows.map((row) => (
            <div key={row.key} className={styles.entry}>
              <dt className={styles.key}>{row.key}</dt>
              <dd className={styles.value}>
                <MorphBlock width={row.width} lines={1} lineHeight={20}><span className={styles.text}>{row.value}</span></MorphBlock>
              </dd>
            </div>
          ))}
        </dl>
      </div>
      <div className={styles.foot}>
        <MorphBlock width={128} lines={1} lineHeight={20}><span className={styles.stat}><span className={styles.count}>3 of 6</span> seats taken</span></MorphBlock>
        <MorphBlock width={96} height={32} radius="var(--frame-radius)">
          <Button size="sm" variant={joined ? 'secondary' : 'primary'} aria-pressed={joined} onClick={() => setJoined((f) => !f)} style={{ borderRadius: 'var(--frame-radius)', minWidth: 96, height: 32 }}>
            {joined ? 'Joined' : 'Join'}
            {joined && <Check size={iconSize.sm} aria-hidden="true" />}
          </Button>
        </MorphBlock>
      </div>
    </SkeletonMorph>
  )
}

/** Preview that adds a Reload control above the ledger. It shows sample data and finishes loading after a short wait. */
export function ContentLoaderDemo({ loading = false, delay = 1400 }: ContentLoaderProps) {
  const [busy, setBusy] = useState(loading)
  const later = useTimeout()
  const reload = () => { setBusy(true); later(() => setBusy(false), delay) }
  return (
    <div className={styles.demo} data-house="">
      <div className={styles.toolbar}>
        <Button size="sm" variant="secondary" onClick={reload} disabled={busy}>
          <RotateCw size={iconSize.sm} aria-hidden="true" /> Reload
        </Button>
        <span className={styles.note}>Sample session data</span>
      </div>
      <ContentLoader loading={busy} />
    </div>
  )
}
