'use client'

export type ProviderMarkId = 'anthropic' | 'openai' | 'google' | 'mistral' | 'xai'

/** Small generic glyphs for AI providers. They are original shapes, not brand logos, and use theme colors. */
export function ProviderMark({ id, size = 24 }: { id: ProviderMarkId; size?: number }) {
  const common = { width: size, height: size, viewBox: '0 0 24 24', 'aria-hidden': true, focusable: false, style: { flex: 'none' } } as const
  switch (id) {
    case 'anthropic':
      return (
        <svg {...common} fill="none" stroke="var(--foreground)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 19L9.5 5l6 14M6 14.5h7M18 5l3 14" />
        </svg>
      )
    case 'openai':
      return (
        <svg {...common} fill="none" stroke="var(--foreground)" strokeWidth="1.8" strokeLinejoin="round">
          <path d="M12 2.5l8.2 4.75v9.5L12 21.5l-8.2-4.75v-9.5z" />
          <path d="M12 7.5l4 2.3v4.4l-4 2.3-4-2.3V9.8z" />
        </svg>
      )
    case 'google':
      return (
        <svg {...common} fill="var(--link-accent)">
          <path d="M12 2c.8 5.2 4.8 9.2 10 10-5.2.8-9.2 4.8-10 10-.8-5.2-4.8-9.2-10-10 5.2-.8 9.2-4.8 10-10z" />
        </svg>
      )
    case 'mistral':
      return (
        <svg {...common}>
          <rect x="3" y="4" width="4" height="4" fill="var(--tone-amber)" />
          <rect x="17" y="4" width="4" height="4" fill="var(--tone-amber)" />
          <rect x="3" y="8" width="8" height="4" fill="var(--tone-amber)" />
          <rect x="13" y="8" width="8" height="4" fill="var(--tone-amber)" />
          <rect x="3" y="12" width="18" height="4" fill="var(--tone-rose)" />
          <rect x="3" y="16" width="4" height="4" fill="var(--danger)" />
          <rect x="10" y="16" width="4" height="4" fill="var(--danger)" />
          <rect x="17" y="16" width="4" height="4" fill="var(--danger)" />
        </svg>
      )
    case 'xai':
      return (
        <svg {...common} fill="none" stroke="var(--foreground)" strokeWidth="2.2" strokeLinecap="round">
          <path d="M4 4l16 16M20 4L4 20" />
        </svg>
      )
  }
}
