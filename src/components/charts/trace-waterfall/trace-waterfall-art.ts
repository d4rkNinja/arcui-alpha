/** Line drawings for the stations of the parcel depot, on a 24 by 24 grid. Stroke only, drawn in the current text color. */
export const SERVICE_PATHS: { [service: string]: string } = {
  /** A gatehouse: where parcels arrive. */
  gate: 'M5 20V9l7-5 7 5v11 M9 20v-6h6v6',
  /** A tag with a scan line. */
  scanner: 'M4 7V4h3 M20 7V4h-3 M4 17v3h3 M20 17v3h-3 M7 12h10',
  /** Two junctions joined by a path. */
  router: 'M5 5h4v4H5z M15 15h4v4h-4z M9 7h3a3 3 0 0 1 3 3v5',
  /** Three shelves with a post. */
  shelves: 'M4 5h16 M4 12h16 M4 19h16 M7 5v7 M13 12v7',
  /** A manifest sheet with ruled lines. */
  manifest: 'M6 4h9l3 3v13H6z M9 11h6 M9 15h6',
  /** A snowflake for the cold room. */
  coldroom: 'M12 3v18 M4.2 7.5l15.6 9 M4.2 16.5l15.6-9',
  /** A label strip with a barcode. */
  labeler: 'M4 8h16v8H4z M8 8v8 M12 11h5',
}

/** Used for a service this file has no drawing for. */
export const FALLBACK_PATH = 'M5 5h14v14H5z M9 12h6'

/** A parcel box for the panel header. */
export const PARCEL_PATH = 'M4 8l8-4 8 4v9l-8 4-8-4z M4 8l8 4 8-4 M12 12v9'
