'use client'
// Artwork for answer-card: two small marks that stand for the sample models. Drawn here so the block needs no outside icon set.

export type ModelGlyphKind = 'leaf' | 'seed'

/** A leaf or a seed, drawn in the current text colour. */
export function ModelGlyph({ kind, size = 14 }: { kind: ModelGlyphKind; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      {kind === 'leaf' ? (
        <>
          <path d="M3 13C3 7 7 3 13 3c0 6-4 10-10 10z" fill="color-mix(in oklab, currentColor 16%, transparent)" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
          <path d="M3 13L9 7" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
        </>
      ) : (
        <>
          <path d="M8 2C11 5 12 8 12 10a4 4 0 0 1-8 0c0-2 1-5 4-8z" fill="color-mix(in oklab, currentColor 16%, transparent)" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
          <path d="M8 6v6" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
        </>
      )}
    </svg>
  )
}
