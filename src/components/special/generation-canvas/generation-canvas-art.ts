/**
 * Drawn sample pictures for the simulated image studio, as SVG data URIs, so the samples need no remote images. The first four
 * are variations of one brief (a red sailboat); the last two answer other prompts. Colors are literals because this is artwork.
 */
const uri = (body: string) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="640" height="640" viewBox="0 0 640 640" preserveAspectRatio="xMidYMid slice">${body}</svg>`)}`

const gradient = (id: string, stops: string[]) =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${stops.map((color, i) => `<stop offset="${(i / (stops.length - 1)).toFixed(2)}" stop-color="${color}"/>`).join('')}</linearGradient>`

/** Short light strokes on water, laid out by a fixed sequence so every render matches. */
const glints = (from: number, color: string) =>
  Array.from({ length: 70 }, (_, i) => {
    const y = from + 6 + ((i * 47) % (640 - from - 12))
    const x = (i * 131) % 660
    const w = 10 + ((i * 29) % 46) + (y - from) / 8
    return `<path d="M${x - 20} ${y}h${Math.round(w)}" stroke="${color}" stroke-opacity="${(0.12 + ((i * 7) % 10) / 40).toFixed(2)}" stroke-width="${(1.5 + (y - from) / 140).toFixed(1)}" stroke-linecap="round"/>`
  }).join('')

type Boat = { sky: string[]; sea: string[]; sun: [number, number, number, string]; horizon: number; x: number; y: number; scale: number; lean: number; hills: string; clouds: string }

const boat = ({ sky, sea, sun, horizon, x, y, scale, lean, hills, clouds }: Boat) =>
  uri(
    `<defs>${gradient('k', sky)}${gradient('s', sea)}</defs><rect width="640" height="${horizon}" fill="url(#k)"/>` +
      `<circle cx="${sun[0]}" cy="${sun[1]}" r="${sun[2] * 2.4}" fill="${sun[3]}" opacity=".2"/><circle cx="${sun[0]}" cy="${sun[1]}" r="${sun[2]}" fill="${sun[3]}"/>` +
      `<g fill="${clouds}" opacity=".55"><path d="M40 ${horizon - 190}c30-34 84-30 100-4 26-18 64-4 66 20H20c2-10 8-15 20-16z"/><path d="M420 ${horizon - 250}c22-30 70-28 86-2 30-12 62 4 62 22H398c2-14 10-20 22-20z"/></g>` +
      `<path d="M0 ${horizon}V${horizon - 34}C60 ${horizon - 58} 100 ${horizon - 20} 170 ${horizon - 30}S260 ${horizon} 300 ${horizon}zM640 ${horizon}v-52c-50 6-70 34-130 30s-90 22-130 22z" fill="${hills}"/>` +
      `<rect y="${horizon}" width="640" height="${640 - horizon}" fill="url(#s)"/>${glints(horizon, '#fff')}` +
      `<g transform="translate(${x} ${y}) scale(${scale}) rotate(${lean})">` +
      `<path d="M-6-270C-90-190-138-92-150-14H-6z" fill="#c8362b"/><path d="M-6-270C-60-180-84-92-86-14H-6z" fill="#a9271f"/>` +
      `<path d="M10-240C84-170 120-90 128-22 80-34 40-30 10-20z" fill="#e2483a"/>` +
      `<path d="M0-284V6" stroke="#4a2f22" stroke-width="7" stroke-linecap="round"/><path d="M-152-4H4" stroke="#4a2f22" stroke-width="5" stroke-linecap="round"/>` +
      `<path d="M-178 4H158C136 40 100 52 56 54H-100C-138 50-164 32-178 4z" fill="#7d1d18"/><path d="M-178 4H158l-10 14H-170z" fill="#e8d9bd"/>` +
      `<path d="M-214 56c60-16 120 8 180 2s130-22 214-2" fill="none" stroke="#fff" stroke-opacity=".8" stroke-width="7" stroke-linecap="round"/></g>`,
  )

const lake = uri(
  `<defs>${gradient('k', ['#3d5a8a', '#b98fb0', '#f6c39a'])}</defs><rect width="640" height="420" fill="url(#k)"/>` +
    `<path d="M-20 420 150 150l80 110 90-160 120 190 70-80 150 210z" fill="#4c4a72"/><path d="M320 100l38 62-24-10-16 18-20-20-20 10zM150 150l30 42-22-6-14 14-16-14z" fill="#f4eef6"/>` +
    `<path d="M-20 420 90 300l90 70 110-90 100 100 130-80 140 120z" fill="#232d46"/><rect y="420" width="640" height="220" fill="#2b3d61"/>${glints(420, '#f6c39a')}`,
)

const dunes = uri(
  `<defs>${gradient('k', ['#8fc3df', '#f7e3bd'])}</defs><rect width="640" height="640" fill="url(#k)"/><circle cx="470" cy="160" r="54" fill="#fff6dc"/>` +
    `<path d="M0 380C140 300 250 330 360 390s200 20 280-30v280H0z" fill="#e2a45e"/><path d="M0 470c120-70 240-40 340 20s190 40 300-30v180H0z" fill="#c67c42"/>` +
    `<path d="M0 560c180-90 330-20 420 30 70 36 150 20 220-6v56H0z" fill="#8f4f2e"/>`,
)

export const sampleArt: string[] = [
  boat({ sky: ['#29508a', '#e79a78', '#fbd9a0'], sea: ['#2f5d86', '#0d2a4a'], sun: [468, 300, 40, '#ffe6b0'], horizon: 380, x: 318, y: 470, scale: 1, lean: -4, hills: '#4a4468', clouds: '#ffd9c2' }),
  boat({ sky: ['#4f9bd6', '#b7dcef', '#e9f4f2'], sea: ['#1d6f93', '#08324f'], sun: [150, 130, 34, '#fffdf0'], horizon: 350, x: 368, y: 468, scale: 1.12, lean: 5, hills: '#4f7a6e', clouds: '#ffffff' }),
  boat({ sky: ['#1b2344', '#54457a', '#e8836f'], sea: ['#3a3560', '#0b0f26'], sun: [196, 372, 52, '#ffb27d'], horizon: 420, x: 340, y: 488, scale: 0.86, lean: -2, hills: '#1d1b38', clouds: '#b46f8f' }),
  boat({ sky: ['#7d94a8', '#c4ced4', '#ece7da'], sea: ['#4d6b78', '#1c333f'], sun: [480, 140, 28, '#ffffff'], horizon: 320, x: 290, y: 462, scale: 1.24, lean: -9, hills: '#5c6e74', clouds: '#f4f6f7' }),
  lake,
  dunes,
]
