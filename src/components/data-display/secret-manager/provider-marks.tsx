'use client'
import { KEY_MARK, SERVICE_MARKS, type ServiceMarkId } from './secret-manager-art'

export type ProviderMarkId = ServiceMarkId | (string & {})

/** A small line mark for a service. Unknown services get a key. */
export function ProviderMark({ id, size = 20 }: { id: ProviderMarkId; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable={false} style={{ flex: 'none' }} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d={SERVICE_MARKS[id as ServiceMarkId] ?? KEY_MARK} />
    </svg>
  )
}
