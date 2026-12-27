/** Cover art for the seed library talks: three small square drawings, no remote images. Colors are literal because this is artwork. */
const uri = (body: string) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 400 400" preserveAspectRatio="xMidYMid slice">${body}</svg>`)}`

const pods = () => {
  const paths = ['M70 340C118 256 150 170 118 64', 'M166 346C232 276 254 184 232 52', 'M258 348C316 292 340 222 332 116']
  const draw = (stroke: string, width: number) => paths.map((d) => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round"/>`).join('')
  const beans = [[96, 372, -20], [150, 380, 14], [214, 374, -8], [276, 380, 24], [336, 370, -14]]
    .map(([x, y, r]) => `<ellipse cx="${x}" cy="${y}" rx="17" ry="10" transform="rotate(${r} ${x} ${y})" fill="#7b4a2c"/><ellipse cx="${x - 3}" cy="${y - 3}" rx="6" ry="2.5" transform="rotate(${r} ${x} ${y})" fill="#a56d46"/>`)
    .join('')
  return `<rect width="400" height="400" fill="#efe3c8"/>${draw('#365f33', 34)}${draw('#6ea45c', 22)}${draw('#9cc986', 6)}${beans}`
}

const squash = () => {
  const seeds = Array.from({ length: 9 }, (_, i) => {
    const a = (i / 9) * Math.PI * 2
    const x = 300 + Math.cos(a) * 30
    const y = 118 + Math.sin(a) * 30
    return `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="9" ry="4.5" transform="rotate(${Math.round((a * 180) / Math.PI + 90)} ${x.toFixed(1)} ${y.toFixed(1)})" fill="#fff4d6"/>`
  }).join('')
  return (
    '<rect width="400" height="400" fill="#cfe3db"/>' +
    '<ellipse cx="170" cy="250" rx="140" ry="108" fill="#d98429"/>' +
    '<g fill="none" stroke="#b36a1c" stroke-width="7" stroke-linecap="round"><path d="M170 144C122 190 122 308 170 356"/><path d="M170 144C218 190 218 308 170 356"/><path d="M170 144C80 186 70 300 124 342"/><path d="M170 144C260 186 270 300 216 342"/></g>' +
    '<path d="M162 146c-6-26 2-44 20-54 4 20-2 38-20 54z" fill="#566a2a"/>' +
    '<circle cx="300" cy="118" r="62" fill="#e9b64e"/><circle cx="300" cy="118" r="46" fill="#f3d27e"/>' +
    seeds
  )
}

const sunflower = () => {
  const petals = Array.from({ length: 18 }, (_, i) => `<ellipse cx="200" cy="96" rx="22" ry="52" transform="rotate(${i * 20} 200 200)" fill="${i % 2 ? '#f0b323' : '#f7c948'}"/>`).join('')
  const dots = Array.from({ length: 60 }, (_, i) => {
    const r = 6 + Math.sqrt(i) * 7.6
    const a = i * 2.39996
    return `<circle cx="${(200 + Math.cos(a) * r).toFixed(1)}" cy="${(200 + Math.sin(a) * r).toFixed(1)}" r="3.4" fill="#8a5a33"/>`
  }).join('')
  return `<rect width="400" height="400" fill="#d9e7cf"/>${petals}<circle cx="200" cy="200" r="64" fill="#4a2d1a"/>${dots}`
}

export const nowPlayingArt = {
  beans: uri(pods()),
  squash: uri(squash()),
  sunflower: uri(sunflower()),
}
