/** Original artwork for the order tracker: a desk lamp and a monitor arm, drawn as small inline SVG pictures. */
const wrap = (body: string) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 88 88"><rect width="88" height="88" fill="#eef1ef"/>${body}</svg>`)}`

const lamp = wrap(
  '<path d="M26 70h30" stroke="#33413d" stroke-width="7" stroke-linecap="round"/>' +
    '<path d="M41 68V46L56 28" fill="none" stroke="#33413d" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>' +
    '<path d="M48 22l18 14c-5 9-16 8-21 3z" fill="#2f6f5e"/>',
)

const arm = wrap(
  '<rect x="30" y="18" width="42" height="28" rx="4" fill="#33413d"/>' +
    '<path d="M51 46L34 56 22 46V68" fill="none" stroke="#8b9692" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>' +
    '<rect x="14" y="66" width="18" height="6" rx="3" fill="#33413d"/>',
)

export const orderArt = { lamp, arm }
