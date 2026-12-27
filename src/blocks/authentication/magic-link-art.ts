/** Original line art for the volunteer sign in: a stack of produce crates, a shipping tag and two small account glyphs. Strings are inline SVG that follow the text colour and the accent. */

const open = (box: string) => `<svg viewBox="${box}" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" focusable="false">`
const close = '</svg>'

/** Three crates on a floor line, one with a pencilled tick on the slats. */
export const crateStack =
  open('0 0 120 92') +
  '<path d="M4 86h112" opacity="0.5" />' +
  '<rect x="8" y="50" width="48" height="36" rx="3" />' +
  '<path d="M8 62h48M8 74h48" opacity="0.55" />' +
  '<rect x="64" y="50" width="48" height="36" rx="3" />' +
  '<path d="M64 62h48M64 74h48" opacity="0.55" />' +
  '<rect x="36" y="12" width="48" height="36" rx="3" />' +
  '<path d="M36 24h48M36 36h48" opacity="0.55" />' +
  '<path d="M52 30l5 5 10-11" stroke="var(--accent)" stroke-width="2" />' +
  '<path d="M20 56v-4M100 56v-4" opacity="0.4" />' +
  close

/** A tag that gets tied shut: the string draws in, then the tick. Parts are addressed by data-part from the CSS. */
export const tagArt =
  open('0 0 64 76') +
  '<path d="M18 24h28l8 8v34a5 5 0 0 1-5 5H18a5 5 0 0 1-5-5V29a5 5 0 0 1 5-5z" fill="var(--surface)" />' +
  '<circle cx="32" cy="34" r="3" />' +
  '<path d="M22 50h20M22 58h14" opacity="0.5" />' +
  '<path data-part="string" pathLength="1" d="M32 34C32 18 44 14 52 6" stroke="var(--accent)" />' +
  '<circle data-part="seal" cx="50" cy="58" r="9" fill="var(--accent)" stroke="none" />' +
  '<path data-part="tick" pathLength="1" d="M45.5 58.2l3 3 5.4-5.8" stroke="var(--surface)" stroke-width="2" />' +
  close

/** Wheat ear glyph for the Harvest ID row. */
export const harvestGlyph =
  open('0 0 16 16') + '<path d="M8 14V5" /><path d="M8 5c-2-.2-3-1.4-3-3 2 0 3 1.1 3 3zM8 5c2-.2 3-1.4 3-3-2 0-3 1.1-3 3z" /><path d="M8 9c-2-.2-3-1.4-3-3M8 9c2-.2 3-1.4 3-3M8 13c-2-.2-3-1.4-3-3M8 13c2-.2 3-1.4 3-3" />' + close

/** Basket glyph for the Co-op ID row. */
export const coopGlyph =
  open('0 0 16 16') + '<path d="M2.5 7h11l-1.2 6.2a1 1 0 0 1-1 .8H4.7a1 1 0 0 1-1-.8z" /><path d="M5 7l2-4M11 7L9 3" /><path d="M6 9.5v2.5M10 9.5v2.5" opacity="0.6" />' + close
