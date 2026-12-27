/** Original drawings for the tea desk chat: a tea leaf for the assistant, a steaming cup for the thinking line and a tea scoop for the tool line. */

const wrap = (body: string, size: number, stroke: string) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="${stroke}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`,
  )}`

/** Two tea leaves on one stem, used as the assistant's picture beside each reply. */
export const leafMark = wrap('<path d="M12 21v-9"/><path d="M12 12C7 12 5 8 5 4c5 0 7 3 7 8z" fill="#4f8a62" fill-opacity="0.35"/><path d="M12 15c4 0 7-2 7-6-4 0-7 2-7 6z" fill="#4f8a62" fill-opacity="0.35"/>', 20, '#2f5d46')
/** A cup with two curls of steam, shown on the thinking line. */
export const steamMark = wrap('<path d="M5 12h12v3a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5z"/><path d="M17 13h1.5a2 2 0 0 1 0 4H17"/><path d="M9 3c-1 1.5 1 2.500 0 4M13 3c-1 1.500 1 2.500 0 4"/>', 16, '#7a5a2e')
/** A tea scoop, shown on the tool line while the notes are searched. */
export const scoopMark = wrap('<path d="M4 10h10a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z"/><path d="M14 11l6 6"/>', 14, '#7a5a2e')
