/** Original line art for the dye room insight card. Strings are inline SVG that follow the text colour and the accent. */

const open = '<svg viewBox="0 0 16 16" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" focusable="false">'

/** A batch log book with a ribbon marker, used as the default data source mark. */
export const logbookMark = `${open}<path d="M3.5 2.5h8a1 1 0 0 1 1 1v10h-8a1 1 0 0 1-1-1z" /><path d="M5.5 5.5h5M5.5 8h5" /><path d="M10 2.5v4l1.2-.9L12.5 6.5v-4" stroke="var(--accent)" /></svg>`

/** A small skein with a knot, used as the default model mark. */
export const skeinMark = `${open}<ellipse cx="8" cy="8.5" rx="5.5" ry="4" /><ellipse cx="8" cy="8.5" rx="3" ry="1.8" opacity="0.6" /><path d="M8 4.5V2" stroke="var(--accent)" /><path d="M6.5 2h3" stroke="var(--accent)" /></svg>`
