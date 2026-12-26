import { Suspense } from 'react'
import { findItem } from '../examples/catalog'
import { variantDemos } from '../examples/variants'
import { Skeleton } from '../components/feedback/skeleton/skeleton'
import s from './docs.module.css'

/** A bare page for one demo. The item page loads it in an iframe, so viewport sizes are real. */
export function Preview({ name, view }: { name: string; view?: string | null }) {
  const item = findItem(name)
  if (!item) return <p>Unknown item.</p>
  const Demo = (view === 'variants' && variantDemos[name]) || item.Demo
  return (
    <main className={s.preview} data-kind={item.kind}>
      <h1 style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clipPath: 'inset(50%)' }}>{item.title} preview</h1>
      <div className={s.stage}>
        <Suspense fallback={<div data-preview-loading><Skeleton loading lines={4} label="Loading preview" /></div>}>
          <Demo />
        </Suspense>
      </div>
    </main>
  )
}
