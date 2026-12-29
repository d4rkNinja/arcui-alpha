/**
 * Original artwork for the visual half: a relief of contour terraces with low sun, drawn flat.
 * A picture keeps its own colours in both themes. Pass `imageSrc` to use a photograph instead.
 */
const ridge = (y: number, fill: string, d: string) => `<path fill="${fill}" d="M0 ${y}${d}V820H0z"/><path fill="none" stroke="#fff" stroke-opacity=".22" stroke-width="2" d="M0 ${y}${d}"/>`

const SCENE = [
  '<rect width="640" height="820" fill="#e7ddc7"/>',
  '<circle cx="430" cy="214" r="92" fill="#e59a55"/>',
  ridge(330, '#b9cbb7', 'C90 270 150 250 250 300S420 390 500 336s100-80 140-72'),
  ridge(410, '#8fb19f', 'C70 420 130 350 230 356S370 470 470 444s110-90 170-92'),
  ridge(480, '#5f917f', 'C100 440 190 520 290 508S440 410 520 438s90 60 120 58'),
  ridge(560, '#347261', 'C80 610 170 560 260 540S420 620 500 600s100-60 140-70'),
  ridge(650, '#1d574a', 'C110 610 180 690 300 676S470 590 560 626s60 30 80 30'),
  ridge(730, '#103c34', 'C90 764 200 700 310 726S520 786 640 716'),
].join('')

export const SPLIT_ART = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="640" height="820" viewBox="0 0 640 820" preserveAspectRatio="xMidYMid slice">${SCENE}</svg>`)}`

/** Google's own colours; a brand mark does not follow the theme. */
export const GOOGLE_PATHS = [
  /* token-ok: Google brand mark */ { fill: '#4285F4', d: 'M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z' },
  /* token-ok: Google brand mark */ { fill: '#34A853', d: 'M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z' },
  /* token-ok: Google brand mark */ { fill: '#FBBC05', d: 'M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z' },
  /* token-ok: Google brand mark */ { fill: '#EA4335', d: 'M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z' },
]

export const GITHUB_PATH = 'M12 .5C5.37.5 0 5.87 0 12.5c0 5.3 3.44 9.8 8.21 11.39.6.11.82-.26.82-.58v-2.03c-3.34.73-4.04-1.61-4.04-1.61-.55-1.39-1.33-1.76-1.33-1.76-1.09-.75.08-.73.08-.73 1.2.09 1.84 1.24 1.84 1.24 1.07 1.83 2.81 1.3 3.5 1 .1-.78.42-1.31.76-1.61-2.67-.3-5.47-1.33-5.47-5.93 0-1.31.47-2.38 1.24-3.22-.13-.3-.54-1.52.11-3.18 0 0 1.01-.32 3.3 1.23a11.5 11.5 0 0 1 6 0c2.29-1.55 3.3-1.23 3.3-1.23.65 1.66.24 2.88.12 3.18.77.84 1.23 1.91 1.23 3.22 0 4.61-2.81 5.63-5.48 5.92.43.37.81 1.1.81 2.22v3.29c0 .32.22.7.83.58A12 12 0 0 0 24 12.5C24 5.87 18.63.5 12 .5z'
