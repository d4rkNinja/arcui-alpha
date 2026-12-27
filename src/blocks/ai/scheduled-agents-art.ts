/** Original line art for the federation's scheduled assistants: a glyph for each data source, the notice board they post to, and a week sheet. Strings are inline SVG that follow the text colour. */

const open = '<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" focusable="false">'
const close = '</svg>'

/** The entry list: a sheet with name lines and a tick. */
const entries = open + '<rect x="5" y="3.5" width="14" height="17" rx="1.5" /><path d="M8.5 8h5M8.5 12h7M8.5 16h4" />' + close
/** Game results: a score sheet with a one, a dash and a zero. */
const results = open + '<rect x="4" y="5" width="16" height="14" rx="1.5" /><path d="M4 9.5h16M12 9.5V19" /><path d="M7.5 14.5h1.5M15 14.5h3" />' + close
/** The rating list: three rising bars. */
const ratings = open + '<path d="M4 20h16" /><path d="M7 20v-5M12 20v-9M17 20V7" />' + close
/** Venue bookings: a hall with a door and two windows. */
const venues = open + '<path d="M4 20h16" /><path d="M5.5 20V9.5L12 4l6.5 5.5V20" /><path d="M10 20v-5h4v5" /><path d="M8 11.5h1.5M14.5 11.5H16" />' + close
/** Rulebook notes: a closed book with a ribbon. */
const rulebook = open + '<path d="M6 4.5h11a1.5 1.5 0 0 1 1.5 1.5v13H7.5A1.5 1.5 0 0 1 6 17.5z" /><path d="M6 17.5A1.5 1.5 0 0 1 7.5 16h11" /><path d="M13 4.5v5l1.5-1 1.5 1v-5" />' + close

const sources: Record<string, string> = { entries, results, ratings, venues, rulebook }
const fallback = open + '<circle cx="12" cy="12" r="7.5" /><path d="M12 8v4.5l3 1.5" />' + close

/** The glyph for a source id. */
export function sourceGlyph(id: string): string {
  return sources[id] ?? fallback
}

/** A notice board on two legs, for the place a routine posts to. */
export const noticeBoard = open + '<rect x="3.5" y="4" width="17" height="11" rx="1.5" /><path d="M7 8h6M7 11h10" /><path d="M8 15v5M16 15v5" />' + close

/** A week sheet: seven columns, two filled slots and one blank. Shown in the empty state. */
export const weekSheet =
  '<svg viewBox="0 0 96 56" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" focusable="false">' +
  '<rect x="8" y="8" width="80" height="40" rx="4" />' +
  '<path d="M8 20h80" />' +
  '<path d="M19.4 8v40M30.9 8v40M42.3 8v40M53.7 8v40M65.1 8v40M76.6 8v40" opacity="0.35" />' +
  '<rect x="21" y="27" width="8" height="6" rx="1.5" fill="var(--accent)" stroke="none" />' +
  '<rect x="55" y="27" width="8" height="6" rx="1.5" fill="var(--accent)" stroke="none" />' +
  '<path d="M67 38h8" opacity="0.5" />' +
  '</svg>'
