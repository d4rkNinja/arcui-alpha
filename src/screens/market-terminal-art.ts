/** Fund badges for the practice reserve desk, drawn as inline SVG data addresses. */
const badge = (fill: string, glyph: string) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect width="24" height="24" rx="6" fill="${fill}"/><g fill="none" stroke="white" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${glyph}</g></svg>`)}`

const marks: Record<string, string> = {
  /** Coiled rope. */
  KRW: badge('#8a4b2d', '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="3.500"/><path d="M12 5v3.500"/>'),
  /** Flame. */
  HFC: badge('#9a5a1c', '<path d="M12 4c1 3 5 5 5 9a5 5 0 0 1-10 0c0-2 1-3 2-4 .5 1.500 1 2 2 2 0-2-.5-4 1-7z"/>'),
  /** Leaf. */
  LARC: badge('#2f6b5a', '<path d="M6 18c0-8 5-12 13-12 0 8-4 13-12 13"/><path d="M6 18l7-7"/>'),
  /** Drop. */
  TARN: badge('#3d5f8f', '<path d="M12 4c3 4 5 6.500 5 9.500a5 5 0 0 1-10 0C7 10.500 9 8 12 4z"/>'),
  /** Wagon. */
  SCRE: badge('#5b4d8a', '<path d="M3 8h11v8H3zM14 11h4l3 3v2h-7z"/><circle cx="7" cy="17" r="1.500"/><circle cx="17" cy="17" r="1.500"/>'),
  /** Cross. */
  EYRI: badge('#a33a3a', '<path d="M12 6v12M6 12h12"/>'),
}

/** A badge for a fund symbol. Unknown symbols get a plain ridge. */
export function fundArt(symbol: string): string {
  return marks[symbol] ?? badge('#4a5d8a', '<path d="M3 19l6-10 4 6 3-4 5 8z"/>')
}
