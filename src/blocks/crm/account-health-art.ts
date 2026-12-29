/** Line marks for the sample account: a company logo and one mark per signal source. Strings are inline SVG that follow the text colour. */

const open = (box: string) => `<svg viewBox="${box}" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" focusable="false">`
const close = '</svg>'

/** Default account logo. */
export const accountLogo =
  '<svg viewBox="0 0 24 24" width="100%" height="100%" focusable="false"><rect width="24" height="24" rx="7" fill="var(--accent)"/><path d="M9.500 7l7 10H5z" fill="var(--accent-foreground)"/><path d="M14.800 11.500 19 17h-5z" fill="var(--accent-foreground)" opacity=".65"/></svg>'

/** Small marks for the sources. Keys match the signal ids used by the sample data. */
export const sourceMarks: Record<string, string> = {
  usage: open('0 0 16 16') + '<path d="M2 13.500h12M4 11V8M8 11V3M12 11V6"/>' + close,
  seats: open('0 0 16 16') + '<circle cx="6" cy="5" r="2.500"/><path d="M1.800 13.500c0-2.500 1.900-4 4.200-4s4.200 1.500 4.200 4M10.500 2.800a2.500 2.500 0 0 1 0 4.500M12.200 9.800c1.200.700 2 1.900 2 3.700"/>' + close,
  tickets: open('0 0 16 16') + '<path d="M2 4.500h12v2.200a1.500 1.500 0 0 0 0 2.700v2.100H2V9.400a1.500 1.500 0 0 0 0-2.700zM10 4.500v7"/>' + close,
  nps: open('0 0 16 16') + '<path d="M2.500 3h11v8H8l-3.500 2.800V11h-2zM5.500 7.500c.600.900 1.500 1.300 2.500 1.300s1.900-.400 2.500-1.300"/>' + close,
  invoice: open('0 0 16 16') + '<path d="M3.500 1.800h9v12.400l-1.500-1-1.500 1-1.500-1-1.500 1-1.500-1-1.500 1zM6 5.500h4M6 8.500h4"/>' + close,
}
