/** Original line art for the shop helper checks. Strings are inline SVG that follow the text colour and the accent. */

const open = '<svg viewBox="0 0 16 16" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" focusable="false">'

/** A plain spool, used for any model that does not bring its own mark. */
const spool = `${open}<path d="M4 2.5h8M4 13.5h8" /><path d="M5 2.5v11M11 2.5v11" /><path d="M5 5.5l6 1.5M5 9l6 1.5" stroke="var(--accent)" /></svg>`
/** A hexagonal button, drawn for the second named brand slot of the model type. */
const button = `${open}<path d="M8 1.8l5.4 3.1v6.2L8 14.2l-5.4-3.1V4.9z" /><circle cx="6.8" cy="7" r="0.7" fill="currentColor" /><circle cx="9.2" cy="7" r="0.7" fill="currentColor" /><circle cx="6.8" cy="9.4" r="0.7" fill="currentColor" /><circle cx="9.2" cy="9.4" r="0.7" fill="currentColor" /></svg>`
/** A crossed pair of needles, drawn for the first named brand slot of the model type. */
const needles = `${open}<path d="M2.5 13.5L12.5 3.5" /><path d="M4.5 2.5l9 9" /><circle cx="13" cy="3" r="0.9" fill="currentColor" /><circle cx="14" cy="12" r="0.9" fill="currentColor" /></svg>`

/** The drawing for a model mark. The two named slots keep older callers working. */
export function modelGlyph(brand?: 'claude' | 'openai'): string {
  return brand === 'openai' ? button : brand === 'claude' ? needles : spool
}
