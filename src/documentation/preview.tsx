import { Suspense, useEffect, useState, type ComponentType } from 'react'
import { findItem } from '../examples/catalog'
import { Skeleton } from '../components/feedback/skeleton/skeleton'
import s from './docs.module.css'

/**
 * Reports the rendered height to the item page, so the iframe hugs its content instead of
 * opening a fixed height void. Inside an iframe the preview drops its full viewport centering
 * (`data-framed` on the root), so the measured height is the height of the demo itself.
 * Throttled to one post per frame; continuous motion does not spam.
 */
function useHeightReport(name: string, enabled: boolean) {
  useEffect(() => {
    if (!enabled) return
    const framed = window.self !== window.top
    if (!framed) return
    document.documentElement.dataset.framed = ''
    let queued = 0
    const post = () => {
      queued = 0
      const height = Math.ceil(document.body.scrollHeight)
      if (height > 0) window.parent.postMessage({ type: 'preview-height', name, height }, window.location.origin)
    }
    const schedule = () => {
      if (!queued) queued = requestAnimationFrame(post)
    }
    const observer = new ResizeObserver(schedule)
    observer.observe(document.body)
    schedule()
    return () => {
      observer.disconnect()
      if (queued) cancelAnimationFrame(queued)
    }
  }, [name, enabled])
}

/** The variants grid is heavy, so it only loads when the view asks for it. */
function VariantsDemo({ name }: { name: string }) {
  const [Demo, setDemo] = useState<ComponentType | null>(null)
  useEffect(() => {
    let alive = true
    void import('../examples/variants').then((m) => {
      if (alive) setDemo(() => m.variantDemos[name] ?? null)
    })
    return () => {
      alive = false
    }
  }, [name])
  if (!Demo) return <div data-preview-loading><Skeleton loading lines={4} label="Loading preview" /></div>
  return <Demo />
}

/** A bare page for one demo. The item page loads it in an iframe, so viewport sizes are real. */
export function Preview({ name, view }: { name: string; view?: string | null }) {
  const item = findItem(name)
  // Embed thumbnails (listing cards) keep viewport centring and stay silent; only the item page measures height.
  const embed = new URLSearchParams(window.location.hash.split('?')[1]).get('embed') === '1'
  useHeightReport(name, !embed)
  if (!item) return <p>Unknown item.</p>
  const variants = view === 'variants'
  return (
    <main className={s.preview} data-kind={item.kind} data-category={item.category} data-embed={embed || undefined} data-view={variants ? 'variants' : undefined}>
      <h1 style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clipPath: 'inset(50%)' }}>{item.title} preview</h1>
      <div className={s.stage}>
        <Suspense fallback={<div data-preview-loading><Skeleton loading lines={4} label="Loading preview" /></div>}>
          {variants ? <VariantsDemo name={name} /> : <item.Demo />}
        </Suspense>
      </div>
    </main>
  )
}
