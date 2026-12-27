/** Original drawings for the tram museum spend alert: channel marks and the depot clerk's avatar. */

const wrap = (body: string, size: number, stroke = '#7a5a2e') =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="${stroke}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`,
  )}`

/** A signal lamp on a post, for the depot chat channel. */
export const signalLampMark = wrap('<rect x="8" y="3" width="8" height="10" rx="2"/><circle cx="12" cy="8" r="1.8" fill="#7a5a2e"/><path d="M12 13v8M9 21h6"/>', 16)
/** A wall telephone handset, for the duty phone channel. */
export const dutyPhoneMark = wrap('<path d="M5 9c0-2 2-3 4-3h6c2 0 4 1 4 3M6 9v3h3V9M15 9v3h3V9M9 12c0 3 6 3 6 0M12 15v5"/>', 16)
/** A trolley pole reaching the wire, used as the clerk's picture. */
export const clerkMark = wrap('<path d="M3 5h18M12 5l-5 14M9 19h6"/><circle cx="12" cy="5" r="1.2" fill="#7a5a2e"/>', 22)
/** A small warning lamp for the message heading. */
export const lampWarnMark = wrap('<path d="M12 4 21 19H3z"/><path d="M12 10v4M12 16.6v.1"/>', 14, '#b45309')
