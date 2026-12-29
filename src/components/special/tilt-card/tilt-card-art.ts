const uri = (svg: string) => `data:image/svg+xml,${encodeURIComponent(svg)}`

/** An engraved seal: thin ellipses turned around one centre, inked with a shifting gradient. Colours are literals because they are artwork. */
export const sealArt = uri(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">` +
    `<defs><linearGradient id="g" x1="0" y1="0" x2="200" y2="200" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#7ef0d4"/><stop offset=".35" stop-color="#6cc4ff"/><stop offset=".65" stop-color="#c3a1ff"/><stop offset="1" stop-color="#ffb58a"/></linearGradient>` +
    `<radialGradient id="h"><stop offset="0" stop-color="#8be8d6" stop-opacity=".55"/><stop offset="1" stop-color="#8be8d6" stop-opacity="0"/></radialGradient></defs>` +
    `<circle cx="100" cy="100" r="62" fill="url(#h)"/>` +
    `<g fill="none" stroke="url(#g)" stroke-width=".8">` +
    Array.from({ length: 18 }, (_, i) => `<ellipse cx="100" cy="100" rx="92" ry="34" transform="rotate(${i * 10} 100 100)"/>`).join('') +
    `<circle cx="100" cy="100" r="95"/></g>` +
    `<circle cx="100" cy="100" r="26" fill="#10151a" stroke="url(#g)" stroke-width="1.5"/>` +
    `<path d="M100 86l13 23H87z" fill="none" stroke="url(#g)" stroke-width="3" stroke-linejoin="round"/>` +
    `</svg>`,
)

/** Alpha mask of scattered dots. Only its shape is used, so the colour does not matter. */
export const GLITTER_MASK =
  'url("' +
  uri(
    `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48"><circle cx="6" cy="9" r="1" fill="black"/><circle cx="30" cy="5" r=".8" fill="black"/><circle cx="19" cy="24" r="1.1" fill="black"/><circle cx="41" cy="28" r=".9" fill="black"/><circle cx="10" cy="41" r=".8" fill="black"/><circle cx="33" cy="43" r="1" fill="black"/></svg>`,
  ) +
  '")'
