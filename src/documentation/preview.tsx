import { Upload } from 'lucide-react'
import { Button } from '../components/actions/button/button'
import { iconSize } from '../design-system/tokens/tokens'
import { Suspense, useEffect, useRef, useState, type ComponentType } from 'react'
import { demoModule, findItem } from '../examples/catalog'
import { Skeleton } from '../components/feedback/skeleton/skeleton'
import s from './docs.module.css'

/** Measure the stage independently of the centered viewport so smaller demos can shrink the iframe again. */
function useHeightReport(name: string, enabled: boolean) {
  useEffect(() => {
    if (!enabled) return
    const framed = window.self !== window.top
    if (!framed) return
    document.documentElement.dataset.framed = ''
    const stage = document.querySelector<HTMLElement>('.' + s.stage)
    if (!stage) return
    let queued = 0
    const post = () => {
      queued = 0
      const style = getComputedStyle(stage.parentElement!)
      const height = Math.ceil(stage.offsetHeight + parseFloat(style.paddingTop) + parseFloat(style.paddingBottom))
      if (height > 0) window.parent.postMessage({ type: 'preview-height', name, height }, window.location.origin)
    }
    const schedule = () => {
      if (!queued) queued = requestAnimationFrame(post)
    }
    const observer = new ResizeObserver(schedule)
    observer.observe(stage)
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
    void (async () => {
      // An item's own `<name>-demo.tsx` may export `<Name>Variants`; the shared table is the fallback.
      const item = findItem(name)
      const own = item && (await demoModule(item.path)?.())?.[`${name.split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join('')}Variants`]
      const demo = own ?? (await import('../examples/variants')).variantDemos[name] ?? null
      if (alive) setDemo(() => demo)
    })()
    return () => {
      alive = false
    }
  }, [name])
  if (!Demo) return <div data-preview-loading><Skeleton loading lines={4} label="Loading preview" /></div>
  return <Demo />
}

/** The focused example opens a local picker. No file is uploaded. */
function FileExample() {
  const input = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState('')
  return <div className={s.fileExample}>
    {/* reuse-ok: native file picker triggered by the button being demonstrated */}
    <input hidden type="file" ref={input} onChange={e => setFile(e.target.files?.[0]?.name ?? '')} />
    <Button size="lg" onClick={() => input.current?.click()}><Upload size={iconSize.md} aria-hidden />Upload file</Button>
    {file && <p role="status" className={s.muted}>{file} selected locally. Nothing was uploaded.</p>}
  </div>
}

/** A bare page for one demo. The item page loads it in an iframe, so viewport sizes are real. */
export function Preview({ name, view }: { name: string; view?: string | null }) {
  const item = findItem(name)
  // Embed thumbnails (listing cards) keep viewport centring and stay silent; only the item page measures height.
  const query = new URLSearchParams(window.location.hash.split('?')[1])
  const focused = query.get('focus') === '1'
  const embed = query.get('embed') === '1'
  useHeightReport(name, !embed)
  if (!item) return <p>Unknown item.</p>
  const variants = view === 'variants'
  return (
    <main className={s.preview} data-focused={focused || undefined} data-kind={item.kind} data-category={item.category} data-embed={embed || undefined} data-view={variants ? 'variants' : undefined}>
      <h1 style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clipPath: 'inset(50%)' }}>{item.title} preview</h1>
      <div className={s.stage}>
        <Suspense fallback={<div data-preview-loading><Skeleton loading lines={4} label="Loading preview" /></div>}>
          {variants ? <VariantsDemo name={name} /> : focused && name === 'button' ? <FileExample /> : <item.Demo />}
        </Suspense>
      </div>
    </main>
  )
}
