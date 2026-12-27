/** Original line art for the dye studio connectors. Each string is inline SVG that follows the text colour and the accent. */

export type ConnectorArt = 'vat' | 'needles' | 'fleece' | 'calendar' | 'thermometer' | 'spool' | 'parcel' | 'swatch'

const open = '<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" focusable="false">'

export const connectorArt: Record<ConnectorArt, string> = {
  /** A round dye vat with a wooden paddle and a rising curl of steam. */
  vat: `${open}<path d="M4 11h16v5a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4z" /><path d="M3 11h18" /><path d="M15 3l-3 8" /><path d="M8 7c0-1.2 1-1.2 1-2.4M11 6.5c0-1 .9-1 .9-2" stroke="var(--accent)" /></svg>`,
  /** Two crossed knitting needles with a loop of yarn between them. */
  needles: `${open}<path d="M4 20L18 6" /><path d="M7 4l13 13" /><circle cx="19" cy="5" r="1.2" fill="currentColor" /><circle cx="21" cy="18" r="1.2" fill="currentColor" /><path d="M9 14c1.5-2.5 4.5-2.5 6 0" stroke="var(--accent)" /></svg>`,
  /** A tuft of raw fleece with a staple line across it. */
  fleece: `${open}<path d="M6 17c-2.5 0-3.5-3-1.5-4.6-.8-2.4 1.6-4.4 3.8-3.2C9 6.4 11.6 6 12.8 7.8c1.6-1.4 4.4-.4 4.4 2 2.4.2 3.2 3.4 1.2 4.8.4 1.6-.8 2.4-2.2 2.4z" /><path d="M8 20c1.4-1 2.8-1 4 0s2.6 1 4 0" stroke="var(--accent)" /></svg>`,
  /** A wall calendar with a skein hanging from the binding. */
  calendar: `${open}<rect x="4" y="5" width="16" height="15" rx="2" /><path d="M4 10h16M9 3v4M15 3v4" /><path d="M9 14h2v2H9zM13 14h2v2h-2z" stroke="var(--accent)" /></svg>`,
  /** A dye bath thermometer with a bulb and three tick marks. */
  thermometer: `${open}<path d="M10 14V5a2 2 0 0 1 4 0v9a4 4 0 1 1-4 0z" /><path d="M12 9v7" stroke="var(--accent)" /><path d="M17 6h2M17 9h2M17 12h2" /></svg>`,
  /** A spool of thread with a loose end. */
  spool: `${open}<path d="M7 4h10M7 20h10" /><path d="M8 4v16M16 4v16" /><path d="M8 8l8 2M8 12l8 2M8 16l8 2" stroke="var(--accent)" /></svg>`,
  /** A wrapped parcel tied with string. */
  parcel: `${open}<path d="M4 8l8-4 8 4v9l-8 4-8-4z" /><path d="M4 8l8 4 8-4M12 12v9" /><path d="M8 6l8 4" stroke="var(--accent)" /></svg>`,
  /** A row of three dyed swatches pinned to a card. */
  swatch: `${open}<rect x="3" y="5" width="18" height="14" rx="2" /><path d="M9 5v14M15 5v14" /><path d="M5 9h2M11 9h2M17 9h2" stroke="var(--accent)" /></svg>`,
}

/** A coiled skein with a drawn ribbon, shown above the empty connector list. */
export const skeinEmpty =
  '<svg viewBox="0 0 96 64" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" focusable="false">' +
  '<ellipse cx="48" cy="34" rx="30" ry="18" />' +
  '<ellipse cx="48" cy="34" rx="22" ry="12" opacity="0.6" />' +
  '<ellipse cx="48" cy="34" rx="14" ry="6" opacity="0.4" />' +
  '<path d="M48 16V6" /><path d="M44 6h8" />' +
  '<path d="M30 28c6 4 30 4 36 0" stroke="var(--accent)" />' +
  '</svg>'
