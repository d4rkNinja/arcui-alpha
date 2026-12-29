/**
 * Original artwork that stands in for a brand photograph: nested archways, a flight of steps and afternoon light.
 * A photograph keeps its own colours in both themes, so these are fixed. Pass `imageSrc` to use a real one.
 */
const SCENE = [
  '<rect width="640" height="800" fill="#123f37"/>',
  '<path d="M0 0h250L0 420z" fill="#17493f"/>',
  '<path d="M92 640V330a228 228 0 0 1 456 0v310z" fill="#0c2f29"/>',
  '<path d="M124 640V340a196 196 0 0 1 392 0v300z" fill="#1d6355"/>',
  '<path d="M180 640V356a140 140 0 0 1 280 0v284z" fill="#2f7f6c"/>',
  '<path d="M236 640V372a84 84 0 0 1 168 0v268z" fill="#e9ddc4"/>',
  '<circle cx="348" cy="420" r="34" fill="#e9a65a"/>',
  '<path d="M236 540c52-34 108-34 168 0v100H236z" fill="#8fb3a2"/>',
  '<path d="M236 580c60-26 112-18 168 14v46H236z" fill="#5d8f7d"/>',
  '<rect y="640" width="640" height="160" fill="#cbb48c"/>',
  '<path d="M236 640h168l128 160H236z" fill="#dcc8a1"/>',
  '<path d="M92 640h144L60 800H0v-72z" fill="#a98f68"/>',
  '<path d="M208 640h224v22H208z" fill="#efe3ca"/><path d="M208 662h224v10H208z" fill="#a98f68"/>',
  '<path d="M172 672h296v26H172z" fill="#e6d7b8"/><path d="M172 698h296v12H172z" fill="#96805d"/>',
  '<path d="M128 710h384v32H128z" fill="#ddcba7"/><path d="M128 742h384v14H128z" fill="#85714f"/>',
  '<path d="M516 640V340c0-30-7-58-19-84l143 150v234z" fill="#0c2f29" opacity=".45"/>',
].join('')

export const LOGIN_ART = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="640" height="800" viewBox="0 0 640 800" preserveAspectRatio="xMidYMid slice">${SCENE}</svg>`)}`
