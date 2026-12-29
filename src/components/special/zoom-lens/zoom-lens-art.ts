/** A drawn office floor plan with small printed labels, so the lens has fine detail to enlarge. Colours are literals because they are artwork. */
const text = (x: number, y: number, value: string, size = 8, fill = '#2c3440', anchor = 'middle', weight = 400) =>
  `<text x="${x}" y="${y}" font-family="sans-serif" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}">${value}</text>`

const room = (x: number, y: number, w: number, h: number, fill: string, name: string, note: string) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" stroke="#39424f" stroke-width="2.5"/>` +
  text(x + w / 2, y + 16, name, 9, '#1f2630', 'middle', 600) + text(x + w / 2, y + 27, note, 6.5, '#5b6573')

/** A table with chairs around its long sides. */
const table = (x: number, y: number, w: number, seats: number) =>
  `<rect x="${x}" y="${y}" width="${w}" height="22" rx="11" fill="#d9b98e" stroke="#9c7d52"/>` +
  Array.from({ length: seats }, (_, i) => {
    const cx = x + ((i + 0.5) * w) / seats
    return `<circle cx="${cx}" cy="${y - 7}" r="4.5" fill="#7d8a9b"/><circle cx="${cx}" cy="${y + 29}" r="4.5" fill="#7d8a9b"/>`
  }).join('')

/** Back to back desks, each with a screen, a chair and its number. */
const desks = (x: number, y: number, first: number) =>
  Array.from({ length: 8 }, (_, i) => {
    const column = i % 4, row = Math.floor(i / 4)
    const dx = x + column * 34, dy = y + row * 24
    return `<rect x="${dx}" y="${dy}" width="32" height="22" rx="1.5" fill="#f1e3c8" stroke="#b4966a" stroke-width=".8"/>` +
      `<rect x="${dx + 8}" y="${row ? dy + 2 : dy + 17}" width="16" height="2.5" fill="#39424f"/>` +
      `<circle cx="${dx + 16}" cy="${row ? dy + 29 : dy - 7}" r="5" fill="#4f8f7f"/>` +
      text(dx + 16, dy + 13.5, String(first + i), 6, '#4a3d28')
  }).join('')

const plant = (x: number, y: number) =>
  `<circle cx="${x}" cy="${y}" r="8" fill="#7fae7a"/><circle cx="${x - 2}" cy="${y - 2}" r="4" fill="#9cc595"/><circle cx="${x}" cy="${y}" r="2" fill="#5d8a58"/>`

const door = (x: number, y: number) =>
  `<path d="M${x} ${y}h22" stroke="#fbfaf7" stroke-width="4"/><path d="M${x} ${y}v-20a20 20 0 0 1 20 20" fill="none" stroke="#8b94a1" stroke-width=".8"/>`

const body =
  '<rect width="600" height="400" fill="#fbfaf7"/>' +
  '<rect x="14" y="14" width="572" height="356" fill="#f4f2ec" stroke="#2c3440" stroke-width="5"/>' +
  room(20, 20, 160, 108, '#e3eef5', 'Meeting 3A', '8 seats · screen · 24 m²') + table(48, 68, 104, 4) +
  room(184, 20, 100, 108, '#e3eef5', 'Meeting 3B', '4 seats · 12 m²') + table(207, 68, 54, 2) +
  room(288, 20, 80, 52, '#efe7f3', 'Phone 1', 'Single') + room(288, 76, 80, 52, '#efe7f3', 'Phone 2', 'Single') +
  room(372, 20, 208, 108, '#f7ead9', 'Kitchen', 'Coffee, water, two fridges') +
  '<rect x="384" y="56" width="120" height="14" fill="#c9ced6" stroke="#8b94a1"/>' +
  [392, 408, 424].map((x) => `<circle cx="${x}" cy="63" r="4" fill="#39424f"/>`).join('') +
  '<circle cx="420" cy="100" r="15" fill="#d9b98e"/><circle cx="500" cy="100" r="15" fill="#d9b98e"/>' + plant(560, 110) +
  door(90, 128) + door(216, 128) + door(318, 128) + door(440, 128) +
  text(96, 160, 'DESIGN', 7, '#6b7482') + desks(30, 182, 301) +
  text(250, 160, 'PRODUCT', 7, '#6b7482') + desks(184, 182, 309) +
  text(404, 160, 'PLATFORM', 7, '#6b7482') + desks(338, 182, 317) +
  desks(30, 272, 325) + desks(184, 272, 333) +
  room(338, 262, 140, 102, '#e6efe2', 'Library', 'Quiet area') +
  Array.from({ length: 16 }, (_, i) => `<rect x="${348 + i * 7.6}" y="${342 - (i % 3)}" width="5.5" height="${16 + (i % 3)}" fill="${['#c96f5a', '#5a7fa8', '#d9a441', '#6a9a78'][i % 4]}"/>`).join('') +
  '<rect x="372" y="300" width="72" height="22" rx="8" fill="#9fb5a2"/>' +
  room(482, 160, 98, 100, '#efeae0', 'Lockers', '40 units') +
  Array.from({ length: 10 }, (_, i) => `<rect x="${490 + (i % 5) * 16.5}" y="${200 + Math.floor(i / 5) * 24}" width="14" height="20" fill="#cfd5dd" stroke="#8b94a1" stroke-width=".8"/>` + text(497 + (i % 5) * 16.5, 212 + Math.floor(i / 5) * 24, String(i + 1), 5)).join('') +
  room(482, 264, 98, 100, '#f5e4e1', 'Print', 'Printer and supplies') +
  '<rect x="506" y="308" width="50" height="30" rx="3" fill="#39424f"/><rect x="514" y="300" width="34" height="10" fill="#fff" stroke="#8b94a1"/>' +
  plant(166, 160) + plant(320, 160) + plant(320, 350) + plant(28, 354) + plant(470, 150) +
  text(20, 388, 'Level 3 · Harbor House · drawing A-103, revision 4', 7, '#6b7482', 'start') +
  '<path d="M500 384h60M500 380v8M530 381v6M560 380v8" stroke="#2c3440" stroke-width="1"/>' + text(530, 395, '0      5      10 m', 6, '#6b7482') +
  '<path d="M578 394l5-16 5 16-5-4z" fill="#2c3440"/>' + text(583, 376, 'N', 6)

export const floorPlan = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="1800" height="1200" viewBox="0 0 600 400">${body}</svg>`)}`
