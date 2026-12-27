'use client'
import { SERVICE_MARKS, type ServiceMarkId } from './secret-manager-art'

export type ProviderMarkId = ServiceMarkId

/** Small drawn marks for the invented services. They use theme colours. */
export function ProviderMark({ id, size = 20 }: { id: ProviderMarkId; size?: number }) {
  const art = SERVICE_MARKS[id]
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable={false} style={{ flex: 'none' }} fill="none" stroke={art.tone} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      {art.shapes.map((shape) => (
        <path key={shape.d} d={shape.d} fill={shape.filled ? art.tone : 'none'} />
      ))}
    </svg>
  )
}
