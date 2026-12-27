/** Original drawing for the tea importer order summary: a round tin of loose leaf tea. */

const encode = (svg: string) => `data:image/svg+xml,${encodeURIComponent(svg)}`

/** A round tea tin with a paper label and a sprig of leaves, shown beside the product. */
export const teaTinArt = encode(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">' +
    '<rect x="14" y="10" width="36" height="8" rx="3" fill="#8a5a2b"/>' +
    '<rect x="12" y="17" width="40" height="38" rx="5" fill="#2f5d46"/>' +
    '<rect x="12" y="17" width="40" height="5" fill="#244a37"/>' +
    '<rect x="18" y="28" width="28" height="18" rx="2" fill="#f4ead2"/>' +
    '<path d="M32 43c-1-5 1-9 6-11-1 5-2 9-6 11zM32 43c-4-1-7-4-7-8 4 0 7 3 7 8z" fill="#4f8a62"/>' +
    '<path d="M32 43v-6" stroke="#244a37" stroke-width="1.2" stroke-linecap="round"/>' +
    '</svg>',
)
