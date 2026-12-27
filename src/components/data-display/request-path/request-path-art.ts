/** Line drawings for the stations of the dawn delivery ask, on a 24 by 24 grid. Stroke only, drawn in the current text color. */
export const STATION_PATHS: { [station: string]: string } = {
  /** A cafe order tablet with a home bar. */
  browser: 'M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z M10 18h4',
  /** A counter bell on its tray. */
  resolver: 'M4 18h16 M6 18a6 6 0 0 1 12 0 M12 9V7 M10 7h4',
  /** Three stacked bread crates. */
  root: 'M3 20v-7h8v7z M13 20v-7h8v7z M8 13V6h8v7z',
  /** A ledger book with two ruled lines. */
  tld: 'M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z M8 9h7 M8 13h7',
  /** A depot with a wide oven door. */
  authoritative: 'M4 20V10l8-6 8 6v10z M9 20v-6h6v6',
}

/** A scored loaf, shown on the tablet once the loaves are confirmed. */
export const LOAF_PATH = 'M4 15c0-4 3-7 8-7s8 3 8 7v3H4z M9 11l1.2 3 M13 11l1.2 3'
