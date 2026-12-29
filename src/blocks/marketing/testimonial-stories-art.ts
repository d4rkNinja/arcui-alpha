/** Flat editorial portraits for the sample stories, as SVG data URIs. The people are invented. Colour literals live here on purpose. */
export type Scene = 'window' | 'studio' | 'evening'

interface Look {
  wall: string
  light: string
  skin: string
  shadow: string
  hair: string
  top: string
  fold: string
  /** Hair drawn behind the head. */
  back: string
  /** Hair drawn over the forehead. */
  front: string
  extra: string
}

const looks: Record<Scene, Look> = {
  window: {
    wall: '#d9bd9c', light: '#f0dcc0', skin: '#d49a75', shadow: '#bd7f5c', hair: '#3b261d', top: '#2f5d8a', fold: '#24496e',
    back: 'M108 232 C78 150 112 68 204 66 C296 64 330 150 296 236 C318 262 308 300 282 312 C270 292 256 286 244 284 L160 284 C148 292 136 298 124 314 C96 296 88 262 108 232Z',
    front: 'M132 176 C128 118 164 90 210 92 C258 94 284 128 272 186 C256 160 240 146 226 120 C206 154 172 168 132 176Z',
    extra: '<circle cx="131" cy="247" r="9" fill="none" stroke="#e3b23c" stroke-width="4"/><circle cx="270" cy="247" r="9" fill="none" stroke="#e3b23c" stroke-width="4"/><g fill="#a9684a"><circle cx="164" cy="222" r="2"/><circle cx="174" cy="227" r="1.600"/><circle cx="156" cy="229" r="1.500"/><circle cx="232" cy="222" r="2"/><circle cx="242" cy="228" r="1.600"/><circle cx="224" cy="229" r="1.500"/></g>',
  },
  studio: {
    wall: '#9fb9ad', light: '#c3d8cc', skin: '#8a5a41', shadow: '#73452f', hair: '#191412', top: '#e8e2d6', fold: '#cfc7b6',
    back: 'M128 190 C118 110 160 82 202 82 C250 82 284 110 274 190Z',
    front: 'M130 180 C122 112 160 84 204 84 C252 84 282 114 272 182 C264 150 250 134 232 130 C206 124 170 126 152 140 C140 150 134 162 130 180Z',
    extra: '<g fill="none" stroke="#2a2320" stroke-width="4"><rect x="146" y="184" width="46" height="34" rx="15"/><rect x="212" y="184" width="46" height="34" rx="15"/><path d="M192 196q10 -7 20 0M146 196l-14 -4M258 196l14 -4"/></g><path d="M160 262 C172 300 232 300 244 262 C240 290 224 298 202 298 C180 298 164 290 160 262Z" fill="#191412" opacity=".85"/>',
  },
  evening: {
    wall: '#c98f78', light: '#e4b39a', skin: '#eab893', shadow: '#d29a74', hair: '#b4532f', top: '#2e3a34', fold: '#222c27',
    back: 'M126 214 C104 134 138 86 204 84 C270 82 302 134 280 214 C286 230 282 244 270 252 L134 252 C122 244 120 230 126 214Z',
    front: 'M130 182 C126 116 164 92 210 94 C254 96 280 126 272 180 C246 172 220 150 210 122 C196 150 166 174 130 182Z',
    extra: '<circle cx="204" cy="66" r="34" fill="#b4532f"/><path d="M180 70 C192 52 218 50 232 64" fill="none" stroke="#8f3d20" stroke-width="3"/><circle cx="132" cy="246" r="5" fill="#f4efe6"/><circle cx="270" cy="246" r="5" fill="#f4efe6"/>',
  },
}

function draw(l: Look) {
  return (
    `<rect width="400" height="480" fill="${l.wall}"/>` +
    `<path d="M236 0H400V190L150 480H40Z" fill="${l.light}" opacity=".7"/><path d="M318 0h22L112 480H86Z" fill="${l.wall}" opacity=".8"/>` +
    `<path d="${l.back}" fill="${l.hair}"/>` +
    // Shoulders and collar.
    `<path d="M40 480 C48 384 98 342 168 322 L236 322 C306 342 356 384 364 480Z" fill="${l.top}"/>` +
    `<path d="M170 260 h62 v72 c-12 26 -50 26 -62 0Z" fill="${l.shadow}"/>` +
    `<path d="M168 322 L202 372 L162 396 L142 334Z M236 322 L202 372 L242 396 L262 334Z" fill="${l.fold}"/><path d="M202 372V480" stroke="${l.fold}" stroke-width="3"/>` +
    // Head and ears.
    `<ellipse cx="132" cy="214" rx="13" ry="20" fill="${l.skin}"/><ellipse cx="270" cy="214" rx="13" ry="20" fill="${l.shadow}"/>` +
    `<path d="M134 182 C134 122 164 104 202 104 C242 104 270 124 270 182 C270 250 240 300 202 300 C164 300 134 250 134 182Z" fill="${l.skin}"/>` +
    `<path d="M248 130 C270 160 274 214 254 258 C244 280 228 294 214 298 C244 262 254 190 248 130Z" fill="${l.shadow}" opacity=".45"/>` +
    // Face.
    `<path d="M152 182q18-12 36-2M216 180q18-10 36 2" fill="none" stroke="${l.hair}" stroke-width="6" stroke-linecap="round"/>` +
    `<path d="M158 202q12-10 24 0M222 202q12-10 24 0" fill="none" stroke="#2a1c16" stroke-width="4.500" stroke-linecap="round"/>` +
    `<path d="M204 206l-8 32q6 6 16 2" fill="none" stroke="${l.shadow}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<path d="M172 254q30 8 60 0q-6 26-30 26t-30-26Z" fill="#7d2f2a"/><path d="M178 256q24 6 48 0q-4 9-24 9t-24-9Z" fill="#fbf5ee"/>` +
    `<circle cx="162" cy="234" r="13" fill="#e0705c" opacity=".22"/><circle cx="242" cy="234" r="13" fill="#e0705c" opacity=".22"/>` +
    `<path d="${l.front}" fill="${l.hair}"/>` +
    l.extra
  )
}

/** A portrait that crops cleanly from tall to wide. */
export function sceneArt(scene: Scene): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 480" preserveAspectRatio="xMidYMid slice">${draw(looks[scene])}</svg>`
  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}
