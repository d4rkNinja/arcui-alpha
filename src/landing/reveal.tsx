import { Fragment, Suspense, useEffect, useRef, useState, type CSSProperties, type ElementType, type ReactNode } from 'react'
import s from './landing.module.css'

/** True once the node has come within `margin` of the viewport. It never flips back, so content does not replay. */
export function useNear<T extends Element>(margin = '0px', threshold = 0) {
  const ref = useRef<T>(null)
  const [near, setNear] = useState(false)
  useEffect(() => {
    const node = ref.current
    if (!node) return
    if (typeof IntersectionObserver === 'undefined') { setNear(true); return }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) { setNear(true); observer.disconnect() }
    }, { rootMargin: margin, threshold })
    observer.observe(node)
    return () => observer.disconnect()
  }, [margin, threshold])
  return [ref, near] as const
}

/**
 * Mounts heavy demos only when they near the viewport. The slot has a fixed height, so nothing shifts when they arrive.
 */
export function LazyMount({ children, height, className }: { children: ReactNode; height: number | string; className?: string }) {
  const [ref, near] = useNear<HTMLDivElement>('480px')
  return (
    <div ref={ref} className={className} style={{ minHeight: height }}>
      {near && <Suspense fallback={<p className={`${s.sample} ${s.lazyWait}`}>Loading demo</p>}><div className={s.lazyIn}>{children}</div></Suspense>}
    </div>
  )
}

/** A block that rises into place once it enters the viewport. `index` staggers siblings. Transform and opacity only. */
export function Reveal({ children, index = 0, as: Tag = 'div', className, style }: { children: ReactNode; index?: number; as?: ElementType; className?: string; style?: CSSProperties }) {
  const [ref, near] = useNear<HTMLElement>('0px 0px -8% 0px')
  return (
    <Tag ref={ref} className={[s.reveal, className].filter(Boolean).join(' ')} data-in={near || undefined} style={{ '--i': Math.min(index, 8), ...style } as CSSProperties}>
      {children}
    </Tag>
  )
}

/** Words slide up through a mask, one after another. The full sentence stays in the accessible name. */
export function WordReveal({ text, as: Tag = 'span', className, immediate = false }: { text: string; as?: ElementType; className?: string; immediate?: boolean }) {
  const [ref, near] = useNear<HTMLElement>('0px 0px -10% 0px')
  const words = text.split(' ')
  const live = immediate || near
  return (
    <Tag ref={ref} className={[s.words, className].filter(Boolean).join(' ')} data-in={live || undefined} aria-label={text}>
      {words.map((word, i) => (
        <Fragment key={i}>
          <span className={s.wordMask} aria-hidden="true">
            <span className={s.word} style={{ '--i': Math.min(i, 14) } as CSSProperties}>{word}</span>
          </span>
          {i < words.length - 1 ? ' ' : null}
        </Fragment>
      ))}
    </Tag>
  )
}
