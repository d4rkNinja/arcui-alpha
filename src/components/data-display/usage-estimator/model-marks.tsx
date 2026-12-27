'use client'
import { MODEL_MARKS, type ModelMarkId } from './usage-estimator-art'

export type ProviderMarkId = ModelMarkId

/** Small drawn marks for the invented model makers. They use theme colours. */
export function ProviderMark({ id, size = 16 }: { id: ProviderMarkId; size?: number }) {
  const art = MODEL_MARKS[id]
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable={false} style={{ flex: 'none' }} fill="none" stroke={art.tone} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      {art.shapes.map((shape) => (
        <path key={shape.d} d={shape.d} fill={shape.filled ? art.tone : 'none'} />
      ))}
    </svg>
  )
}
