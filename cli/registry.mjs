// Builds shadcn compatible registry items straight from src/. Used by the CLI and by scripts/build-registry.mjs.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
export const NAMESPACE = '@ui-system'
export const TARGET = 'ui-system'
export const DEFAULT_REGISTRY = 'https://d4rkninja.github.io/arcui-alpha/r'

const read = (rel) => readFileSync(path.join(root, 'src', rel), 'utf8').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n')
const walk = (dir) =>
  readdirSync(path.join(root, 'src', dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${dir}/${e.name}`) : [`${dir}/${e.name}`]))

/** Which registry item owns a source file. Every distributed file has exactly one owner. */
export function owner(file, known) {
  const parts = file.split('/')
  let stem = parts.at(-1).replace(/(\.module)?\.\w+$/, '')
  // In blocks and templates, `<item>-<part>` beside `<item>.tsx` belongs to that item.
  if (/^(blocks|templates)\//.test(file)) {
    const dir = parts.slice(0, -1).join('/')
    for (let cut = stem.lastIndexOf('-'); cut > 0; cut = stem.lastIndexOf('-', cut - 1))
      if (known.has(`${dir}/${stem.slice(0, cut)}.tsx`)) {
        stem = stem.slice(0, cut)
        break
      }
  }
  if (file.startsWith('design-system/tokens/') || file.startsWith('design-system/typography/')) return 'foundation'
  if (file.startsWith('design-system/motion/') || file === 'hooks/use-reduced-motion.ts') return 'motion'
  if (file.startsWith('design-system/themes/')) return 'theme-provider'
  if (file === 'utilities/cx.ts' || file === 'hooks/use-timers.ts' || file === 'hooks/use-active.ts') return 'utils'
  if (file.startsWith('utilities/arc/')) return `arc-${stem}`
  if (file === 'utilities/art.ts') return 'sample-art'
  if (file.startsWith('components/kit/')) return 'kit'
  if (file.startsWith('components/charts/core/')) return 'chart-core'
  if (file.startsWith('components/ai/sim/')) return 'ai-sim'
  if (file.startsWith('components/')) return parts[2]
  if (file.startsWith('blocks/')) return parts.length > 3 ? parts[2] : stem
  if (file.startsWith('templates/')) return stem
  return null
}

const extensions = ['', '.ts', '.tsx', '.json']
function resolveImport(from, spec, known) {
  const base = path.posix.normalize(path.posix.join(path.posix.dirname(from), spec))
  const hit = extensions.map((e) => base + e).find((f) => known.has(f))
  if (!hit) throw new Error(`Unresolved import "${spec}" in src/${from}`)
  return hit
}

const packageOf = (spec) => spec.split('/').slice(0, spec.startsWith('@') ? 2 : 1).join('/')

export function buildItems() {
  const files = ['design-system', 'hooks', 'utilities', 'components', 'blocks', 'templates'].flatMap(walk).filter((f) => /\.(tsx?|css)$/.test(f))
  const known = new Set(files)
  const free = JSON.parse(readFileSync(path.join(root, 'src/registry/arc-free.json'), 'utf8'))
  const groups = new Map()
  for (const file of files) {
    const name = owner(file, known)
    if (!groups.has(name)) groups.set(name, [])
    groups.get(name).push(file)
  }

  const items = new Map()
  for (const [name, own] of groups) {
    const dependencies = new Set()
    const registryDependencies = new Set()
    for (const file of own) {
      if (!/\.tsx?$/.test(file)) continue
      for (const m of read(file).matchAll(/(?:^|\n)\s*(?:import|export)\s(?:[^'"\n]*?\sfrom\s)?['"]([^'"]+)['"]|(?:^|\n)[^'"`\n]*\}\s*from\s+['"]([^'"]+)['"]/g)) {
        const spec = m[1] ?? m[2]
        if (spec.startsWith('.')) {
          const dep = owner(resolveImport(file, spec, known), known)
          if (dep !== name) registryDependencies.add(dep)
        } else if (!/^(react|react-dom)(\/|$)/.test(spec)) dependencies.add(packageOf(spec))
      }
    }
    const meta = free.find((i) => i.name === name)
    const top = own[0].split('/')[0]
    const shared = ['kit', 'chart-core', 'ai-sim', 'template-shell']
    const kind = shared.includes(name) ? 'foundation' : top === 'templates' ? 'template' : top === 'blocks' ? 'block' : own[0].startsWith('components/charts/') ? 'chart' : top === 'components' ? 'component' : 'foundation'
    const main = own.find((f) => f.endsWith(`/${name}.tsx`)) ?? own.find((f) => f.endsWith('.tsx')) ?? own[0]
    const doc = read(main).match(/\/\*\*((?:(?!\*\/)[\s\S])*)\*\/\s*export (?:default )?(?:function|const)/)?.[1]?.replace(/\n\s*\*?/g, ' ').trim()
    items.set(name, {
      name,
      kind,
      category: top === 'components' || top === 'blocks' ? own[0].split('/')[1] : top,
      origin: meta ? 'arc (MIT)' : 'original (MIT)',
      description: meta?.description ?? doc ?? `${name} ${kind}`,
      dependencies: [...dependencies].sort(),
      registryDependencies: [...registryDependencies].sort(),
      files: own,
    })
  }
  assertAcyclic(items)
  return items
}

