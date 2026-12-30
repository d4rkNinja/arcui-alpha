#!/usr/bin/env node
// Animation quality. Static rules need only Node; --base <url> adds a browser pass with Playwright.
//   node check-motion.mjs [folders or files]
//   node check-motion.mjs src --base http://localhost:5173 --paths /,/settings
// A deliberate case is marked on its line: motion-ok: reason
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'

const args = process.argv.slice(2)
const value = (name) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : undefined)
const roots = args.filter((a, i) => !a.startsWith('--') && !(args[i - 1] ?? '').startsWith('--'))
const skip = new Set(['node_modules', 'dist', 'build', 'public', '.git', '.next', 'coverage', 'tests'])
const walk = (dir) => (statSync(dir).isFile() ? [dir] : readdirSync(dir).flatMap((name) => (skip.has(name) ? [] : walk(path.join(dir, name)))))

const rules = [
  { id: 'transition-all', pattern: /transition(-property)?\s*:\s*['"]?all\b/, why: 'Name the properties that change.' },
  { id: 'scale-zero', pattern: /scale\(0\)|(?<![\w-])scale\s*:\s*0(?![.\d])/, why: 'Nothing grows from nothing. Start from --scale-enter or scale.enter.' },
  { id: 'ease-in', css: true, pattern: /(transition|animation)[^;{}]*(?<![\w-])ease-in(?![\w-])(?!-out)/, why: 'Ease-in delays the response. Use --ease-enter or --ease-standard.' },
  { id: 'layout-transition', css: true, pattern: /transition\s*:[^;{}]*(?<![\w-])(width|height|top|left|right|bottom|margin|padding)\s+var\(/, why: 'Animating layout costs a reflow per frame. Prefer transform, scale or translate (height only to expand).' },
  { id: 'reduced-motion-hook', pattern: /useReducedMotion[^\n]*from\s+['"]motion\/react['"]/, why: 'Use the shared hook, hooks/use-reduced-motion: it also follows the in-app setting.' },
  { id: 'raw-spring', pattern: /(stiffness|damping)\s*:\s*\d/, why: 'Use a named spring from the motion tokens.', not: /design-system/ },
]

const files = (roots.length ? roots : [existsSync('src') ? 'src' : '.']).flatMap(walk).filter((f) => /\.(tsx?|jsx?|css)$/.test(f))
const found = []
for (const file of files) {
  const source = readFileSync(file, 'utf8')
  const css = file.endsWith('.css')
  const lines = source.split('\n')
  lines.forEach((line, i) => {
    if (/motion-ok: \S/.test(line)) return
    const code = line.replace(/\/\*.*?\*\//g, '')
    for (const rule of rules) {
      if (rule.css && !css) continue
      if (rule.not?.test(file)) continue
      if (rule.pattern.test(code)) found.push({ id: rule.id, at: `${file}:${i + 1}`, why: rule.why })
    }
  })
  // Looping CSS animations are not covered by zeroed durations, so the file needs its own reduced motion branch.
  if (css && /animation[^;{}]*\binfinite\b/.test(source) && !/prefers-reduced-motion/.test(source))
    found.push({ id: 'loop-without-reduced-motion', at: file, why: 'Add @media (prefers-reduced-motion: reduce) for the infinite animation.' })
}

const base = value('base')
if (base) {
  const { launch } = await import('../../ui-visual-review/scripts/browser.mjs')
  const browser = await launch()
  for (const route of (value('paths') ?? '/').split(',')) {
    const page = await browser.newPage({ reducedMotion: 'reduce' })
    await page.goto(new URL(route, base).href)
    await page.waitForTimeout(1500)
    const moving = await page.evaluate(() => document.getAnimations()
      .filter((a) => a.playState === 'running')
      .map((a) => {
        const node = a.effect?.target
        const frames = a.effect?.getKeyframes() ?? []
        const travels = frames.some((f) => 'transform' in f || 'translate' in f || 'scale' in f || 'rotate' in f)
        return travels ? `${node?.tagName?.toLowerCase()}.${[...(node?.classList ?? [])].join('.')}` : null
      })
      .filter(Boolean))
    for (const at of new Set(moving)) found.push({ id: 'moves-under-reduced-motion', at: `${route} ${at}`, why: 'Something still travels with reduced motion on.' })
    await page.close()
  }
  await browser.close()
}

for (const f of found) console.log(`${f.id}  ${f.at}  ${f.why}`)
console.log(`animation quality: ${found.length} findings in ${files.length} files${base ? ' and a reduced motion browser pass' : ''}`)
process.exitCode = found.length ? 1 : 0
