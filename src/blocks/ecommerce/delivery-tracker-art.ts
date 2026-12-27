/** Original artwork for the visit tracker: a vaccine kit and a nail trim set, drawn as small inline SVG pictures. */
const wrap = (body: string) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 88 88"><rect width="88" height="88" fill="#eef3ee"/>${body}</svg>`)}`

const kit = wrap(
  '<rect x="16" y="30" width="56" height="38" rx="6" fill="#2f6f5e"/>' +
    '<rect x="34" y="22" width="20" height="12" rx="3" fill="none" stroke="#2f6f5e" stroke-width="4"/>' +
    '<rect x="39" y="38" width="10" height="22" rx="2" fill="#fff"/>' +
    '<rect x="33" y="44" width="22" height="10" rx="2" fill="#fff"/>',
)

const trim = wrap(
  '<circle cx="30" cy="62" r="10" fill="none" stroke="#b5532f" stroke-width="5"/>' +
    '<circle cx="56" cy="62" r="10" fill="none" stroke="#b5532f" stroke-width="5"/>' +
    '<path d="M34 54 L60 20 M52 54 L28 20" stroke="#4a4f55" stroke-width="5" stroke-linecap="round"/>' +
    '<circle cx="44" cy="40" r="3" fill="#fff"/>',
)

export const visitArt = { kit, trim }
