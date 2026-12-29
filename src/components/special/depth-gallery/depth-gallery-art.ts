import { seeded } from '../../../utilities/cx'

/**
 * Drawn landscapes for the sample gallery: sky, sun, layered ridges and their reflection in still water, as small SVG pictures
 * with no remote images. Colors are written as literals because this is artwork.
 */
type Scene = { seed: number; sky: [string, string, string]; sun: [number, number, number, string]; ridges: [string, string, string]; water: string; peak: number; snow?: boolean }

const uri = (body: string) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="500" viewBox="0 0 400 500" preserveAspectRatio="xMidYMid slice">${body}</svg>`)}`

const shore = 330

/** A jagged ridge from left to right: peaks between `top` and `base`, with small shoulders so it reads as rock. */
const ridge = (rand: () => number, top: number, base: number, count: number) => {
  const step = 440 / count
  const points: Array<[number, number]> = [[-20, base - (base - top) * 0.3]]
  for (let i = 0; i < count; i += 1) {
    const x = -20 + i * step
    const peak = top + rand() * (base - top) * 0.55
    points.push([x + step * 0.3, peak + (base - peak) * 0.4], [x + step * 0.5, peak], [x + step * 0.68, peak + (base - peak) * 0.32], [x + step, base - rand() * (base - top) * 0.35])
  }
  return points.map(([x, y]) => `${Math.round(x)} ${Math.round(y)}`).join(' L')
}

const draw = ({ seed, sky, sun, ridges, water, peak, snow }: Scene) => {
  const rand = seeded(seed)
  const far = ridge(rand, peak, 300, 4)
  const mid = ridge(rand, peak + 80, 318, 5)
  const near = ridge(rand, 268, shore + 4, 7)
  const land = `<path d="M${far} L420 ${shore} L-20 ${shore}Z" fill="${ridges[0]}"/>${snow ? `<path d="M${far} L420 ${shore} L-20 ${shore}Z" fill="url(#c)"/>` : ''}<path d="M${mid} L420 ${shore} L-20 ${shore}Z" fill="${ridges[1]}"/><path d="M${near} L420 ${shore} L-20 ${shore}Z" fill="${ridges[2]}"/>`
  const [sx, sy, r, color] = sun
  const ripples = Array.from({ length: 22 }, () => {
    const y = shore + 8 + rand() * 160
    const w = 20 + rand() * 90
    return `<path d="M${Math.round(rand() * 400 - 20)} ${Math.round(y)}h${Math.round(w)}" stroke="#fff" stroke-opacity="${(0.08 + rand() * 0.16).toFixed(2)}" stroke-width="1.5" stroke-linecap="round"/>`
  }).join('')
  return uri(
    `<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sky[0]}"/><stop offset=".6" stop-color="${sky[1]}"/><stop offset="1" stop-color="${sky[2]}"/></linearGradient>` +
      `<linearGradient id="w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${water}" stop-opacity=".15"/><stop offset="1" stop-color="${water}" stop-opacity=".95"/></linearGradient>` +
      `<linearGradient id="c" x1="0" y1="${peak}" x2="0" y2="${peak + 80}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#fff" stop-opacity=".9"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>` +
      `<rect width="400" height="${shore}" fill="url(#s)"/><circle cx="${sx}" cy="${sy}" r="${r * 2.2}" fill="${color}" fill-opacity=".22"/><circle cx="${sx}" cy="${sy}" r="${r}" fill="${color}"/>` +
      land +
      `<rect y="${shore}" width="400" height="170" fill="${sky[1]}"/><g transform="translate(0 ${shore * 2}) scale(1 -1)" opacity=".75">${land}<circle cx="${sx}" cy="${sy}" r="${r}" fill="${color}"/></g>` +
      `<rect y="${shore}" width="400" height="170" fill="url(#w)"/>${ripples}`,
  )
}

/** One picture per sample place, in the order of the sample items. */
export const sceneArt: string[] = (
  [
    { seed: 3, sky: ['#2b4b7e', '#8d86b4', '#f4b08a'], sun: [292, 176, 26, '#ffd9a8'], ridges: ['#7d6a93', '#4c4a72', '#232d46'], water: '#1d2b47', peak: 116, snow: true },
    { seed: 11, sky: ['#5d9bd3', '#a9cdea', '#eef4f4'], sun: [96, 104, 22, '#fffbe8'], ridges: ['#8ea4b8', '#557a70', '#24493d'], water: '#1c4a4e', peak: 104, snow: true },
    { seed: 23, sky: ['#f08a5d', '#f7b267', '#fbe2a7'], sun: [200, 196, 38, '#fff0c2'], ridges: ['#c96f55', '#94463f', '#4c2a33'], water: '#5a2f3a', peak: 156 },
    { seed: 31, sky: ['#14213d', '#2f4a73', '#7f8fb0'], sun: [306, 96, 18, '#f1f0e4'], ridges: ['#465a7e', '#27395a', '#0f1a30'], water: '#0c1528', peak: 120, snow: true },
    { seed: 47, sky: ['#77b7b0', '#bfe0d4', '#f5efd8'], sun: [118, 150, 24, '#fff7dc'], ridges: ['#7fa89a', '#4b7d68', '#23503f'], water: '#1f4a45', peak: 150 },
    { seed: 53, sky: ['#6c5b9a', '#d68aa6', '#f9cfa9'], sun: [232, 208, 30, '#ffe6c4'], ridges: ['#9b6f95', '#66497a', '#33264c'], water: '#2b2145', peak: 134, snow: true },
    { seed: 67, sky: ['#9fb4c7', '#cfd9df', '#f3ede2'], sun: [84, 160, 20, '#ffffff'], ridges: ['#a3adb3', '#6d7b80', '#38464b'], water: '#34464f', peak: 128, snow: true },
  ] satisfies Scene[]
).map(draw)
