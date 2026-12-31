#!/usr/bin/env node
// WCAG audit of the semantic tokens, read from the generated tokens.css.
//   node scripts/audit-contrast.mjs        prints a table, exits 1 when a required pair fails
// Text pairs need 4.5:1 (1.4.3). The edge that identifies a control needs 3:1 (1.4.11).
import { readFileSync } from 'node:fs'

const css = readFileSync(new URL('../src/design-system/tokens/tokens.css', import.meta.url), 'utf8')
const blocks = [...css.matchAll(/^([^\n{}@][^\n{}]*)\{([^}]*)\}/gm)].map((m) => ({ sel: m[1].trim(), body: m[2] }))
const parse = (body) => Object.fromEntries([...body.matchAll(/--([\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]))
const root = parse(blocks.find((b) => b.sel === ':root').body)
const find = (re) => parse(blocks.find((b) => re.test(b.sel)).body)
const light = find(/^:root, \[data-theme="light"\]$/)
const dark = find(/^:root\[data-theme="dark"\], \[data-theme="dark"\]$/)
const accent = (theme) => parse(blocks.find((b) => b.sel.startsWith(theme === 'dark' ? ':root[data-theme="dark"]:where' : ':root:where')).body)
// Aliases that are re-declared in the scope block.
const aliasBlock = parse(blocks.find((b) => b.sel.startsWith(':where(:root')).body)

const srgb = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055)
const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
function oklabToRgb([L, a, b]) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map((v) => Math.min(1, Math.max(0, v)))
}
function rgbToOklab([r, g, b]) {
  const [R, G, B] = [r, g, b].map(lin)
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B)
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B)
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B)
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s]
}
// A colour is { rgb: linear [r,g,b], a }.
const fromOklch = (L, C, H, a = 1) => ({ rgb: oklabToRgb([L, C * Math.cos((H * Math.PI) / 180), C * Math.sin((H * Math.PI) / 180)]), a })
const over = (top, bottom) => {
  const a = top.a + bottom.a * (1 - top.a)
  // Browsers blend in gamma-encoded sRGB, so encode, mix, then decode.
  return { rgb: top.rgb.map((c, i) => lin((srgb(c) * top.a + srgb(bottom.rgb[i]) * bottom.a * (1 - top.a)) / (a || 1))), a }
}
const lum = ({ rgb: [r, g, b] }) => 0.2126 * r + 0.7152 * g + 0.0722 * b
export const ratio = (x, y) => { const [hi, lo] = [lum(x), lum(y)].sort((p, q) => q - p); return (hi + 0.05) / (lo + 0.05) }

function evaluate(value, scope, depth = 0) {
  value = value.trim()
  if (depth > 12) throw new Error(`too deep: ${value}`)
  let m
  if ((m = value.match(/^var\(--([\w-]+)(?:,\s*(.+))?\)$/))) {
    const next = scope[m[1]] ?? m[2]
    if (next === undefined) throw new Error(`missing --${m[1]}`)
    return evaluate(next, scope, depth + 1)
  }
  if ((m = value.match(/^#([0-9a-f]{6})$/i))) return { rgb: [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16) / 255), a: 1 }
  if ((m = value.match(/^oklch\(([\d.]+)%?\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+))?\)$/))) {
    const L = value.includes('%') ? Number(m[1]) / 100 : Number(m[1])
    return fromOklch(L, Number(m[2]), Number(m[3]), m[4] === undefined ? 1 : Number(m[4]))
  }
  if (value === 'transparent') return { rgb: [0, 0, 0], a: 0 }
  if ((m = value.match(/^color-mix\(in oklab,\s*(.+?)\s+([\d.]+)%\s*,\s*(.+)\)$/))) {
    const [A, B, p] = [evaluate(m[1], scope, depth + 1), evaluate(m[3], scope, depth + 1), Number(m[2]) / 100]
    const [la, lb] = [rgbToOklab(A.rgb.map(srgb)), rgbToOklab(B.rgb.map(srgb))]
    // Colours are held in sRGB-encoded form inside oklab helpers, so convert on the way back.
    const mixed = la.map((v, i) => v * p + lb[i] * (1 - p))
    return { rgb: oklabToRgb(mixed), a: A.a * p + B.a * (1 - p) }
  }
  throw new Error(`cannot evaluate: ${value}`)
}
// Internal rgb is linear for oklch, so normalise: hex is sRGB-encoded, so linearise it once.
const norm = (c) => c
const encoded = (c) => ({ rgb: c.rgb.map(srgb), a: c.a })
function colour(value, scope) {
  const raw = value.trim()
  const c = evaluate(raw, scope)
  return c
}

// Hex values are sRGB encoded; oklch converts to linear. Make both linear.
const origEvaluate = evaluate
function linearHex(scope) {
  return Object.fromEntries(Object.entries(scope).map(([k, v]) => [k, v.replace(/#([0-9a-f]{6})/gi, (_, h) => {
    const rgb = [0, 2, 4].map((i) => lin(parseInt(h.slice(i, i + 2), 16) / 255))
    const [L, a, b] = rgbToOklab(rgb.map(srgb))
    const C = Math.hypot(a, b)
    const H = ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360
    return `oklch(${L.toFixed(6)} ${C.toFixed(6)} ${H.toFixed(3)})`
  })]))
}

