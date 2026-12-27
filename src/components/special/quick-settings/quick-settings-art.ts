/** Artwork for the desk settings panel: a repeating row of seeds and sprouts drawn for the seed library. Colors are literal because this is artwork. */

const svg = (body: string, w: number, h: number) =>
  `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`)}")`

/** A strip of seeds with the odd sprout, tiled sideways behind the header band. */
export const seedRow = svg(
  '<g fill="none" stroke="#7a8f5a" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" opacity="0.55">' +
    '<ellipse cx="10" cy="20" rx="5" ry="2.8" transform="rotate(-24 10 20)"/>' +
    '<ellipse cx="34" cy="12" rx="5" ry="2.8" transform="rotate(30 34 12)"/>' +
    '<path d="M52 26v-9"/><path d="M52 17c0-4 2.6-6 6-6 0 4-2.4 6-6 6z"/><path d="M52 21c0-3-2-4.5-5-4.5 0 3 2 4.5 5 4.5z"/>' +
    '<ellipse cx="74" cy="22" rx="5" ry="2.8" transform="rotate(-50 74 22)"/>' +
    '</g>',
  88,
  32,
)
