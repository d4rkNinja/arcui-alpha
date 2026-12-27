/** Drawings for the student stories, as SVG data URIs: the places in a glass studio where each story happens. */
export type Scene = 'glory' | 'bench' | 'lehr'

const frames: Record<Scene, string> = {
  glory:
    `<rect width="240" height="160" fill="#2b1d1a"/>` +
    `<ellipse cx="120" cy="84" rx="70" ry="52" fill="#7a2f14"/>` +
    `<ellipse cx="120" cy="84" rx="52" ry="38" fill="#e8742c"/>` +
    `<ellipse cx="120" cy="84" rx="30" ry="22" fill="#ffd27a"/>` +
    `<path d="M0 118h60M180 118h60" stroke="#5a3a30" stroke-width="3"/>` +
    `<path d="M14 150L112 92" stroke="#c9c2b8" stroke-width="4" stroke-linecap="round"/>` +
    `<circle cx="116" cy="90" r="9" fill="#ffb84a" fill-opacity=".9"/>`,
  bench:
    `<rect width="240" height="160" fill="#f2e6d4"/>` +
    `<path d="M0 104h240v56H0z" fill="#9b7352"/>` +
    `<path d="M0 104h240" stroke="#6e4f36" stroke-width="3"/>` +
    `<path d="M26 120L196 66" stroke="#6a6f74" stroke-width="5" stroke-linecap="round"/>` +
    `<path d="M26 138L196 84" stroke="#6a6f74" stroke-width="5" stroke-linecap="round"/>` +
    `<path d="M206 48c10 0 18 10 18 24s-8 22-18 22-18-8-18-22 8-24 18-24z" fill="#79b8c4" fill-opacity=".7" stroke="#2d6b78" stroke-width="3"/>` +
    `<path d="M70 104v-28h26v28" fill="none" stroke="#6e4f36" stroke-width="3"/>`,
  lehr:
    `<rect width="240" height="160" fill="#dfe6e8"/>` +
    `<rect x="24" y="30" width="192" height="100" rx="6" fill="#8a949a"/>` +
    `<rect x="36" y="42" width="168" height="76" rx="3" fill="#2f3438"/>` +
    `<path d="M36 80h168" stroke="#aeb7bc" stroke-width="3"/>` +
    `<path d="M62 80c0-14 8-22 14-22s14 8 14 22z" fill="#ef9a52"/>` +
    `<path d="M112 80c0-12 6-18 12-18s12 6 12 18z" fill="#e0b24a"/>` +
    `<path d="M158 80c0-16 8-24 14-24s14 8 14 24z" fill="#d86a5a"/>` +
    `<circle cx="196" cy="22" r="5" fill="#e8742c"/>`,
}

/** A wide drawing of one studio scene. */
export function sceneArt(scene: Scene): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="160" viewBox="0 0 240 160" preserveAspectRatio="xMidYMid slice">${frames[scene]}</svg>`
  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}
