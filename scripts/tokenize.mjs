// Rewrites literal design values in CSS to tokens. Safe to run again: it only touches literals.
// `node scripts/tokenize.mjs [folders]` (default: components and blocks). Also run by `npm run vendor`.
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const walk = (dir) => (statSync(dir).isFile() ? [dir] : readdirSync(dir).flatMap((name) => walk(path.join(dir, name))))

// Pixel size of each token step at the default density.
const spaceSteps = [[2, '0-5'], [4, '1'], [6, '1-5'], [8, '2'], [10, '2-5'], [12, '3'], [14, '3-5'], [16, '4'], [18, '5'], [20, '6'], [22, '7'], [24, '8'], [28, '9'], [32, '10'], [36, '11'], [40, '12'], [44, '14'], [48, '16'], [56, '20'], [64, '24']]
const radiusSteps = [[2, '2xs'], [4, 'xs'], [6, 'sm'], [8, 'md'], [10, 'lg'], [12, 'xl'], [14, '2xl'], [16, '3xl'], [20, '4xl']]
const textSteps = { 10: '3xs', 11: '2xs', 12: 'xs', 13: 'sm', 14: 'base', 15: 'lg', 18: 'xl', 20: '2xl', 24: '3xl', 32: '4xl', 40: '5xl' }
const lineSteps = [[16, 'xs'], [20, 'sm'], [24, 'md'], [28, 'lg'], [32, 'xl']]
const leadingSteps = [[1, 'none'], [1.1, 'display'], [1.25, 'tight'], [1.35, 'snug'], [1.45, 'body'], [1.6, 'relaxed'], [1.75, 'loose']]
const layers = [[1, 'raised'], [10, 'sticky'], [20, 'header'], [40, 'dropdown'], [50, 'overlay'], [60, 'modal'], [70, 'toast'], [80, 'tooltip']]
const tracks = { '-.03': 'display', '-.02': 'tight', '-.012': 'snug', '-.01': 'snug', '-.008': 'snug', '-.005': 'body', '.04': 'wide', '.05': 'wide', '.06': 'wide', '.08': 'wider', '.1': 'wider' }

const px = (number, unit) => Number(number) * (unit === 'rem' ? 16 : 1)

/** A token expression for a pixel size: the step itself, or the step below plus the 1 to 3px remainder. */
function compose(size, steps, name, limit) {
  if (!Number.isInteger(size) || size < 2 || size > limit) return null
  const [base, key] = [...steps].reverse().find(([value]) => value <= size)
  const rest = size - base
  const extra = ['', ' + var(--space-px)', ' + var(--space-0-5)', ' + var(--space-0-5) + var(--space-px)'][rest]
  if (extra !== undefined) return rest ? `calc(var(--${name}-${key})${extra})` : `var(--${name}-${key})`
  const tail = compose(rest, spaceSteps, 'space', 64)
  return tail && `calc(var(--${name}-${key}) + ${tail})`
}

