#!/usr/bin/env node
// Unstyled markup: CSS module classes written on a DOM element that the stylesheet never defines. TypeScript cannot see
// this, and the page renders, so it only shows up as a broken layout. Plain Node, no dependencies.
//   node check-classes.mjs [folders or files] [--strict]
// Only DOM elements are checked: an unknown class passed to a component is inert, because the component brings its own
// styles. Advisory by default, because a class can be a deliberate hook. --strict exits 1 when anything is found.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'

const strict = process.argv.includes('--strict')
const roots = process.argv.slice(2).filter((a) => !a.startsWith('--'))
const skip = new Set(['node_modules', 'dist', 'build', 'public', '.git', '.next', 'coverage'])
const walk = (dir) => (statSync(dir).isFile() ? [dir] : readdirSync(dir).flatMap((name) => (skip.has(name) ? [] : walk(path.join(dir, name)))))
const files = (roots.length ? roots : [existsSync('src') ? 'src' : '.']).flatMap(walk).filter((f) => /\.(tsx|jsx)$/.test(f))

/** The name of the JSX element whose attributes contain `index`, found by walking back to its opening `<`. */
function elementAt(source, index) {
  let depth = 0
  for (let i = index; i >= 0; i -= 1) {
    const c = source[i]
    if (c === '}') depth += 1
    else if (c === '{') depth -= 1
    else if (c === '<' && depth <= 0) {
      const name = /^<([A-Za-z][\w.]*)/.exec(source.slice(i, i + 60))
      if (name) return name[1]
    }
  }
  return null
}

let found = 0
for (const file of files) {
  const source = readFileSync(file, 'utf8')
  for (const [, id, request] of source.matchAll(/import\s+(\w+)\s+from\s+['"](\.[^'"]+\.module\.css)['"]/g)) {
    const sheet = path.resolve(path.dirname(file), request)
    if (!existsSync(sheet)) continue
    const css = readFileSync(sheet, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    const defined = new Set([...css.matchAll(/\.([A-Za-z_][\w-]*)/g)].map((m) => m[1]))
    for (const use of source.matchAll(new RegExp(`className=\\{[^\\n]*?(?<![\\w.'"/-])${id}\\.([A-Za-z_]\\w*)`, 'g'))) {
      const name = use[1]
      if (defined.has(name)) continue
      const element = elementAt(source, use.index)
      if (!element || !/^([a-z]|motion\.)/.test(element)) continue
      const line = source.slice(0, use.index).split('\n').length
      console.log(`missing-class  ${path.relative(process.cwd(), file)}:${line}  <${element}> uses ${id}.${name}, which ${path.basename(sheet)} does not define.`)
      found += 1
    }
  }
}
console.log(`unstyled markup: ${found} candidates in ${files.length} files${found && !strict ? ' (advisory)' : ''}`)
process.exitCode = strict && found ? 1 : 0
