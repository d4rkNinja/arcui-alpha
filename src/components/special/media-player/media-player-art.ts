/** Generated sample cover art for the now playing demo: small SVG scenes, no remote images. Colors are named SVG colors. */
const uri = (body: string) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400" viewBox="0 0 640 400" preserveAspectRatio="xMidYMid slice">${body}</svg>`)}`

const ribs = (id: string, stroke: string, gap: number) =>
  `<pattern id="${id}" width="${gap}" height="${gap}" patternUnits="userSpaceOnUse" patternTransform="rotate(-62)"><rect width="${gap}" height="${gap}" fill="none"/><path d="M0 ${gap / 2}H${gap}" stroke="${stroke}" stroke-width="${gap / 3}"/></pattern>`

const scene = (sky: string, wall: string, rib: string, shade: string) =>
  uri(
    `<defs>${ribs('r', rib, 9)}</defs><rect width="640" height="400" fill="${sky}"/>` +
      `<path d="M0 0H300C320 70 360 150 330 215C300 275 250 330 160 400H0z" fill="${wall}"/><path d="M0 0H300C320 70 360 150 330 215C300 275 250 330 160 400H0z" fill="url(#r)"/>` +
      `<path d="M640 0H400C380 60 330 130 350 190C390 230 470 230 520 260C560 285 600 330 640 400z" fill="${wall}"/><path d="M640 0H400C380 60 330 130 350 190C390 230 470 230 520 260C560 285 600 330 640 400z" fill="url(#r)"/>` +
      `<path d="M0 400V330C70 290 150 300 190 340C240 280 340 250 420 270C500 290 560 340 640 330V400z" fill="${shade}"/>`,
  )

export const nowPlayingArt = {
  undertow: scene('cornflowerblue', 'chocolate', 'saddlebrown', 'sienna'),
  lowTide: scene('lightskyblue', 'darkorange', 'chocolate', 'saddlebrown'),
  paperLanterns: scene('steelblue', 'peru', 'sienna', 'maroon'),
}
