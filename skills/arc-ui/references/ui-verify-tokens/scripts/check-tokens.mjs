#!/usr/bin/env node
// Token compliance: every design value comes from the token system. Plain Node, no dependencies.
//   node check-tokens.mjs [folders or files]   (default: src, or the current folder)
//   --allow <regex>                             skip matching paths, for your own token files
// A literal that is data or artwork, not design, is marked on its line: `token-ok: reason`.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'

const skip = new Set(['node_modules', 'dist', 'build', 'public', '.git', '.next', 'coverage'])
const walk = (dir) => (statSync(dir).isFile() ? [dir] : readdirSync(dir).flatMap((name) => (skip.has(name) ? [] : walk(path.join(dir, name)))))

// A length that is not zero and not the 1px used for hairlines and their compensation.
const length = String.raw`(?<![\w.#-])-?(?!1px\b)(?!0(?:px|rem)\b)(?:\d+\.?\d*|\.\d+)(?:px|rem)\b`
// A literal above a hairline. 1px and sub-pixel hairlines are allowed.
const wide = String.raw`(?<![\w.#-])(?!1px\b)(?:[1-9]\d*(?:\.\d+)?px|\d*\.?\d+rem)\b`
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
  { id: 'raw-dimension', pattern: new RegExp(declaration('(?:min-|max-)?(?:width|height|inline-size|block-size)|flex(?:-basis)?|grid(?:-[a-z]+)*|top|right|bottom|left|inset(?:-[a-z]+){0,2}|translate|box-shadow|outline-offset') + wide, 'g'), css: true },
  { id: 'raw-dimension', pattern: new RegExp(declaration('width|height|minWidth|minHeight|maxWidth|maxHeight') + String.raw`(?<=['\`][^'\`]*)` + wide, 'g'), inlineStyle: true },
  { id: 'raw-border-width', pattern: new RegExp(declaration('border(?:-(?:top|right|bottom|left|inline|block)(?:-(?:start|end))?)?(?:-width)?|outline(?:-width)?') + String.raw`(?<![\w.#-])(?:1|1\.5|2|3)px\b`, 'g'), css: true },
  { id: 'raw-opacity', pattern: /(?<![\w-])opacity\s*:\s*0?\.(?!0[0-3])\d+(?=\s*(?:!important\s*)?[;}])/g, css: true },
  { id: 'raw-icon-size', pattern: /<(?:Icon|[\w.]*Icon|[\w.]*\.icon)\b[^<>]*?\ssize=\{\d+\}/g },
  { id: 'transition-all', pattern: /transition(?:-property)?\s*:\s*all\b/g, css: true },
  { id: 'raw-easing', css: true, pattern: new RegExp(declaration('transition|animation') + String.raw`(?<![\w-])(?:cubic-bezier\(|ease(?:-in|-out|-in-out)?(?![\w-]))`, 'g') },
]

// Deliberate exceptions, each with its reason.
const allowed = [
  { file: /design-system[\\/]tokens[\\/]/, reason: 'the token source itself' },
  { file: /utilities[\\/]arc[\\/]v2-avatars\.ts$/, reason: 'generated avatar artwork, not UI colour' },
  { file: /utilities[\\/]art\.ts$/, reason: 'generated sample artwork, not UI colour' },
  { file: /-(art|portraits)\.ts$/, reason: 'generated sample artwork beside an item, not UI colour' },
]

const args = process.argv.slice(2)
const allowAt = args.indexOf('--allow')
if (allowAt !== -1) allowed.push({ file: new RegExp(args[allowAt + 1]), reason: 'allowed on the command line' })
const roots = args.filter((a, i) => a !== '--allow' && i !== allowAt + 1 || allowAt === -1)
const files = (roots.length ? roots : [existsSync('src') ? 'src' : '.']).flatMap(walk).filter((f) => /\.(tsx?|css)$/.test(f))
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
    // Media and container conditions cannot use custom properties.
    const code = css ? line.replace(/@(?:media|container|supports)[^{]*/g, '') : line.replace(/(?<!:)\/\/.*$/, '')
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
