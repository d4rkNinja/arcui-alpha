/** Cover art for the sample episodes: three abstract compositions, no remote images. Colors are literal because this is artwork. */
const uri = (body: string) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300" viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice">${body}</svg>`)}`

/** Contour lines rising from a low sun. */
const ridges = () => {
  const lines = Array.from({ length: 11 }, (_, i) => {
    const y = 120 + i * 18
    const lift = 86 - i * 5
    return `<path d="M-10 ${y}C70 ${y} 110 ${y - lift} 190 ${y - lift * 0.7}S320 ${y + 14} 410 ${y - 24}V320H-10Z" fill="hsl(${170 + i * 2} ${46 - i}% ${44 - i * 3}%)" stroke="#bfe3d6" stroke-opacity=".35" stroke-width="1.5"/>`
  }).join('')
  return `<rect width="400" height="300" fill="#f1e6d2"/><circle cx="292" cy="86" r="44" fill="#e8874a"/>${lines}`
}

/** Offset rounded bars, like a stack of releases. */
const stacks = () => {
  const bars = Array.from({ length: 9 }, (_, i) => {
    const x = 24 + i * 40
    const h = 70 + ((i * 67) % 150)
    return `<rect x="${x}" y="${270 - h}" width="30" height="${h + 40}" rx="15" fill="${['#f4b942', '#ee7b52', '#d9546b'][i % 3]}"/><circle cx="${x + 15}" cy="${248 - h}" r="11" fill="#f7efe4"/>`
  }).join('')
  return `<rect width="400" height="300" fill="#2b2440"/>${bars}`
}

/** Nested arcs from a corner. */
const arcs = () => {
  const rings = Array.from({ length: 9 }, (_, i) => `<circle cx="70" cy="300" r="${360 - i * 40}" fill="${i % 2 ? '#e7eef7' : ['#2f5d8c', '#4479a8', '#6b9bc3', '#96bbd7', '#c2d9ea'][i / 2]}"/>`).join('')
  return `<rect width="400" height="300" fill="#1f3d63"/>${rings}<circle cx="318" cy="70" r="26" fill="#f4b942"/>`
}

export const nowPlayingArt = {
  ridges: uri(ridges()),
  stacks: uri(stacks()),
  arcs: uri(arcs()),
}
