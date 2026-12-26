// Token compliance: original code must take design values from the token system.
// Vendored Arc files (marked in their header) are checked for raw colours in CSS only.
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]))

const rules = [
  { id: 'raw-colour', pattern: /#[0-9a-fA-F]{3}(?:[0-9a-fA-F]{3}(?:[0-9a-fA-F]{2})?)?\b(?![\w-])|\b(?:rgb|rgba|hsl|hsla|oklch)\((?!0,0,0,0\))/g },
  { id: 'raw-font-weight', pattern: /font-?[wW]eight:\s*['"]?(?:[6-9]00|bold)\b/g },
  { id: 'raw-duration', pattern: /duration:\s*(?:0?\.\d+|[1-9]\d*(?:\.\d+)?)\b|(?:transition|animation)[^;\n]*?\b\d*\.?\d+m?s\b/g },
  { id: 'raw-radius', pattern: /(?:border-radius|borderRadius):\s*['"]?(?!0\b|50%|inherit)\d+(?:\.\d+)?(?:px|rem)?['"]?(?=[\s,;}])/g },
  { id: 'raw-font-size', pattern: /font-size:\s*\d|fontSize:\s*\d{2}/g },
  { id: 'raw-z-index', pattern: /z-?[iI]ndex:\s*['"]?\d{2,}/g },
  { id: 'raw-spring', pattern: /(?:stiffness|damping|bounceStiffness|bounceDamping):\s*\d/g },
  { id: 'raw-spacing', pattern: /\b(?:gap|padding|margin)(?:[A-Z]\w*|-\w+)?:\s*['"]?[1-9]\d*(?:\.\d+)?(?:px|rem)/g },
]

// Deliberate exceptions, each with its reason.
const allowed = [
  { file: /design-system[\\/]tokens[\\/]/, reason: 'the token source itself' },
  { file: /utilities[\\/]arc[\\/]v2-avatars\.ts$/, reason: 'generated avatar artwork, not UI colour' },
  { file: /utilities[\\/]art\.ts$/, reason: 'generated sample artwork, not UI colour' },
  { file: /-(art|portraits)\.ts$/, reason: 'generated sample artwork beside an item, not UI colour' },
]

const problems = []
for (const file of walk('src').filter((f) => /\.(tsx?|css)$/.test(f))) {
  if (allowed.some((a) => a.file.test(file))) continue
  const text = readFileSync(file, 'utf8')
  const vendored = text.slice(0, 200).includes('Vendored from Arc')
  if (vendored && !file.endsWith('.css')) continue
  const lines = text.split('\n')
  lines.forEach((line, i) => {
    const code = line.replace(/\/\/.*$|\/\*.*?\*\//g, '')
    for (const rule of rules) {
      if (vendored && rule.id !== 'raw-colour') continue
      // Masks use black/white as alpha channels, not as colours.
      if (vendored && /mask/.test(code)) continue
      for (const match of code.matchAll(rule.pattern)) problems.push({ rule: rule.id, at: `${file}:${i + 1}`, text: match[0], vendored })
    }
  })
}

const own = problems.filter((p) => !p.vendored)
const upstream = problems.filter((p) => p.vendored)
for (const p of own) console.log(`${p.rule}  ${p.at}  ${p.text}`)
console.log(`token compliance: ${own.length} violations in original code, ${upstream.length} raw colour literals in vendored CSS (reported, not gating)`)
process.exitCode = own.length ? 1 : 0
