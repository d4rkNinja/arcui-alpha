/** Cover for the sample note: milestone bars on a calendar grid. Colors are literal because this is artwork. */
const grid = Array.from({ length: 9 }, (_, i) => `<path d="M${40 + i * 70} 0V360" stroke="#d8e2df" stroke-width="2"/>`).join('')
const bars = [
  [46, 70, 200, '#0f766e'],
  [186, 122, 230, '#e8874a'],
  [116, 174, 170, '#4f7fb8'],
  [326, 226, 210, '#8a6bbf'],
  [256, 278, 130, '#d9546b'],
]
  .map(([x, y, w, fill]) => `<rect x="${x}" y="${y}" width="${w}" height="30" rx="15" fill="${fill}"/><circle cx="${Number(x) + 15}" cy="${Number(y) + 15}" r="7" fill="#fff" opacity=".85"/>`)
  .join('')

export const noteArt = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice"><rect width="640" height="360" fill="#eef3f1"/>${grid}<path d="M410 30V340" stroke="#0f766e" stroke-width="3" stroke-dasharray="6 8"/>${bars}</svg>`)}`
