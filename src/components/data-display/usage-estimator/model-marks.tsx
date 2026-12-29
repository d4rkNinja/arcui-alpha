'use client'
import { MODEL_MARKS, type ModelMarkId } from './usage-estimator-art'

export type ProviderMarkId = ModelMarkId

/** A small line mark for a model maker. */
export function ProviderMark({ id, size = 16 }: { id: ProviderMarkId; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable={false} style={{ flex: 'none' }} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d={MODEL_MARKS[id]} />
    </svg>
  )
}
