/** Small drawings of the three kinds of puppet, used beside the workshop pass names. Colour literals live here on purpose. */
export type PuppetKind = 'hand' | 'strings' | 'stage'

const wrap = (inner: string) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" fill="none" stroke="#6b7280" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`,
  )}`

const drawings: Record<PuppetKind, string> = {
  // A mitten shaped hand puppet with two button eyes and a stitched mouth.
  hand: wrap(
    '<path d="M12 42V24c0-8 5-14 12-14s12 6 12 14v18z"/><circle cx="19" cy="23" r="2" fill="#6b7280"/><circle cx="29" cy="23" r="2" fill="#6b7280"/><path d="M19 32q5 4 10 0"/><path d="M8 28l4-3M40 28l-4-3"/>',
  ),
  // A control bar with strings running down to a small jointed figure.
  strings: wrap(
    '<path d="M10 6h28"/><path d="M14 6l8 16M34 6l-8 16M24 6v14"/><circle cx="24" cy="25" r="4"/><path d="M24 29v8M24 32l-6 4M24 32l6 4M24 37l-4 6M24 37l4 6"/>',
  ),
  // A tiny proscenium with a curtain tied back at each side.
  stage: wrap(
    '<path d="M6 42V12h36v30"/><path d="M6 12q9 2 9 14v16M42 12q-9 2-9 14v16"/><path d="M15 42h18"/><circle cx="24" cy="34" r="3"/><path d="M24 24v7"/>',
  ),
}

/** A data address for the drawing of the given kind. */
export const puppetArt = (kind: PuppetKind): string => drawings[kind]
