/** Original sample artwork for the chat scene: a bank statement excerpt with two matching charges. */
const font = `font-family="Inter,'Segoe UI',Helvetica,Arial,sans-serif"`
const text = (x: number, y: number, value: string, size: number, fill = '#17201f', weight = 500, extra = '') =>
  `<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" fill="${fill}" ${font} ${extra}>${value}</text>`
const row = (y: number, date: string, name: string, amount: string, flagged = false) =>
  (flagged ? `<rect x="36" y="${y - 24}" width="408" height="40" rx="9" fill="#fdf0d8"/>` : '') +
  text(52, y, date, 14, '#71807d', 400) + text(122, y, name, 15, '#17201f', flagged ? 500 : 400) + text(428, y, amount, 15, '#17201f', 500, 'text-anchor="end"')

export const statement = `data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="600" viewBox="0 0 480 300">` +
    `<rect width="480" height="300" fill="#dfe8e6"/><rect x="20" y="20" width="440" height="300" rx="16" fill="#fff"/>` +
    text(52, 62, 'Card statement', 19) + text(428, 62, 'March', 14, '#71807d', 400, 'text-anchor="end"') +
    `<path d="M52 82H428" stroke="#e6ecea"/>` +
    row(116, 'Mar 1', 'Northwind Labs', '$1,740.00', true) +
    row(160, 'Mar 1', 'Northwind Labs', '$1,740.00', true) +
    row(204, 'Mar 2', 'City Cab', '$58.90') +
    row(248, 'Mar 3', 'Harbor Street Deli', '$86.40') +
    `</svg>`,
)}`
