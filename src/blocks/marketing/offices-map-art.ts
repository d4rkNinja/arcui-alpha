/** Flat city scenes for the sample offices, as SVG data URIs. Colour literals live here on purpose. */
export type CityArt = 'bridge' | 'needle' | 'tram' | 'clock' | 'gables' | 'acacia' | 'towers' | 'dome'

type Tone = { sky: string; glow: string; far: string; near: string; sun: string }

const tones: Record<CityArt, Tone> = {
  bridge: { sky: '#7fa8c9', glow: '#f3d3b4', far: '#8d6b74', near: '#b4432f', sun: '#ffe2a8' },
  needle: { sky: '#54618f', glow: '#e0a9a4', far: '#3d4470', near: '#232949', sun: '#ffd9b0' },
  tram: { sky: '#86bdd6', glow: '#f7e6c4', far: '#c96f4e', near: '#e8b23c', sun: '#fff1c4' },
  clock: { sky: '#8f9db4', glow: '#e9ddd0', far: '#6c6a78', near: '#4a4046', sun: '#f6ead2' },
  gables: { sky: '#6f9fb8', glow: '#dbe9e4', far: '#a3502f', near: '#2f5f63', sun: '#f4f1de' },
  acacia: { sky: '#d9885f', glow: '#f6d58e', far: '#8a5347', near: '#38291f', sun: '#fff0b8' },
  towers: { sky: '#4f9c94', glow: '#d6ebc9', far: '#35706b', near: '#173f3c', sun: '#f7f6c9' },
  dome: { sky: '#7b7fc0', glow: '#f0c2b2', far: '#66609a', near: '#35305c', sun: '#ffe6c2' },
}

const block = (x: number, y: number, w: number, fill: string) => `<rect x="${x}" y="${y}" width="${w}" height="${200 - y}" fill="${fill}"/>`

