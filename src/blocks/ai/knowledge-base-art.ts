/** Original line art for the dye studio notebook. Each string is inline SVG that follows the text colour and the accent. */

const open = '<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" focusable="false">'

/** One drawing per kind of source. Keyed by the exported source kind. */
export const sourceArt: Record<'pdf' | 'notion' | 'drive' | 'web' | 'file', string> = {
  /** A recipe sheet with a folded corner and a drop of dye. */
  pdf: `${open}<path d="M6 3h8l4 4v14H6z" /><path d="M14 3v4h4" /><path d="M12 11c1.6 2 2.6 3 2.6 4.4a2.6 2.6 0 0 1-5.2 0c0-1.4 1-2.4 2.6-4.4z" stroke="var(--accent)" /></svg>`,
  /** A ball of yarn with a trailing strand, for a shared wiki page. */
  notion: `${open}<circle cx="11" cy="11" r="7" /><path d="M5 9c4 1 8 1 12-1M5 13c4 1.4 8 1.4 12-.4M8 5c-1 4-1 8 1 12" /><path d="M17 17c1.5 1 2.6 2.4 4 3" stroke="var(--accent)" /></svg>`,
  /** A shallow basket holding two skeins, for a shared folder. */
  drive: `${open}<path d="M3 11h18l-2 8H5z" /><path d="M8 11c0-3 1-5 4-5s4 2 4 5" /><path d="M7 15h10" stroke="var(--accent)" /></svg>`,
  /** A spindle and whorl, for a crawled web site. */
  web: `${open}<path d="M12 2v20" /><ellipse cx="12" cy="15" rx="6" ry="2.4" /><path d="M9 6c2 1 4 1 6 0M9 9c2 1 4 1 6 0" stroke="var(--accent)" /></svg>`,
  /** A loose hank of fibre, for an uploaded file. */
  file: `${open}<path d="M5 6c4-3 10-3 14 0M5 18c4 3 10 3 14 0" /><path d="M5 6c-2 4-2 8 0 12M19 6c2 4 2 8 0 12" /><path d="M9 9l6 6M15 9l-6 6" stroke="var(--accent)" /></svg>`,
}

/** A stack of three notebooks tied with a cord, shown when a search finds nothing to say. */
export const notebookStack =
  '<svg viewBox="0 0 96 64" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" focusable="false">' +
  '<rect x="14" y="40" width="68" height="14" rx="2" />' +
  '<rect x="20" y="26" width="56" height="14" rx="2" />' +
  '<rect x="26" y="12" width="44" height="14" rx="2" />' +
  '<path d="M48 10v46" stroke="var(--accent)" />' +
  '<path d="M44 8c2 3 6 3 8 0" stroke="var(--accent)" />' +
  '</svg>'
