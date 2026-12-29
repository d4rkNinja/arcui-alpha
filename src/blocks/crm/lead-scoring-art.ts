/** Shapes for the sample destinations and the older built in company marks. Strings are inline SVG that follow the text colour. */

const svg = (body: string) => `<svg viewBox="0 0 24 24" width="100%" height="100%" fill="currentColor" fill-rule="evenodd" focusable="false">${body}</svg>`

/** Destination glyphs, keyed by destination id. */
export const leadLedgerSvg: Record<'relay' | 'stackline' | 'sprigbook' | 'rowledger', string> = {
  relay: svg('<path d="M3 4h6l8 8-8 8H3l8-8zM13 4h3l8 8-8 8h-3l8-8z"/>'),
  stackline: svg('<path d="M4 13a2 2 0 0 1 4 0v7a2 2 0 0 1-4 0zM10 9a2 2 0 0 1 4 0v11a2 2 0 0 1-4 0zM16 4a2 2 0 0 1 4 0v16a2 2 0 0 1-4 0z"/>'),
  sprigbook: svg('<path d="M3 21C3 10 10 3 21 3c0 11-7 18-18 18z"/>'),
  rowledger: svg('<path d="M4 4h16v4H4zM4 10h16v4H4zM4 16h10v4H4z"/>'),
}

/** Company marks kept for data written against the earlier mark ids. */
export const leadMarkSvg: Record<'leaf' | 'sprout' | 'tunnel' | 'drop' | 'terrace' | 'bloom', string> = {
  leaf: svg('<path d="M3 21C3 10 10 3 21 3c0 11-7 18-18 18z"/>'),
  sprout: svg('<path d="M11 21v-8C6 13 3 10 3 5c5 0 8 2.500 9 6 1-3.500 4-6 9-6 0 5-3 8-8 8v8z"/>'),
  tunnel: svg('<path d="M2 20v-6a10 10 0 0 1 20 0v6h-6v-6a4 4 0 0 0-8 0v6z"/>'),
  drop: svg('<path d="M12 2c4 5 7.500 8.700 7.500 12.500a7.500 7.500 0 0 1-15 0C4.500 10.700 8 7 12 2z"/>'),
  terrace: svg('<path d="M3 15h5v6H3zM9.500 9h5v12h-5zM16 3h5v18h-5z"/>'),
  bloom: svg('<path d="M11 2v9H2a9 9 0 0 1 9-9zM13 2a9 9 0 0 1 9 9h-9zM22 13a9 9 0 0 1-9 9v-9zM11 22a9 9 0 0 1-9-9h9z"/>'),
}
