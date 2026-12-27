const svg = (body: string) => `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 72" preserveAspectRatio="xMidYMid slice">${body}</svg>`)}`

const buoys = (y: number) => Array.from({ length: 16 }, (_, i) => `<circle cx="${10 + i * 20}" cy="${y}" r="2.5" fill="#e9eef1"/>`).join('')

/** A race course seen from above: four lanes with buoy lines, a start gate and one crossed pair of oars, drawn for the order panel. */
export const laneArt = svg(
  '<rect width="320" height="72" fill="#c8dde3"/>' +
  '<g stroke="#9ab7c1" stroke-width="1"><path d="M0 18H320"/><path d="M0 36H320"/><path d="M0 54H320"/></g>' +
  buoys(18) + buoys(36) + buoys(54) +
  '<rect x="24" y="4" width="4" height="64" fill="#34505e"/>' +
  '<g stroke="#34505e" stroke-width="3" stroke-linecap="round">' +
  '<path d="M196 14 L252 58"/><path d="M252 14 L196 58"/></g>' +
  '<g fill="#d97c4a"><ellipse cx="196" cy="14" rx="6" ry="3.5" transform="rotate(38 196 14)"/>' +
  '<ellipse cx="252" cy="14" rx="6" ry="3.5" transform="rotate(-38 252 14)"/>' +
  '<ellipse cx="196" cy="58" rx="6" ry="3.5" transform="rotate(-38 196 58)"/>' +
  '<ellipse cx="252" cy="58" rx="6" ry="3.5" transform="rotate(38 252 58)"/></g>',
)
