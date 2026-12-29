/** Original line art: a glyph for each source a routine reads. Strings are inline SVG that follow the text colour. */

const open = '<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" focusable="false">'
const close = '</svg>'

/** A list with a mark per line. */
const list = open + '<rect x="4" y="4" width="16" height="16" rx="3" /><path d="M8 9h.01M11 9h5M8 15h.01M11 15h5" />' + close
/** A branch merging into a line. */
const branch = open + '<circle cx="7" cy="6" r="2" /><circle cx="7" cy="18" r="2" /><circle cx="17" cy="9" r="2" /><path d="M7 8v8M17 11c0 4-5 3-10 5" />' + close
/** A warning triangle. */
const alert = open + '<path d="M12 4.5 21 19.5H3z" /><path d="M12 10v4M12 16.8h.01" />' + close
/** A calendar page. */
const calendar = open + '<rect x="4" y="5.5" width="16" height="14" rx="2" /><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" />' + close
/** A page with a folded corner. */
const page = open + '<path d="M6.5 3.5h7.5l4 4v13h-11.5z" /><path d="M14 3.5v4h4" /><path d="M9 12h6M9 15.5h4" />' + close
/** Three rising bars. */
const bars = open + '<path d="M4 20h16" /><path d="M7 20v-5M12 20v-9M17 20V7" />' + close

const sources: Record<string, string> = { issues: list, code: branch, errors: alert, calendar, docs: page, entries: list, results: page, ratings: bars, venues: calendar, rulebook: page }

/** The glyph for a source id. */
export function sourceGlyph(id: string): string {
  return sources[id] ?? page
}