const themes = {}
for (const [name, sem] of [['light', light], ['dark', dark]]) {
  themes[name] = linearHex({ ...root, ...sem, ...accent(name), ...aliasBlock })
}

const textSurfaces = ['background', 'surface', 'surface-raised', 'surface-muted', 'surface-sunken']
const text = ['foreground', 'text-secondary', 'text-muted', 'link-accent', 'success-text', 'warning-text', 'danger-text']
const rows = []
for (const [name, scope] of Object.entries(themes)) {
  const get = (v) => colour(`var(--${v})`, scope)
  const flat = (v, on) => over(get(v), on)
  for (const s of textSurfaces) {
    for (const t of text) {
      try { rows.push({ theme: name, kind: 'text 4.5', pair: `${t} on ${s}`, value: ratio(flat(t, get(s)), get(s)), min: 4.5 }) } catch (e) { rows.push({ theme: name, kind: 'text 4.5', pair: `${t} on ${s}`, value: NaN, min: 4.5, note: e.message }) }
    }
  }
  const pair = (kind, fg, bg, min) => { try { rows.push({ theme: name, kind, pair: `${fg} on ${bg}`, value: ratio(flat(fg, get(bg)), get(bg)), min }) } catch (e) { rows.push({ theme: name, kind, pair: `${fg} on ${bg}`, value: NaN, min, note: e.message }) } }
  pair('text 4.5', 'accent-foreground', 'accent', 4.5)
  pair('text 4.5', 'accent-foreground', 'accent-strong', 4.5)
  pair('text 4.5', 'control-glyph', 'control-on', 4.5)
  for (const s of ['surface', 'surface-raised', 'background', 'surface-sunken']) {
    for (const edge of ['control-border', 'border-strong', 'border', 'control-track', 'glass-border']) {
      pair(edge === 'control-border' ? 'ui 3:1 (control edge)' : 'info only (decorative, needs control-border edge)', edge, s, edge === 'control-border' ? 3 : 0)
    }
  }
}
let failed = 0
for (const r of rows) {
  const pass = r.value >= r.min
  if (!pass) failed++
  if (!process.argv.includes('--quiet') || !pass) console.log(`${pass ? 'ok  ' : 'FAIL'} ${r.theme.padEnd(5)} ${r.kind.padEnd(24)} ${r.pair.padEnd(44)} ${Number.isNaN(r.value) ? 'n/a' : r.value.toFixed(2)}${r.note ? ' ' + r.note : ''}`)
}
console.log(`contrast audit: ${failed} failing of ${rows.length} checks`)
process.exitCode = failed ? 1 : 0
