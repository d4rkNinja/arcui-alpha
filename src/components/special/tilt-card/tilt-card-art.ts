const uri = (svg: string) => `data:image/svg+xml,${encodeURIComponent(svg)}`

function beds(): string {
  const out: string[] = []
  const blocks: Array<[number, number, number, number]> = [[12, 8, 56, 34], [76, 8, 44, 34], [128, 8, 60, 34], [12, 68, 40, 34], [60, 68, 60, 34]]
  blocks.forEach(([x, y, w, h], b) => {
    out.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2" fill="#8a6a46"/>`)
    for (let r = 0; r < 4; r += 1) {
      const ry = y + 6 + r * 8
      const tone = (b + r) % 3 === 0 ? '#5f8f45' : (b + r) % 3 === 1 ? '#7aa653' : '#c5503a'
      for (let c = 0; c < Math.floor(w / 8); c += 1) out.push(`<circle cx="${x + 6 + c * 8}" cy="${ry}" r="2.4" fill="${tone}"/>`)
    }
  })
  return out.join('')
}

/** A top-down drawing of five vegetable beds, a shed and a water butt on one plot. */
export const plotMap = uri(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 110" preserveAspectRatio="xMidYMid slice">` +
    `<rect width="200" height="110" fill="#dbe6c6"/>` +
    `<rect x="0" y="48" width="200" height="14" fill="#cdbb95"/>` +
    `<rect x="124" y="64" width="24" height="18" fill="#a5523a"/><rect x="124" y="64" width="24" height="5" fill="#7d3b29"/>` +
    `<circle cx="162" cy="88" r="9" fill="#5f8fa8"/><circle cx="162" cy="88" r="5" fill="#8db3c6"/>` +
    beds() +
    `</svg>`,
)

/** Alpha mask of scattered dots. Only its shape is used, so the colour does not matter. */
export const GLITTER_MASK =
  'url("' +
  uri(
    `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48"><circle cx="6" cy="9" r="1" fill="black"/><circle cx="30" cy="5" r=".8" fill="black"/><circle cx="19" cy="24" r="1.1" fill="black"/><circle cx="41" cy="28" r=".9" fill="black"/><circle cx="10" cy="41" r=".8" fill="black"/><circle cx="33" cy="43" r="1" fill="black"/></svg>`,
  ) +
  '")'
