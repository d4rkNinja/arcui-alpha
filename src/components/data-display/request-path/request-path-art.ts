/** Line drawings for the stations of a name lookup, on a 24 by 24 grid. Stroke only, drawn in the current text color. */
export const STATION_PATHS: { [station: string]: string } = {
  /** A browser window with its toolbar. */
  browser: 'M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z M3 9h18 M6 7h.01 M9 7h.01',
  /** A signpost that knows who to ask next. */
  resolver: 'M12 3v18 M8 21h8 M6 6h10l3 2.5-3 2.5H6z M18 13H8l-3 2.5L8 18h10z',
  /** A globe. */
  root: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z M3 12h18 M12 3c5 5 5 13 0 18 M12 3c-5 5-5 13 0 18',
  /** A stack of registry drawers. */
  tld: 'M4 4h16v7H4z M4 13h16v7H4z M10 7.5h4 M10 16.5h4',
  /** A database of records. */
  authoritative: 'M5 6c0-1.7 3.1-3 7-3s7 1.300 7 3-3.100 3-7 3-7-1.300-7-3z M5 6v12c0 1.700 3.100 3 7 3s7-1.300 7-3V6 M5 12c0 1.700 3.100 3 7 3s7-1.300 7-3',
}
