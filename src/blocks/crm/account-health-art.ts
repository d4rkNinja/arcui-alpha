/** Original line art for the partner agency card: a community fridge logo and five small marks for the places each reading comes from. Strings are inline SVG that follow the text colour and the accent. */

const open = (box: string) => `<svg viewBox="${box}" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" focusable="false">`
const close = '</svg>'

/** Default agency logo: a small fridge with a sprout on top. */
export const agencyLogo =
  open('0 0 24 24') +
  '<rect x="6" y="9" width="12" height="12" rx="2" />' +
  '<path d="M6 14h12M9 11.5v1M9 16.5v2" />' +
  '<path d="M12 9V6" stroke="var(--accent)" />' +
  '<path d="M12 6.5c-2.4 0-3.6-1.2-3.6-3.2 2.2 0 3.6 1.1 3.6 3.2zM12 5.5c1.9 0 3.2-.9 3.2-2.6-1.8 0-3.2.9-3.2 2.6z" stroke="var(--accent)" />' +
  close

/** Small marks for the sources. Keys match the signal ids used by the sample data. */
export const sourceMarks: Record<string, string> = {
  punctual: open('0 0 16 16') + '<circle cx="8" cy="8.5" r="5.5" /><path d="M8 5.5v3l2 1.2M6.5 1.8h3" />' + close,
  crates: open('0 0 16 16') + '<path d="M2 5h12v8.5H2zM2 8h12M5.5 5v3M10.5 5v3" /><path d="M4 2.5h8" />' + close,
  coldchain: open('0 0 16 16') + '<path d="M6.5 9.4V3.5a1.5 1.5 0 0 1 3 0v5.9a3 3 0 1 1-3 0z" /><path d="M8 6v5" />' + close,
  surplus: open('0 0 16 16') + '<path d="M3 6.5c0-2.4 2.2-3.5 5-3.5s5 1.1 5 3.5c0 3.6-2.4 6.5-5 6.5S3 10.1 3 6.5z" /><path d="M8 3c0-1 .6-1.5 1.6-1.8M6 7.5l1.5 1.5L10.5 6" />' + close,
  paperwork: open('0 0 16 16') + '<path d="M4 1.8h6l3 3v9.4H4z" /><path d="M10 1.8v3h3M6 8h4.5M6 10.5h4.5" />' + close,
}