const lengths = (value, token) => value.replace(/(?<![\w.#-])(-?)(\d+\.?\d*|\.\d+)(px|rem)\b/g, (literal, minus, number, unit) => {
  const found = token(px(number, unit))
  if (!found) return literal
  return minus ? `calc(-1 * ${found})` : found
})

const space = (value) => lengths(value, (size) => compose(size, spaceSteps, 'space', 64))
const radius = (value) => lengths(value, (size) => (size >= 99 ? 'var(--radius-pill)' : compose(size, radiusSteps, 'radius', 40)))
const weight = (value) => value.replace(/^(\s*)(400|normal)\b/, '$1var(--weight-regular)').replace(/^(\s*)([5-9]00|bold)\b/, '$1var(--weight-medium)')
const fontSize = (value) => value.replace(/^(\s*)(\d+\.?\d*|\.\d+)(px|rem)(?=\s*(?:!important)?\s*$)/, (all, lead, number, unit) => {
  const key = textSteps[px(number, unit)]
  return key ? `${lead}var(--text-${key})` : all
})
const lineHeight = (value) => value.replace(/^(\s*)(\d*\.?\d+)(px|rem)?(?=\s*(?:!important)?\s*$)/, (all, lead, number, unit) => {
  if (Number(number) === 0) return all
  if (unit) return `${lead}${compose(px(number, unit), lineSteps, 'line', 64) ?? number + unit}`
  if (Number(number) === 2) return `${lead}calc(var(--leading-none) * 2)`
  const [, key] = leadingSteps.reduce((best, step) => (Math.abs(step[0] - number) < Math.abs(best[0] - number) ? step : best))
  return Number(number) < 1 || Number(number) > 2.25 ? all : `${lead}var(--leading-${key})`
})
const tracking = (value) => value.replace(/^(\s*)(-?)0?(\.\d+)em\b/, (all, lead, minus, number) => {
  const key = tracks[minus + number]
  return key ? `${lead}var(--tracking-${key})` : all
})
const layer = (value) => value.replace(/^(\s*)(\d+)(?=\s*(?:!important)?\s*$)/, (all, lead, number) => {
  const z = Number(number)
  if (z === 0 || z > 1000) return all
  const [base, key] = [...layers].reverse().find(([v]) => v <= z)
  return `${lead}${z === base ? `var(--z-${key})` : `calc(var(--z-${key}) + ${z - base})`}`
})

/* Fixed geometry snaps to the 4px grid: the value is unchanged, and the grid is what a theme can retune. */
const grid = (value) => lengths(value, (size) => (size <= 1 ? null : size === 44 ? 'var(--touch-target)' : `calc(var(--unit) * ${+(size / 4).toFixed(3)})`))
const lineWidths = { 1: 'var(--border-width)', 1.5: 'var(--border-width-medium)', 2: 'var(--border-width-thick)', 3: 'var(--border-width-heavy)' }
const stroke = (value) => value.replace(/(?<![\w.#-])(1|1\.5|2|3)px\b/g, (literal, n) => lineWidths[n] ?? literal)
const opacitySteps = [[0.08, 'wash'], [0.16, 'faint'], [0.32, 'soft'], [0.48, 'disabled'], [0.64, 'muted'], [0.84, 'strong'], [0.92, 'near']]
const fade = (value) => value.replace(/^(\s*)(0?\.\d+)(?=\s*(?:!important)?\s*$)/, (all, lead, number) => {
  const [, key] = opacitySteps.reduce((best, step) => (Math.abs(step[0] - number) < Math.abs(best[0] - number) ? step : best))
  return Number(number) < 0.04 ? all : `${lead}var(--opacity-${key})`
})
const moved = (value) => value.replace(/(translate[XYZ]?|translate3d)\(([^()]*(?:\([^()]*\)[^()]*)*)\)/g, (all, fn, args) => `${fn}(${grid(args)})`)
const properties = [
  [/^(?:padding|margin)(?:-[a-z]+){0,2}$|^(?:row-|column-)?gap$/, space],
  [/^border(?:-[a-z]+){0,2}-radius$/, radius],
  [/^font-weight$/, weight],
  [/^font-size$/, fontSize],
  [/^line-height$/, lineHeight],
  [/^letter-spacing$/, tracking],
  [/^z-index$/, layer],
  [/^(?:min-|max-)?(?:width|height|inline-size|block-size)$|^flex(?:-basis)?$|^(?:top|right|bottom|left|inset(?:-[a-z]+){0,2})$|^grid(?:-[a-z]+)*$|^(?:box-shadow|translate|outline-offset|scroll-margin(?:-[a-z]+)*|scroll-padding(?:-[a-z]+)*|background-size|background-position)$|^--[\w-]+$/, grid],
  [/^(?:border(?:-[a-z]+){0,2}|outline)(?:-width)?$/, stroke],
  [/^opacity$/, fade],
  [/^transform$/, moved],
]

export function tokenizeCss(css) {
  // Comments and at-rule preludes are matched first: nothing inside them is rewritten, and variables do not work in media queries.
  return css.replace(/(\/\*[\s\S]*?\*\/|@(?:media|container|supports)[^{;]*(?=\{))|(?<=^|[;{\s])([a-z-]+)(\s*:)([^;{}]*)(?=[;}])/g, (all, comment, property, colon, value) => {
    if (comment) return all
    const rule = properties.find(([pattern]) => pattern.test(property))
    return rule ? property + colon + rule[1](value) : all
  })
}

export function tokenize(roots = ['src/components', 'src/blocks']) {
  let changed = 0
  for (const file of roots.flatMap(walk).filter((f) => f.endsWith('.css'))) {
    const before = readFileSync(file, 'utf8')
    const after = tokenizeCss(before)
    if (after !== before) {
      writeFileSync(file, after)
      changed += 1
    }
  }
  return changed
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const roots = process.argv.slice(2)
  console.log(`tokenize: rewrote ${tokenize(roots.length ? roots : undefined)} files`)
}
