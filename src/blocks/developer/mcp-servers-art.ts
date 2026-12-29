/** Original line art for connected tool servers. Each string is inline SVG that follows the text colour. */

export type ConnectorArt = 'code' | 'tickets' | 'wiki' | 'chat' | 'monitor' | 'database' | 'calendar' | 'generic' | 'vat' | 'needles' | 'fleece' | 'thermometer' | 'spool' | 'parcel' | 'swatch'

const draw = (body: string) => `<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" focusable="false">${body}</svg>`

const code = draw('<path d="M8.5 7 3.5 12l5 5M15.5 7l5 5-5 5M13.5 5l-3 14" />')
const tickets = draw('<circle cx="12" cy="12" r="8.5" /><path d="m8.5 12 2.5 2.5 4.5-5" />')
const wiki = draw('<path d="M12 6.5C10 5 7 5 4 5.5v13c3-.5 6-.5 8 1 2-1.5 5-1.5 8-1v-13c-3-.5-6-.5-8 1zM12 6.5v13" />')
const chat = draw('<path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v8a2.5 2.5 0 0 1-2.5 2.5H11l-5 3.5V17a2 2 0 0 1-2-2z" /><path d="M8.5 9.5h7M8.5 12.5h4" />')
const monitor = draw('<path d="M3.5 13h4l2.5-7 4 12 2.5-5h4" />')
const database = draw('<ellipse cx="12" cy="6" rx="7" ry="2.5" /><path d="M5 6v12c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5V6M5 12c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5" />')
const calendar = draw('<rect x="4" y="5.5" width="16" height="14.5" rx="2" /><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" />')
const generic = draw('<path d="M9 3.5v5M15 3.5v5M6.5 8.5h11v3a5.5 5.5 0 0 1-11 0zM12 17v3.5" />')

/** Older art names stay valid and map to the closest drawing. */
export const connectorArt: Record<ConnectorArt, string> = {
  code, tickets, wiki, chat, monitor, database, calendar, generic,
  vat: database, needles: wiki, fleece: tickets, thermometer: monitor, spool: generic, parcel: tickets, swatch: wiki,
}

/** A plug with no socket, shown above the empty server list. */
export const skeinEmpty =
  '<svg viewBox="0 0 96 64" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" focusable="false">' +
  '<path d="M40 12v10M56 12v10M32 22h32v8a16 16 0 0 1-32 0z" />' +
  '<path d="M48 46v8" stroke="var(--accent)" />' +
  '</svg>'