const scenes: Record<CityArt, (t: Tone) => string> = {
  bridge: (t) =>
    `<path d="M0 138 Q50 112 100 134 T200 128 V200 H0Z" fill="${t.far}"/><rect y="164" width="200" height="36" fill="#3f6d8c"/>` +
    block(52, 58, 10, t.near) + block(138, 58, 10, t.near) +
    `<path d="M0 132 Q30 124 57 62 Q100 178 143 62 Q170 124 200 132" fill="none" stroke="${t.near}" stroke-width="4"/><rect y="146" width="200" height="9" fill="${t.near}"/>`,
  needle: (t) =>
    [[8, 128, 26], [38, 108, 22], [64, 140, 30], [128, 118, 24], [156, 100, 20], [180, 136, 20]].map(([x, y, w]) => block(x, y, w, t.far)).join('') +
    `<path d="M100 22 L103 70 L97 70Z" fill="${t.near}"/><ellipse cx="100" cy="76" rx="17" ry="9" fill="${t.near}"/><path d="M95 82 L105 82 L112 200 L88 200Z" fill="${t.near}"/>` +
    block(0, 176, 200, t.near),
  tram: (t) =>
    `<path d="M0 116 Q70 76 130 104 T200 96 V200 H0Z" fill="${t.far}"/>` +
    [[20, 108], [50, 94], [82, 100], [150, 108], [176, 102]].map(([x, y]) => `<rect x="${x}" y="${y}" width="16" height="22" fill="#f6ead6"/><path d="M${x - 2} ${y}l10-10 10 10Z" fill="#9c3f2c"/>`).join('') +
    `<path d="M0 176 L200 152 V200 H0Z" fill="#6d5a50"/><rect x="58" y="118" width="84" height="48" rx="10" fill="${t.near}"/><rect x="66" y="126" width="68" height="18" rx="3" fill="#4b3a2a"/><circle cx="80" cy="168" r="8" fill="#2c2420"/><circle cx="120" cy="164" r="8" fill="#2c2420"/>`,
  clock: (t) =>
    [[6, 132, 40], [50, 148, 34], [142, 140, 24], [168, 126, 32]].map(([x, y, w]) => block(x, y, w, t.far)).join('') +
    block(88, 62, 30, t.near) + `<path d="M84 62 L103 26 L122 62Z" fill="${t.near}"/><circle cx="103" cy="84" r="11" fill="${t.sun}"/><path d="M103 84 V77 M103 84 H109" stroke="${t.near}" stroke-width="2"/>` +
    block(0, 172, 200, t.near),
  gables: (t) =>
    [[8, 98, '#c9663d'], [46, 82, '#d9a441'], [84, 104, t.far], [122, 88, '#b8473c'], [160, 100, '#cf8a4a']].map(([x, y, fill]) => `<path d="M${x} 164 V${y} l16-22 16 22 V164Z" fill="${fill}"/>` + [0, 1, 2].map((r) => `<rect x="${Number(x) + 7}" y="${Number(y) + 8 + r * 18}" width="6" height="9" fill="#fbf3e2"/><rect x="${Number(x) + 19}" y="${Number(y) + 8 + r * 18}" width="6" height="9" fill="#fbf3e2"/>`).join('')).join('') +
    block(0, 164, 200, t.near),
  acacia: (t) =>
    [[118, 108, 20], [142, 86, 18], [164, 118, 24]].map(([x, y, w]) => block(x, y, w, t.far)).join('') +
    `<path d="M0 160 Q60 146 120 162 T200 156 V200 H0Z" fill="${t.near}"/><path d="M62 164 L66 112 L44 92 M66 112 L90 90 M65 128 L66 96" stroke="${t.near}" stroke-width="6" fill="none"/><ellipse cx="46" cy="86" rx="32" ry="11" fill="${t.near}"/><ellipse cx="86" cy="80" rx="36" ry="12" fill="${t.near}"/>`,
  towers: (t) =>
    [[60, 80, 30], [96, 56, 28], [130, 96, 34]].map(([x, y, w]) => block(x, y, w, t.far) + Array.from({ length: 7 }, (_, i) => `<rect x="${x + 5}" y="${y + 8 + i * 13}" width="${w - 10}" height="4" fill="${t.glow}" opacity=".55"/>`).join('')).join('') +
    `<path d="M32 190 Q40 140 36 112" stroke="${t.near}" stroke-width="6" fill="none"/>` + [-70, -30, 10, 50, 100, 150, 200].map((a) => `<ellipse cx="54" cy="110" rx="22" ry="5" fill="${t.near}" transform="rotate(${a} 36 110)"/>`).join('') +
    block(0, 174, 200, t.near),
  dome: (t) =>
    [[4, 122, 24], [160, 84, 18], [182, 112, 18]].map(([x, y, w]) => block(x, y, w, t.far)).join('') +
    block(44, 122, 100, '#d9a35b') + block(52, 96, 34, '#d9a35b') + `<path d="M50 96 a19 19 0 0 1 38 0Z" fill="${t.near}"/><rect x="67" y="66" width="4" height="12" fill="${t.near}"/><circle cx="69" cy="112" r="7" fill="${t.sun}"/>` +
    [0, 1, 2, 3].map((i) => `<path d="M${96 + i * 12} 160 v-20 a4 4 0 0 1 8 0 v20Z" fill="${t.near}"/>`).join('') +
    block(0, 166, 200, t.near),
}

/** A square scene that crops well to landscape. */
export function cityArt(kind: CityArt): string {
  const t = tones[kind]
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" preserveAspectRatio="xMidYMid slice">` +
    `<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${t.sky}"/><stop offset="1" stop-color="${t.glow}"/></linearGradient></defs>` +
    `<rect width="200" height="200" fill="url(#s)"/><circle cx="152" cy="54" r="17" fill="${t.sun}"/>` +
    scenes[kind](t) +
    `</svg>`
  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}
