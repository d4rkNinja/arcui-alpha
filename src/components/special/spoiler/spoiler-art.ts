/** Hand drawn scene for the sample chat: a rooftop terrace at dusk with string lights and a long table. */

const towers = [[0, 96, 54], [60, 70, 42], [108, 108, 62], [330, 84, 46], [382, 112, 40], [428, 62, 52]]
  .map(([x, y, w]) => `<rect x="${x}" y="${y}" width="${w}" height="${190 - y}" fill="#3a3550"/>${Array.from({ length: 6 }, (_, i) => `<rect x="${x + 8 + (i % 2) * 16}" y="${y + 10 + Math.floor(i / 2) * 18}" width="7" height="9" fill="#f4c77b" opacity="${i % 3 ? 0.75 : 0.35}"/>`).join('')}`)
  .join('')

const lights = Array.from({ length: 17 }, (_, i) => {
  const x = 12 + i * 28.5
  const y = 30 + Math.sin((i / 16) * Math.PI * 2) ** 2 * 22
  return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4" fill="#ffe0a3"/>`
}).join('')

const chairs = [120, 180, 240, 300, 360]
  .map((x) => `<path d="M${x - 14} 214v-40a14 14 0 0 1 28 0v40" fill="none" stroke="#221c30" stroke-width="6"/>`)
  .join('')

const scene = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 270">
<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4b4a78"/><stop offset="0.6" stop-color="#c97a6d"/><stop offset="1" stop-color="#f0b27a"/></linearGradient></defs>
<rect width="480" height="270" fill="url(#sky)"/>
${towers}
<rect y="188" width="480" height="82" fill="#7a5848"/>
<path d="M0 206h480M0 228h480M0 252h480" stroke="#634537" stroke-width="2"/>
<path d="M0 30Q120 66 240 30T480 30" fill="none" stroke="#2b2438" stroke-width="1.5"/>
${lights}
${chairs}
<rect x="90" y="196" width="300" height="12" rx="4" fill="#e8d9c4"/>
<path d="M110 208v36M370 208v36" stroke="#e8d9c4" stroke-width="7"/>
<circle cx="150" cy="190" r="6" fill="#8fb58a"/><circle cx="240" cy="188" r="8" fill="#e8907a"/><circle cx="326" cy="190" r="6" fill="#8fb58a"/>
</svg>`

/** The sample chat photo as an image source. */
export const ROOFTOP_PHOTO = `data:image/svg+xml,${encodeURIComponent(scene)}`
