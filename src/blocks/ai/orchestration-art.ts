/** Original line art for the tournament preparation flow: a glyph for each tool a worker uses, and a lead board that fans out to four tables. Strings are inline SVG that follow the text colour. */

const open = '<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" focusable="false">'
const close = '</svg>'

/** Searching player records: a magnifier over two name lines. */
const search = open + '<circle cx="10.5" cy="10.5" r="5.5" /><path d="M14.6 14.6L20 20" /><path d="M8.2 9.4h4.6M8.2 12h3" />' + close
/** Looking up a booking: a calendar page with a pin. */
const lookup = open + '<rect x="4" y="5.5" width="16" height="14" rx="1.5" /><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" /><circle cx="12" cy="14.5" r="1.6" fill="currentColor" stroke="none" />' + close
/** Reading a sheet: a page with a folded corner. */
const sheet = open + '<path d="M6.5 3.5h7.5l4 4v13h-11.5z" /><path d="M14 3.5v4h4" /><path d="M9 12h6M9 15.5h4" />' + close
/** Writing a note: a pen over a line. */
const note = open + '<path d="M4 20h16" /><path d="M6.5 16.5l1-3.8L16 4.2a1.8 1.8 0 0 1 2.6 2.6l-8.5 8.5z" /><path d="M14.5 5.8l2.6 2.6" />' + close

const tools: Record<string, string> = { search, fetch: lookup, read: sheet, write: note }

/** The glyph for a tool kind. */
export function toolGlyph(kind: string): string {
  return tools[kind] ?? sheet
}

/** One lead board with four lines running down to four tables. */
export const fanOut =
  '<svg viewBox="0 0 96 56" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" focusable="false">' +
  '<rect x="34" y="4" width="28" height="14" rx="3" />' +
  '<path d="M48 18v8M14 26h68M14 26v8M38 26v8M58 26v8M82 26v8" />' +
  '<rect x="6" y="34" width="16" height="14" rx="2" /><rect x="30" y="34" width="16" height="14" rx="2" />' +
  '<rect x="50" y="34" width="16" height="14" rx="2" /><rect x="74" y="34" width="16" height="14" rx="2" />' +
  '<path d="M44 11h8" stroke="var(--accent)" />' +
  '</svg>'
