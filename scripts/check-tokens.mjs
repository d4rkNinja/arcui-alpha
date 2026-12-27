// Token compliance: components and blocks take design values from the token system, vendored Arc files included.
// Pass folders or files to check part of the tree: `node scripts/check-tokens.mjs src/blocks/ai`.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'

const walk = (dir) => (statSync(dir).isFile() ? [dir] : readdirSync(dir).flatMap((name) => walk(path.join(dir, name))))

// A length that is not zero and not the 1px used for hairlines and their compensation.
const length = String.raw`(?<![\w.#-])-?(?!1px\b)(?!0(?:px|rem)\b)(?:\d+\.?\d*|\.\d+)(?:px|rem)\b`
const declaration = (props) => String.raw`(?<![\w-])(?:${props})\s*:\s*[^;{}\n]*?`

const rules = [
  { id: 'raw-colour', pattern: /#[0-9a-fA-F]{3}(?:[0-9a-fA-F]{3}(?:[0-9a-fA-F]{2})?)?\b(?![\w-])|\b(?:rgb|rgba|hsl|hsla|oklch)\((?!0,0,0,0\)|from )/g },
  { id: 'named-colour', pattern: /(?<![\w-])(?:color|background(?:-color|Color)?|fill|stroke|border(?:-color|Color)?|box-shadow|boxShadow|outline(?:-color)?|fillStyle|strokeStyle)\s*[:=]\s*['"{]?[^;,{}\n]*?(?<![-\w.])(?:white|black)(?![-\w(])/g },
  { id: 'raw-font-weight', pattern: /(?:font-weight|fontWeight)\s*[:=]\s*[{'"]*(?:[1-9]00|bold|bolder|lighter)\b/g },
  { id: 'raw-line-height', pattern: /(?:line-height|lineHeight)\s*:\s*['"]?(?!0\b)\.?\d/g },
  { id: 'raw-letter-spacing', pattern: /(?:letter-spacing|letterSpacing)\s*:\s*['"]?-?(?!0\b)\.?\d/g },
  { id: 'raw-duration', pattern: /(?<![\w-])duration:\s*(?!0(?![.\d]))\.?\d/g },
  { id: 'raw-css-time', css: true, pattern: new RegExp(declaration('transition|animation') + String.raw`|(?<![\w-])(?:transition|animation)-(?:duration|delay)\s*:\s*[^;{}\n]*?`, 'g'), then: /(?<![\w.-])(?!0m?s\b)(?!\.01ms\b)\d*\.?\d+m?s\b/g },
  { id: 'raw-radius', pattern: new RegExp(declaration('(?:border(?:-[a-z]+){0,2}-radius)|border[A-Za-z]*Radius') + length, 'g') },
  { id: 'raw-radius', pattern: /borderRadius\s*:\s*[1-9]/g },
  { id: 'raw-spacing', pattern: new RegExp(declaration('(?:padding|margin|gap|row-gap|column-gap)(?:-[a-z]+){0,2}|(?:padding|margin)(?:[A-Z][a-z]+){0,2}|rowGap|columnGap') + length, 'g') },
  { id: 'raw-spacing', pattern: /(?<![\w-])(?:gap|padding|margin)(?:[A-Z][a-z]+)?\s*:\s*(?:[2-9]|[1-9]\d+)(?=\s*[,}])/g, inlineStyle: true },
  { id: 'raw-font-size', pattern: new RegExp(declaration('font-size|font') + String.raw`(?<![\w.#(-])(?!1px\b)(?:\d+\.?\d*|\.\d+)(?:px|rem)\b`, 'g'), css: true },
  { id: 'raw-font-size', pattern: /fontSize\s*[:=]\s*[{'"]*\d{2}/g },
  { id: 'raw-z-index', pattern: /(?:z-index|zIndex)\s*:\s*['"]?[1-9]/g },
  { id: 'raw-spring', pattern: /(?:stiffness|damping|bounceStiffness|bounceDamping)\s*:\s*\d+(?:\.\d+)?(?=\s*(?:[,}]|$))/g },
]

// Deliberate exceptions, each with its reason.
const allowed = [
  { file: /design-system[\\/]tokens[\\/]/, reason: 'the token source itself' },
  { file: /utilities[\\/]arc[\\/]v2-avatars\.ts$/, reason: 'generated avatar artwork, not UI colour' },
  { file: /utilities[\\/]art\.ts$/, reason: 'generated sample artwork, not UI colour' },
  { file: /-(art|portraits)\.ts$/, reason: 'generated sample artwork beside an item, not UI colour' },
]

const roots = process.argv.slice(2)
const files = (roots.length ? roots : ['src']).flatMap(walk).filter((f) => /\.(tsx?|css)$/.test(f))
const problems = []
const marked = /token-ok: \S/
for (const file of files) {
  if (allowed.some((a) => a.file.test(file))) continue
  const css = file.endsWith('.css')
  // Blank out comments but keep the line breaks, so reported line numbers stay right.
  const source = readFileSync(file, 'utf8')
  const original = source.split('\n')
  const text = source.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '))
  text.split('\n').forEach((line, i) => {
    const code = css ? line : line.replace(/(?<!:)\/\/.*$/, '')
    // `token-ok: reason` marks a literal that is data or artwork, not a design value.
    if (marked.test(original[i])) return
    // Masks use black and white as alpha channels, not as colours.
    const mask = /mask/i.test(code)
    for (const rule of rules) {
      if (rule.css && !css) continue
      if (rule.inlineStyle && !/style|margin:|padding:/.test(code)) continue
      if (mask && /colour/.test(rule.id)) continue
      for (const match of code.matchAll(rule.pattern)) {
        const found = rule.then ? match.input.slice(match.index).split(/[;}]/)[0].match(rule.then) : [match[0]]
        if (found) problems.push({ rule: rule.id, at: `${file}:${i + 1}`, text: found[0].trim().slice(0, 100) })
      }
    }
  })
}

const unique = [...new Map(problems.map((p) => [`${p.rule} ${p.at} ${p.text}`, p])).values()]
for (const p of unique) console.log(`${p.rule}  ${p.at}  ${p.text}`)
console.log(`token compliance: ${unique.length} violations in ${files.length} files`)
process.exitCode = unique.length ? 1 : 0
