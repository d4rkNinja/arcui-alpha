/** Original line art for the arbiter approvals: one small glyph for each kind of action an assistant can ask for. Strings are inline SVG that follow the text colour. */

const open = '<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" focusable="false">'
const close = '</svg>'

/** A notice board on two legs, for posting pairings and standings. */
const bulletin = open + '<rect x="3.5" y="4" width="17" height="11" rx="1.5" /><path d="M7 8h6M7 11h10" /><path d="M8 15v5M16 15v5" /><circle cx="17" cy="8" r=".8" fill="currentColor" />' + close
/** A sealed envelope, for messages to players. */
const mail = open + '<rect x="3.5" y="6" width="17" height="12" rx="1.5" /><path d="M4 7l8 6 8-6" /><circle cx="12" cy="14.5" r="1.2" fill="var(--accent)" stroke="none" />' + close
/** A ledger with rising bars, for rating changes. */
const ratings = open + '<path d="M4 20h16" /><path d="M7 20v-5M12 20V9M17 20v-8" /><path d="M5 8l4-3 3 2 6-4" />' + close
/** A roster sheet with ticks, for player lists. */
const roster = open + '<rect x="5" y="3.5" width="14" height="17" rx="1.5" /><path d="M8.5 8.5l1.2 1.2 2-2.4M8.5 14l1.2 1.2 2-2.4" /><path d="M14 8.5h2.5M14 14h2.5" />' + close
/** A clipboard, used when the action has no glyph of its own. */
const other = open + '<rect x="6" y="5" width="12" height="15.5" rx="1.5" /><path d="M9.5 5V3.8h5V5" /><path d="M9 10h6M9 14h4" />' + close

const glyphs: Record<string, string> = { bulletin, mail, ratings, roster }

/** The glyph for an action id such as "bulletin.publish". The part before the dot picks the drawing. */
export function actionGlyph(id: string): string {
  return glyphs[id.split('.')[0]] ?? other
}

/** An empty in-tray with a rubber stamp resting beside it, shown when no request is waiting. */
export const emptyTray =
  '<svg viewBox="0 0 96 56" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" focusable="false">' +
  '<path d="M10 30h22l4 8h24l4-8h22v14a4 4 0 0 1-4 4H14a4 4 0 0 1-4-4z" />' +
  '<path d="M10 30l6-14h64l6 14" opacity="0.5" />' +
  '<path d="M40 10h16v6H40z" stroke="var(--accent)" />' +
  '<path d="M44 10V6h8v4" stroke="var(--accent)" />' +
  '</svg>'

const pieceOpen = '<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" focusable="false">'
const pieceClose = '</svg>'

export type PieceName = 'pawn' | 'rook' | 'knight' | 'bishop' | 'queen' | 'king'

export const pieceOrder: PieceName[] = ['pawn', 'rook', 'knight', 'bishop', 'queen', 'king']

export const pieces: Record<PieceName, string> = {
  pawn: pieceOpen + '<circle cx="12" cy="7.5" r="2.8" /><path d="M9.5 12.5h5" /><path d="M9.8 20c.3-3.6 1-5.6 2.2-7.5 1.2 1.9 1.9 3.9 2.2 7.5" /><path d="M7.5 20h9" />' + pieceClose,
  rook: pieceOpen + '<path d="M6.5 20h11" /><path d="M8 20v-9M16 20v-9" /><path d="M6.5 11h11" /><path d="M6.5 11V5h2.5v2h2V5h2v2h2V5h2.5v6" />' + pieceClose,
  knight: pieceOpen + '<path d="M7 20h11" /><path d="M8.5 20c0-4.6 1.2-6.6 3.6-8.6-2.1.2-3.7 1.4-4.6 3.2-.2-3.1 1.8-7.1 5.7-8l1-2 1.2 2c2.2 1.9 3.2 4.8 3.2 8.4V20" /><circle cx="13.2" cy="8.4" r=".6" fill="currentColor" />' + pieceClose,
  bishop: pieceOpen + '<path d="M7.5 20h9" /><path d="M10 20c0-3-2.2-4.2-2.2-7.2a4.2 5.2 0 0 1 8.4 0c0 3-2.2 4.2-2.2 7.2" /><path d="M12 4.2v1.6" /><path d="M10.4 11h3.2M12 9.4v3.2" />' + pieceClose,
  queen: pieceOpen + '<path d="M6.5 20h11" /><path d="M5 8l2.8 4.2L12 5.5l4.2 6.7L19 8l-1.6 12H6.6z" /><circle cx="12" cy="4" r=".7" fill="currentColor" />' + pieceClose,
  king: pieceOpen + '<path d="M12 2.8v4.4M9.8 5h4.4" /><path d="M6.5 20h11" /><path d="M7.4 20C5.6 15.8 6 11.4 9.6 10.8c1.4-.3 1.8-.3 2.4 0 .6-.3 1-.3 2.4 0 3.6.6 4 5 2.2 9.2" />' + pieceClose,
}

/** A piece for a model id. The same id always draws the same piece. */
export function pieceFor(seed: string): string {
  let sum = 0
  for (let i = 0; i < seed.length; i += 1) sum += seed.charCodeAt(i)
  return pieces[pieceOrder[sum % pieceOrder.length]]
}
