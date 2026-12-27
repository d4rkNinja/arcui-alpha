/** Original drawings for the season roadmap: a tea leaf mark for the header and an empty cup for a filter with no results. */

const encode = (svg: string) => `data:image/svg+xml,${encodeURIComponent(svg)}`

/** Two leaves on a stem, shown beside the plan title. */
export const leafLogo = encode(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32" fill="none" stroke="#2f5d46" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
    '<path d="M16 28V15"/><path d="M16 15C9 15 6 10 6 4c7 0 10 4 10 11z" fill="#4f8a62" fill-opacity="0.4"/><path d="M16 19c6 0 10-3 10-9-6 0-10 3-10 9z" fill="#4f8a62" fill-opacity="0.4"/></svg>',
)

/** An empty tea cup on a saucer, shown when no task matches the filters. */
export const emptyCup = encode(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 48" width="64" height="48" fill="none" stroke="#7a5a2e" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
    '<path d="M14 18h30v8a14 14 0 0 1-14 14h-2a14 14 0 0 1-14-14z"/><path d="M44 21h4a5 5 0 0 1 0 10h-5"/><path d="M8 44h42"/></svg>',
)