function assertAcyclic(items) {
  const state = new Map()
  const visit = (name, trail) => {
    if (state.get(name) === 2) return
    if (state.get(name) === 1) throw new Error(`Circular registry dependency: ${[...trail, name].join(' -> ')}`)
    state.set(name, 1)
    for (const dep of items.get(name).registryDependencies) visit(dep, [...trail, name])
    state.set(name, 2)
  }
  for (const name of items.keys()) visit(name, [])
}

/** The shadcn registry-item JSON for one item. */
export function toShadcn(item) {
  return {
    $schema: 'https://ui.shadcn.com/schema/registry-item.json',
    name: item.name,
    type: item.kind === 'component' || item.kind === 'chart' ? 'registry:ui' : item.kind === 'foundation' ? 'registry:lib' : 'registry:block',
    title: item.name,
    description: item.description,
    dependencies: item.dependencies,
    registryDependencies: item.registryDependencies.map((d) => `${NAMESPACE}/${d}`),
    files: item.files.map((f) => ({ path: `src/${f}`, target: `@components/${TARGET}/${f}`, type: 'registry:component', content: read(f) })),
    meta: { kind: item.kind, category: item.category, origin: item.origin },
    ...(item.name === 'foundation' ? { docs: `Import @/components/${TARGET}/design-system/tokens/tokens.css once at your app root, or use the theme-provider item which does it for you.` } : {}),
  }
}

/** The item plus everything it depends on, each once, dependencies first. */
export function closure(items, names) {
  const seen = new Set()
  const out = []
  const visit = (name) => {
    if (seen.has(name)) return
    const item = items.get(name)
    if (!item) throw new Error(`Unknown item "${name}". Run "ui-system list ${name}" to search.`)
    seen.add(name)
    item.registryDependencies.forEach(visit)
    out.push(item)
  }
  names.forEach(visit)
  return out
}

export const exists = existsSync

// The locally installed design.how review skill is excluded from distribution.
export const isProjectSkill = (name) => name.startsWith('ui-') && name !== 'ui-review'

/** Every file of the /ui-system agent skills (instructions, references, scripts), as [path under skills/, content] pairs. */
export function skills() {
  const dir = path.join(root, '.agents/skills')
  const files = (at) => readdirSync(path.join(dir, at), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(`${at}/${e.name}`) : [`${at}/${e.name}`]))
  return readdirSync(dir)
    .filter(isProjectSkill)
    .flatMap(files)
    .map((file) => [file, readFileSync(path.join(dir, file), 'utf8').replace(/\r\n/g, '\n')])
}
