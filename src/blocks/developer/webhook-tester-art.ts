/** Original line art for the stock hook tester: a small slate mark for the sender and a dock door shown before any reply arrives. Strings are inline SVG that follow the text colour and the accent. */

const open = (box: string) => `<svg viewBox="${box}" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" focusable="false">`
const close = '</svg>'

/** Tiny tally slate, drawn in the accent colour. */
export const tallyMark =
  open('0 0 16 16') +
  '<rect x="2.5" y="2.5" width="11" height="11" rx="2" stroke="var(--accent)" />' +
  '<path d="M5.5 5v6M7.5 5v6M9.5 5v6M4.5 9.5l6-3" stroke="var(--accent)" />' +
  close

/** A closed roller door with a ramp, shown while no reply is on screen. */
export const idleDock =
  open('0 0 96 56') +
  '<path d="M6 52h84" opacity="0.5" />' +
  '<path d="M16 52V10h64v42" />' +
  '<path d="M16 18h64M16 26h64M16 34h64M16 42h64" opacity="0.3" />' +
  '<path d="M38 52l10-6h26" stroke="var(--accent)" />' +
  '<circle cx="48" cy="6" r="1.6" fill="var(--accent)" stroke="none" />' +
  close
