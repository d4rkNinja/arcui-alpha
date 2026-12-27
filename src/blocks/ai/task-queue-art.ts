/** Original line art for the pairing desk: a small board and an empty draw sheet. Strings are inline SVG that follow the text colour and the accent. */

const open = '<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" focusable="false">'
const close = '</svg>'

/** A four by four patch of board, used beside a tournament name. */
export const boardMark =
  open +
  '<rect x="3.5" y="3.5" width="17" height="17" rx="1.5" />' +
  '<path d="M3.5 9.2h17M3.5 14.8h17M9.2 3.5v17M14.8 3.5v17" opacity="0.45" />' +
  '<rect x="3.5" y="3.5" width="5.7" height="5.7" fill="currentColor" stroke="none" opacity="0.55" />' +
  '<rect x="14.8" y="3.5" width="5.7" height="5.7" fill="currentColor" stroke="none" opacity="0.55" />' +
  '<rect x="9.2" y="9.2" width="5.6" height="5.6" fill="currentColor" stroke="none" opacity="0.55" />' +
  '<rect x="3.5" y="14.8" width="5.7" height="5.7" fill="currentColor" stroke="none" opacity="0.55" />' +
  '<rect x="14.8" y="14.8" width="5.7" height="5.7" fill="currentColor" stroke="none" opacity="0.55" />' +
  close

/** A draw sheet with two paired seats, shown when a view has no jobs. */
export const emptyDesk =
  '<svg viewBox="0 0 96 56" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" focusable="false">' +
  '<rect x="10" y="6" width="76" height="44" rx="4" />' +
  '<path d="M10 18h76" />' +
  '<path d="M22 28h18M22 38h18M56 28h18M56 38h18" opacity="0.5" />' +
  '<path d="M46 26v14" stroke="var(--accent)" />' +
  '<circle cx="18" cy="12" r="1.4" fill="var(--accent)" stroke="none" />' +
  '</svg>'
