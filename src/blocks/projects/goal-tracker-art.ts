/** Original marks for the tram museum goal tracker: where a number is synced from. */

const wrap = (body: string) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="#6b5a45" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`,
  )}`

/** A job card with a punched corner. */
export const jobCardMark = wrap('<path d="M3 2h10v12H3zM6 6h4M6 9h4"/><circle cx="11" cy="3.6" r="0.6" fill="#6b5a45"/>')
/** A turnstile arm. */
export const turnstileMark = wrap('<path d="M8 2v12M3 6h10M4 10l8-4M12 10 4 6"/>')
/** A duty roster grid. */
export const rosterMark = wrap('<path d="M2.5 3.5h11v9h-11zM2.5 7h11M6.2 3.5v9M9.8 3.5v9"/>')
