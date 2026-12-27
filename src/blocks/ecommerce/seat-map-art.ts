// Artwork for seat-map: a small apple with a leaf, drawn as an inline SVG and exported as a data URI.
const apple = [
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 44 44">',
  '<rect width="44" height="44" fill="#f3efe4"/>',
  '<path d="M22 14c-3-3-11-2-11 8 0 8 5 14 9 14 1 0 1.5-.5 2-.5s1 .5 2 .5c4 0 9-6 9-14 0-10-8-11-11-8z" fill="#b4372b"/>',
  '<path d="M22 14c-.5-3 0-6 3-8" stroke="#5a3b1c" stroke-width="2" fill="none" stroke-linecap="round"/>',
  '<path d="M25 9c3-2 7-1 8 1-2 3-6 3-8-1z" fill="#4c7a34"/>',
  '<path d="M15 21c0-2 1-4 3-5" stroke="#e9a79c" stroke-width="1.6" fill="none" stroke-linecap="round"/>',
  '</svg>',
].join('')

/** The harvest supper mark shown beside the event name. */
export const supperMark = `data:image/svg+xml;utf8,${encodeURIComponent(apple)}`
