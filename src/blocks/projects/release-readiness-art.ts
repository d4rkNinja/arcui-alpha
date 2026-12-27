/** Drawing of the power path on a farm site: a row of ground panels, a roadside isolator, a shed inverter and the meter box. */
const slab = (x: number) =>
  `<path d="M${x} 62 l30 -14 l8 18 l-30 14 z" fill="#27476b" stroke="#a8bdd3" stroke-width="1"/>` +
  `<path d="M${x + 10} 58 l8 18 M${x + 20} 53 l8 18" stroke="#5a7ea5" stroke-width=".8"/>` +
  `<path d="M${x + 14} 80 v8 M${x + 30} 80 v8" stroke="#6d6a5e" stroke-width="2"/>`

const svg =
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 96" width="480" height="96">` +
  `<rect width="480" height="96" fill="#edf2e6"/>` +
  `<circle cx="438" cy="22" r="11" fill="#eeb04a"/>` +
  `<path d="M0 78 C60 68 120 74 200 70 S360 66 480 74 V96 H0 z" fill="#9fb487"/>` +
  `<path d="M0 88 C80 82 160 90 260 86 S400 82 480 88 V96 H0 z" fill="#7f9a6a"/>` +
  `<g>${slab(14)}${slab(60)}${slab(106)}</g>` +
  `<path d="M60 84 C150 96 200 92 250 84" fill="none" stroke="#d1752f" stroke-width="2" stroke-dasharray="5 4"/>` +
  `<rect x="244" y="62" width="22" height="26" fill="#d9d4c4" stroke="#6d6a5e" stroke-width="2"/>` +
  `<path d="M250 70h10M250 76h10" stroke="#6d6a5e" stroke-width="2"/>` +
  `<path d="M266 80 C290 80 296 76 316 76" fill="none" stroke="#d1752f" stroke-width="2" stroke-dasharray="5 4"/>` +
  `<path d="M316 90 V52 L346 36 L376 52 V90 z" fill="#c9bfa6" stroke="#6d6a5e" stroke-width="2"/>` +
  `<rect x="338" y="62" width="16" height="28" fill="#6d5a48"/>` +
  `<rect x="324" y="58" width="9" height="9" fill="#e6eef5" stroke="#6d6a5e" stroke-width="1.5"/>` +
  `<rect x="358" y="58" width="9" height="9" fill="#e6eef5" stroke="#6d6a5e" stroke-width="1.5"/>` +
  `<path d="M376 82 C396 82 404 78 420 78" fill="none" stroke="#d1752f" stroke-width="2" stroke-dasharray="5 4"/>` +
  `<rect x="420" y="60" width="26" height="28" fill="#f1ede0" stroke="#6d6a5e" stroke-width="2"/>` +
  `<circle cx="433" cy="73" r="7" fill="#fff" stroke="#6d6a5e" stroke-width="1.5"/>` +
  `<path d="M433 73 l3 -4" stroke="#b5432f" stroke-width="1.5"/>` +
  `</svg>`

/** Image source for the power path drawing. */
export const powerPathArt = `data:image/svg+xml,${encodeURIComponent(svg)}`
