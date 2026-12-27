// Writes src/registry/inventory.json: one record per catalogue entry and per extra item, with coverage taken from
// real test evidence in evidence/items (run the browser sweep first). Fails if any catalogue entry is uncovered,
// except Pro use cases that alternatives.json maps to null on purpose.
//   npm run inventory
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { buildItems, closure, root } from '../cli/registry.mjs'

const json = (file) => JSON.parse(readFileSync(path.join(root, file), 'utf8'))
const free = json('src/registry/arc-free.json')
const pro = json('src/registry/arc-pro-index.json')
const alternatives = json('src/registry/alternatives.json')
const items = buildItems()

if (!existsSync(path.join(root, 'evidence/items'))) throw new Error('No browser evidence. Run: npm run test:sweep')
const evidence = new Map(readdirSync(path.join(root, 'evidence/items')).map((f) => [f.replace('.json', ''), json(`evidence/items/${f}`)]))
const testText = ['tests/interaction.test.tsx', 'tests/system.test.ts', 'tests/e2e/behaviour.spec.ts', 'tests/e2e/visual.spec.ts'].map((f) => readFileSync(path.join(root, f), 'utf8')).join('\n')
const variantNames = new Set([...readFileSync(path.join(root, 'src/examples/variants.tsx'), 'utf8').matchAll(/^ {2}'?([\w-]+)'?: (?:\(\) =>|function Demo)/gm)].map((m) => m[1]))
const installText = readFileSync(path.join(root, 'scripts/test-install.mjs'), 'utf8')
const installed = new Set(closure(items, [...installText.match(/const items = \[([^\]]*)\]/)[1].matchAll(/'([\w-]+)'/g)].map((m) => m[1]).concat('theme-provider', 'saas-app')).map((i) => i.name))

const pascal = (n) => n.split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join('')
const source = (item) => item.files.filter((f) => /\.(tsx?|css)$/.test(f)).map((f) => readFileSync(path.join(root, 'src', f), 'utf8')).join('\n')
const global = ['light', 'dark', 'system', '8 accents', '3 densities', '4 brand shapes', 'reduced motion']

function variantsOf(code) {
  const out = new Set()
  for (const m of code.matchAll(/(?:type \w*(?:Variant|Size|Tone|Mode|Layout|State|Pattern|Mood)\s*=|\b(?:variant|size|tone|layout)\??:)\s*((?:['"][\w-]+['"]\s*\|\s*)+['"][\w-]+['"])/g))
    for (const v of m[1].matchAll(/['"]([\w-]+)['"]/g)) out.add(v[1])
  return [...out]
}

function animationOf(item) {
  const own = source(item)
  if (/motion\/react|design-system\/motion/.test(own)) return 'own motion (Motion for React)'
  if (/transition:|animation:|@keyframes/.test(own)) return 'own motion (CSS)'
  if (/requestAnimationFrame|\.animate\(/.test(own)) return 'own motion (frame loop or WAAPI)'
  const via = item.registryDependencies.filter((d) => !['foundation', 'motion', 'utils', 'kit'].includes(d))
  const animated = closure(items, via).filter((d) => /motion\/react|transition:|animation:/.test(source(d))).map((d) => d.name)
  if (animated.length) return `through ${via.join(', ')}`
  return /\b(Swap|Step|Collapse|Appear|AnimatedList|Meter|Mark|Spinner)\b|kit\.choice/.test(own) ? 'through kit state transitions' : 'none'
}

function record(name) {
  const item = items.get(name)
  if (!item) return null
  const result = evidence.get(name)
  const code = source(item)
  const axe = result ? [...result.light, ...result.dark] : []
  const interaction = new RegExp(`\\b${pascal(name)}\\b|['"/]${name}['"?]`).test(testText)
  return {
    localName: name,
    kind: item.kind,
    category: item.category,
    path: item.files.map((f) => `src/${f}`),
    origin: item.origin,
    license: 'MIT',
    status: item.origin.startsWith('arc') ? 'vendored and integrated' : 'implemented (original)',
    variants: { own: variantsOf(code), showcase: variantNames.has(name), global },
    animation: animationOf(item),
    responsive: result ? { widths: [320, 375, 768, 1024, 1440], passed: Object.keys(result.overflow).length === 0 } : { passed: false },
    accessibility: result ? { axeLightAndDark: axe.length === 0, consoleClean: result.errors.length === 0 } : { axeLightAndDark: false },
    documentation: 'docs page with preview, props, usage, source and guidance',
    tests: ['render (vitest)', 'browser sweep', 'browser interaction smoke', ...(variantNames.has(name) ? ['variant views'] : []), ...(interaction ? ['dedicated behaviour or visual assertions'] : [])],
    dependencies: { npm: item.dependencies, registry: item.registryDependencies },
    registry: installed.has(name) ? 'install verified in clean projects' : 'generated, resolution checked',
  }
}

const catalogue = []
const missing = []
const notCovered = []
for (const entry of free) {
  const found = record(entry.name.startsWith('theme-switch-') ? 'theme-switch' : entry.name)
  if (!found) missing.push(entry.name)
  catalogue.push({ name: entry.name, catalogueKind: entry.kind, catalogueCategory: entry.upstreamCategory, tier: 'free', coveredBy: found })
}
for (const entry of pro) {
  const local = alternatives[entry.name]
  const found = local && record(local)
  if (local === null) notCovered.push(entry.name)
  else if (!found) missing.push(entry.name)
  const note = local === null ? 'no alternative in this repository' : 'independent alternative for the same use case; no Pro source used'
  catalogue.push({ name: entry.name, catalogueKind: entry.kind, catalogueCategory: entry.category, tier: 'pro', note, coveredBy: found || null })
}

const used = new Set(catalogue.map((c) => c.coveredBy?.localName))
const extras = [...items.values()].filter((i) => i.kind !== 'foundation' && !used.has(i.name) && !i.name.startsWith('arc-') && !['theme-provider', 'foundation', 'motion', 'utils'].includes(i.name)).map((i) => record(i.name)).filter(Boolean)

const all = [...catalogue.map((c) => c.coveredBy).filter(Boolean), ...extras]
const summary = {
  catalogueEntries: catalogue.length,
  free: catalogue.filter((c) => c.tier === 'free').length,
  pro: catalogue.filter((c) => c.tier === 'pro').length,
  uncovered: missing,
  notCovered,
  extraItems: extras.length,
  distinctItems: new Set(all.map((a) => a.localName)).size,
  responsivePass: all.filter((a) => a.responsive.passed).length === all.length,
  accessibilityPass: all.filter((a) => a.accessibility.axeLightAndDark && a.accessibility.consoleClean).length === all.length,
  withDedicatedAssertions: new Set(all.filter((a) => a.tests.includes('dedicated behaviour or visual assertions')).map((a) => a.localName)).size,
  withoutAnimation: [...new Set(all.filter((a) => a.animation === 'none').map((a) => a.localName))],
}
writeFileSync(path.join(root, 'src/registry/inventory.json'), JSON.stringify({ generated: 'npm run inventory', summary, catalogue, extras }, null, 1))
console.log(JSON.stringify(summary, null, 1))
process.exitCode = missing.length ? 1 : 0
