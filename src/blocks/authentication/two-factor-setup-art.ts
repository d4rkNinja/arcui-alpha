/** Original artwork for the controller sign in setup: two invented authenticator app marks and a valve wheel for the finished state. */

const frame = (inner: string, size: number) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 16 16" aria-hidden="true" focusable="false">${inner}</svg>`

/** Marks for the two example authenticator apps. */
export const authAppSvg = {
  tallybloom: frame(
    '<circle cx="8" cy="3.500" r="2" fill="var(--tone-rose)"/><circle cx="12.200" cy="8" r="2" fill="var(--tone-amber)"/><circle cx="8" cy="12.500" r="2" fill="var(--tone-teal)"/><circle cx="3.800" cy="8" r="2" fill="var(--tone-sky)"/><circle cx="8" cy="8" r="1.200" fill="var(--surface)"/>',
    16,
  ),
  keyfern: frame(
    '<rect x="1.500" y="1.500" width="13" height="13" rx="3.500" fill="var(--accent)"/><path d="M8 12V6M8 8.500C6 8.500 5 7.500 5 5.500c2 0 3 1 3 3zM8 9.500c0-2 1-3 3-3 0 2-1 3-3 3z" fill="none" stroke="var(--accent-foreground)" stroke-width="1.200" stroke-linecap="round" stroke-linejoin="round"/>',
    16,
  ),
}

/** A valve handwheel, drawn once and shown beside the enabled summary. */
export const valveWheelSvg =
  '<svg viewBox="0 0 64 64" width="64" height="64" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' +
  '<circle cx="32" cy="32" r="20"/><circle cx="32" cy="32" r="4"/><path d="M32 12v16M32 36v16M12 32h16M36 32h16"/>' +
  '<path d="M18 18l8 8M38 38l8 8M46 18l-8 8M26 38l-8 8" stroke="var(--tone-sky)"/><path d="M26 6h12M32 6v6"/></svg>'
