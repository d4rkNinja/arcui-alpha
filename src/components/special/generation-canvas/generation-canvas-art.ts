/** Hand drawn sample map sheets for the proofing studio, as SVG data URIs, so the samples need no remote images. */
const uri = (body: string) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480" viewBox="0 0 640 480" preserveAspectRatio="xMidYMid slice">${body}</svg>`)}`

const graticule = (stroke: string) =>
  `<g stroke="${stroke}" stroke-width="1" opacity=".5">${[80, 160, 240, 320, 400, 480, 560].map((x) => `<path d="M${x} 0V480"/>`).join('')}${[80, 160, 240, 320, 400].map((y) => `<path d="M0 ${y}H640"/>`).join('')}</g>`

const rose = (x: number, y: number, r: number) =>
  `<g transform="translate(${x} ${y}) scale(${r / 60})"><circle r="52" fill="#f6efdc" stroke="#1f3b4d" stroke-width="3"/><path d="M0-60 10-10 60 0 10 10 0 60-10 10-60 0-10-10z" fill="#b3412e" stroke="#1f3b4d" stroke-width="2"/><path d="M0-60 0 0-10-10z" fill="#1f3b4d"/></g>`

/** A harbour chart: sea, a headland, an island ringed by depth contours, a compass rose. */
const harbour = uri(
  `<rect width="640" height="480" fill="#d3e6ec"/>${graticule('#8fb2bf')}` +
    `<g fill="none" stroke="#7fa8b8" stroke-width="2"><ellipse cx="480" cy="190" rx="86" ry="58"/><ellipse cx="480" cy="190" rx="120" ry="84"/><ellipse cx="480" cy="190" rx="160" ry="112"/></g>` +
    `<path d="M0 300C90 270 150 330 230 350S330 420 300 480H0z" fill="#eadfc2" stroke="#7a6a4a" stroke-width="3"/>` +
    `<path d="M430 150c30-30 90-20 100 20s-20 70-70 70-50-30-30-90z" fill="#eadfc2" stroke="#7a6a4a" stroke-width="3"/>` +
    `<g fill="#1f3b4d">${[[300, 120], [350, 260], [250, 230], [560, 340], [410, 400], [180, 190], [600, 110], [520, 430]].map(([cx, cy]) => `<circle cx="${cx}" cy="${cy}" r="4"/>`).join('')}</g>` +
    rose(120, 120, 52),
)

/** A trail map: contour lines, a stream, a wooded patch and a dashed route. */
const trail = uri(
  `<rect width="640" height="480" fill="#efe8d2"/>` +
    `<path d="M380 80c80-30 170 20 180 100s-60 150-150 140-130-60-120-130 20-90 90-110z" fill="#d3e2b8"/>` +
    `<g fill="none" stroke="#b5814e" stroke-width="2.5"><path d="M120 330c10-80 90-130 160-110s90 90 40 140-190 70-200-30z"/><path d="M155 320c10-55 70-90 115-75s60 65 28 100-125 48-143-25z"/><path d="M190 312c8-30 45-48 72-38s32 38 14 58-76 26-86-20z"/><path d="M60 120c80-60 190-50 240 10"/><path d="M40 160c90-70 210-60 280 20"/></g>` +
    `<path d="M0 420c110-70 210 0 300-50s180-60 340-10" fill="none" stroke="#5b97b5" stroke-width="7"/>` +
    `<path d="M70 440C140 380 190 360 250 300S330 230 420 190 540 120 600 60" fill="none" stroke="#b3412e" stroke-width="5" stroke-dasharray="14 10"/>` +
    `<path d="M600 60l-16 4 6 14z" fill="#b3412e"/>`,
)

/** A street plan: blocks, a river bend, a park and two avenues. */
const streets = uri(
  `<rect width="640" height="480" fill="#f1ebdd"/>` +
    `<g fill="#ddd3bd">${[0, 1, 2, 3, 4, 5].map((i) => [0, 1, 2, 3].map((j) => `<rect x="${24 + i * 104}" y="${24 + j * 114}" width="88" height="98" rx="4"/>`).join('')).join('')}</g>` +
    `<rect x="232" y="138" width="192" height="98" rx="4" fill="#cfe0b5"/>` +
    `<path d="M-20 360C120 330 160 250 300 250S470 330 660 200" fill="none" stroke="#9cc7d8" stroke-width="46" stroke-linecap="round"/>` +
    `<path d="M-20 360C120 330 160 250 300 250S470 330 660 200" fill="none" stroke="#c8e3ec" stroke-width="30" stroke-linecap="round"/>` +
    `<path d="M0 120H640M0 348H640" stroke="#fffaf0" stroke-width="12"/><path d="M216 0V480" stroke="#fffaf0" stroke-width="12"/>` +
    `<path d="M0 120H640M0 348H640M216 0V480" stroke="#e0a43c" stroke-width="2" stroke-dasharray="10 8"/>`,
)

/** A coastline sheet: a long shore with wave lines, a lighthouse and a bay. */
const coastline = uri(
  `<rect width="640" height="480" fill="#cfe3ea"/>` +
    `<path d="M0 0H640V120C560 140 520 90 440 130S330 230 250 220 120 170 0 230z" fill="#eadfc2" stroke="#7a6a4a" stroke-width="3"/>` +
    `<g fill="none" stroke="#7fa8b8" stroke-width="3" stroke-linecap="round">${[250, 300, 350, 400, 450].map((y, i) => `<path d="M${20 + i * 14} ${y}q40-24 80 0t80 0 80 0 80 0 80 0"/>`).join('')}</g>` +
    `<path d="M442 118h16l-4 -44h-8z" fill="#b3412e" stroke="#1f3b4d" stroke-width="2"/><path d="M438 118h24" stroke="#1f3b4d" stroke-width="4"/>` +
    rose(552, 392, 44),
)

/** Four sheets, in the order the sample batch shows them. */
export const SHEETS = { harbour, trail, streets, coastline }
/** Sheets that fit a harbour or shore prompt. */
export const SHORE_SHEETS = [harbour, coastline]
/** Every sheet. */
export const ALL_SHEETS = [harbour, trail, streets, coastline]
