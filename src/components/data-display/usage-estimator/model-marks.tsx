'use client'

export type ProviderMarkId = 'anthropic' | 'openai' | 'google' | 'deepseek' | 'mistral' | 'xai'

/** Small generic glyphs for AI providers. They are original shapes, not brand logos, and use theme colors. */
export function ProviderMark({ id, size = 16 }: { id: ProviderMarkId; size?: number }) {
  const common = { width: size, height: size, viewBox: '0 0 24 24', 'aria-hidden': true, focusable: false, style: { flex: 'none' } } as const
  switch (id) {
    case 'anthropic':
      return (
        <svg {...common} fill="none" stroke="color-mix(in oklab, var(--tone-amber) 55%, var(--danger))" strokeWidth="2.2" strokeLinecap="round">
          <path d="M12 2v6M12 16v6M2 12h6M16 12h6M4.9 4.9l4.2 4.2M14.9 14.9l4.2 4.2M19.1 4.9l-4.2 4.2M9.1 14.9l-4.2 4.2" />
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
    case 'deepseek':
      return (
        <svg {...common} fill="var(--link-accent)">
          <path d="M2.5 13c3-5.5 8.5-6.5 12.5-3.5 2.6 2 4.4 1.2 6-1 .2 6.2-4.2 11.5-10.5 11.5-4.2 0-7.2-2.8-8-7z" />
          <circle cx="16.5" cy="11.5" r="1.1" fill="var(--surface)" />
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
