/** Original line drawings for the tram museum voting board. Each one is a small inline SVG data address. */

const wrap = (body: string, size = 24) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="#8a5a2b" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`,
  )}`

export type TramMarkKind = 'seat' | 'lantern' | 'loop' | 'clock' | 'pit' | 'bell'

/** Area marks used beside a request. */
export const tramMarks: Record<TramMarkKind, string> = {
  seat: wrap('<path d="M6 5v8M6 13h12M18 13V9M8 13v5M16 13v5"/><path d="M6 9h6" />'),
  lantern: wrap('<path d="M9 4h6M10 4v2h4V4M8 6h8l1 11H7zM9 20h6"/><path d="M12 9v5" />'),
  loop: wrap('<path d="M3 17h5c4 0 3-10 8-10h5M3 20h18"/><circle cx="16" cy="7" r="1.2" fill="#8a5a2b"/>'),
  clock: wrap('<circle cx="12" cy="12" r="8"/><path d="M12 7v5l3 2"/>'),
  pit: wrap('<path d="M3 8h18M3 8v3M21 8v3M6 11v8h12v-8"/><path d="M9 15h6" />'),
  bell: wrap('<path d="M6 17h12l-1.5-2.5V10a4.5 4.5 0 0 0-9 0v4.5zM10 20h4"/>'),
}

/** A ballot slip dropping into a wooden box, drawn for the board heading. */
export const ballotBox = wrap(
  '<rect x="4" y="11" width="16" height="9" rx="1.5"/><path d="M8 11h8M8.5 15.5h7"/><path d="M9 3.5h6v6H9z"/><path d="M10.6 6.5l1 1 1.8-2"/>',
  28,
)
