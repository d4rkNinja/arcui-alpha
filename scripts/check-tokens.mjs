// The portable literal checks also ship with ui-verify-tokens.
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import '../.agents/skills/ui-verify-tokens/scripts/check-tokens.mjs'

// Only a complete library scan has the declarations from all dependencies.
// Include CSS variables supplied via React style objects as well as tokens.css.
if (process.argv.length === 2) {
  const declared = new Set()
  const references = []
  let issues = 0
  for (const name of readdirSync('src', { recursive: true })) {
    if (!/\.(css|tsx?)$/.test(name)) continue
    const file = path.join('src', name)
    const source = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, (comment) => comment.replace(/[^\n]/g, ' '))
    for (const [, key] of source.matchAll(/(--[\w-]+)(?:['"](?:\s+as string)?\]?)?\s*:/g)) declared.add(key)
    if (name.endsWith('.css')) {
      // A variable that reads itself is invalid even when var() has a fallback.
      for (const match of source.matchAll(/(--[\w-]+)\s*:[^;{}]*?var\(\s*\1\s*[,)]/g)) {
        const line = source.slice(0, match.index).split('\n').length
        console.error(`self-reference  ${file}:${line}  ${match[1]}`)
        issues++
      }
    }
    source.split('\n').forEach((line, index) => {
      // Radix provides layout variables at runtime. Optional consumer overrides have fallbacks.
      for (const [, key] of line.matchAll(/var\(\s*(--(?!radix-)[\w-]+)\s*\)/g)) {
        references.push({ file, line: index + 1, key })
      }
    })
  }
  for (const { file, line, key } of references) {
    const primitive = /^--neutral-\d+$/.test(key) && !file.includes(`design-system${path.sep}`)
    if (!primitive && declared.has(key)) continue
    console.error(`${primitive ? 'primitive-reference' : 'undefined-variable'}  ${file}:${line}  ${key}`)
    issues++
  }
  console.log(`token references: ${issues} violations in ${references.length} required references`)
  if (issues) process.exitCode = 1
}
