/** Original artwork for the grower lead ledger: farm marks, the two ledger glyphs and an empty-state greenhouse. Inner markup only. */

const open = (size: number) => `<svg width="${size}" height="${size}" viewBox="0 0 20 20" aria-hidden="true" focusable="false" fill="currentColor">`

/** 20px marks for the sample farms, keyed by the ids used in `LeadCompanyMarkId`. */
export const leadMarkSvg: Record<'leaf' | 'sprout' | 'tunnel' | 'drop' | 'terrace' | 'bloom', string> = {
  leaf: `${open(20)}<path d="M3 16C3 8 8 3 17 3c0 9-5 14-12 14" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/><path d="M3 17 11 9" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>`,
  sprout: `${open(20)}<path d="M10 17V9" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><path d="M10 10C10 6 7 4 3 4c0 4 2 6 7 6z" fill="var(--tone-teal)"/><path d="M10 12c0-3 2-5 6-5 0 3-2 5-6 5z" fill="var(--tone-sky)"/></svg>`,
  tunnel: `${open(20)}<path d="M2 16V11a8 6 0 0 1 16 0v5z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M6 16v-5M10 16V6M14 16v-5" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>`,
  drop: `${open(20)}<path d="M10 2.5C13 7 15.500 9.500 15.500 12.500a5.500 5.500 0 0 1-11 0C4.500 9.500 7 7 10 2.500z" fill="var(--tone-sky)"/><path d="M7.500 12.500a2.500 2.500 0 0 0 2.500 2.500" fill="none" stroke="white" stroke-width="1.3" stroke-linecap="round"/></svg>`,
  terrace: `${open(20)}<rect x="2" y="3" width="9" height="3.500" rx="1.200"/><rect x="5" y="8.250" width="12" height="3.500" rx="1.200" fill="var(--tone-amber)"/><rect x="2" y="13.500" width="14" height="3.500" rx="1.200"/></svg>`,
  bloom: `${open(20)}<circle cx="10" cy="5" r="2.800" fill="var(--tone-rose)"/><circle cx="15" cy="9" r="2.800" fill="var(--tone-orchid)"/><circle cx="13" cy="14.500" r="2.800" fill="var(--tone-amber)"/><circle cx="7" cy="14.500" r="2.800" fill="var(--tone-rose)"/><circle cx="5" cy="9" r="2.800" fill="var(--tone-orchid)"/><circle cx="10" cy="10" r="2" fill="white"/></svg>`,
}

/** Glyphs for the two sample ledgers a lead can be pushed to. */
export const leadLedgerSvg: Record<'sprigbook' | 'rowledger', string> = {
  sprigbook: `${open(16)}<path d="M10 17V8" fill="none" stroke="var(--tone-teal)" stroke-width="1.8" stroke-linecap="round"/><path d="M10 9C10 5.500 7.500 3.500 4 3.500c0 3.500 2 5.500 6 5.500z" fill="var(--tone-teal)"/><path d="M10 11c0-3 2-4.500 5.500-4.500 0 3-2 4.500-5.500 4.500z" fill="var(--tone-teal)" opacity=".6"/></svg>`,
  rowledger: `${open(16)}<rect x="3" y="3" width="14" height="14" rx="2.500" fill="none" stroke="var(--tone-amber)" stroke-width="1.800"/><path d="M3 8h14M3 12.500h14M8 8v9" fill="none" stroke="var(--tone-amber)" stroke-width="1.400"/></svg>`,
}

/** Shown in the detail column before a lead is opened. */
export const leadEmptyArtSvg =
  '<svg viewBox="0 0 120 72" width="120" height="72" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' +
  '<path d="M10 64V34L36 12h48l26 22v30z"/><path d="M10 34h100M36 12v52M84 12v52M60 12v52"/>' +
  '<path d="M20 64v-8M28 64v-12M46 64v-9M52 64v-13M68 64v-9M74 64v-13M92 64v-8M100 64v-12" stroke="var(--tone-teal)"/>' +
  '<path d="M60 3v9" stroke="var(--tone-sky)"/><path d="M56 3h8" stroke="var(--tone-sky)"/></svg>'
