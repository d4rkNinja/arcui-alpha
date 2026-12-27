// Downloads every free (MIT) Arc item from the public registry and stores it locally,
// rewriting imports onto this repository's layout. Re-runnable: it overwrites vendored files only.
//   node scripts/vendor-arc.mjs
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { componentCategory, blockDomain } from './categories.mjs'
import { tokenize } from './tokenize.mjs'

// The vendored items have since been redesigned here. Running this replaces that work with the upstream files.
if (!process.argv.includes('--overwrite-local-design')) {
  console.error('vendor-arc replaces the redesigned vendored items with upstream files. Pass --overwrite-local-design to do it anyway, then review the diff.')
  process.exit(1)
}
const ORIGIN = 'https://uiarc.dev/r'
const get = async (url) => {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`${res.status} ${url}`)
  return res.json()
}

const catalog = await get(`${ORIGIN}/catalog.json`)
const free = catalog.items.filter((i) => i.tier === 'free')
const items = []
const queue = [...free]
await Promise.all(Array.from({ length: 8 }, async () => {
  while (queue.length) {
    const meta = queue.shift()
    items.push({ meta, json: await get(`${ORIGIN}/${meta.name}.json`) })
  }
}))
items.sort((a, b) => a.meta.name.localeCompare(b.meta.name))

/** Upstream target (without the @components/arc/ prefix) -> repository path under src/. */
function localPath(rel) {
  const [head, second, ...rest] = rel.split('/')
  if (head === 'motion-tokens.ts' || rel === 'lib/motion-tokens.ts') return 'design-system/motion/motion-tokens.ts'
  if (head === 'foundation.css') return 'design-system/tokens/tokens.css'
  if (head === 'lib') return `utilities/arc/${[second, ...rest].join('/')}`
  if (head === 'blocks') return `blocks/${blockDomain(second)}/${second}/${rest.join('/')}`
  const file = [second, ...rest].join('/')
  try {
    return `components/${componentCategory(head)}/${head}/${file}`
  } catch {
    return `blocks/${blockDomain(head)}/${head}/${file}`
  }
}

const fileMap = new Map() // upstream rel -> local rel
for (const { json } of items)
  for (const f of json.files) {
    const rel = f.target.replace('@components/arc/', '')
    fileMap.set(rel, localPath(rel))
  }
fileMap.set('motion-tokens.ts', localPath('motion-tokens.ts'))
fileMap.set('lib/motion-tokens.ts', localPath('lib/motion-tokens.ts'))
fileMap.set('foundation.css', localPath('foundation.css'))

const extensions = ['', '.ts', '.tsx']
function resolveUpstream(fromRel, spec) {
  const base = spec.startsWith('@/components/arc/')
    ? spec.slice('@/components/arc/'.length)
    : path.posix.normalize(path.posix.join(path.posix.dirname(fromRel), spec))
  for (const ext of extensions) if (fileMap.has(base + ext)) return base + ext
  return null
}

function toRelative(fromLocal, toLocal) {
  let r = path.posix.relative(path.posix.dirname(fromLocal), toLocal).replace(/\.tsx?$/, '')
  return r.startsWith('.') ? r : `./${r}`
}

function rewrite(source, upstreamRel, local) {
  let out = source.replace(/((?:from|import)\s+)(["'])((?:\.{1,2}\/|@\/components\/arc\/)[^"']+)\2/g, (all, kw, q, spec) => {
    const target = resolveUpstream(upstreamRel, spec)
    if (!target) throw new Error(`Unresolved import ${spec} in ${upstreamRel}`)
    return `${kw}${q}${toRelative(local, fileMap.get(target))}${q}`
  })
  // Route reduced-motion through the central preference hook (OS setting or in-app override).
  out = out.replace(/import\s*\{([^}]*)\}\s*from\s*(["'])motion\/react\2;?/g, (all, names) => {
    const list = names.split(',').map((n) => n.trim()).filter(Boolean)
    if (!list.includes('useReducedMotion')) return all
    const rest = list.filter((n) => n !== 'useReducedMotion')
    const hook = `import { useReducedMotion } from "${toRelative(local, 'hooks/use-reduced-motion.ts')}";`
    return rest.length ? `import { ${rest.join(', ')} } from "motion/react";\n${hook}` : hook
  })
  return out
}

const written = new Set()
const manifest = []
for (const { meta, json } of items) {
  const files = []
  for (const f of json.files) {
    const rel = f.target.replace('@components/arc/', '')
    const local = fileMap.get(rel)
    if (local.startsWith('design-system/')) continue // generated from our token source
    files.push(local)
    if (written.has(local)) continue
    written.add(local)
    const dest = path.join('src', local)
    await mkdir(path.dirname(dest), { recursive: true })
    const header = /\.tsx?$/.test(local) ? '// Vendored from Arc (https://uiarc.dev), MIT. See THIRD_PARTY_NOTICES.md.\n' : '/* Vendored from Arc (https://uiarc.dev), MIT. */\n'
    let content = /\.tsx?$/.test(local) ? rewrite(f.content, rel, local) : f.content
    // "use client" must stay the first statement.
    content = content.startsWith('"use client";') ? content.replace('"use client";', `"use client";\n${header.trimEnd()}`) : header + content
    await writeFile(dest, content)
  }
  manifest.push({
    name: meta.name,
    kind: meta.kind,
    title: meta.title,
    description: meta.description,
    category: meta.kind === 'block' ? blockDomain(meta.name) : componentCategory(meta.name),
    upstreamCategory: meta.category,
    files,
    dependencies: json.dependencies ?? [],
    exports: meta.exports ?? [],
    accessibility: meta.accessibility ?? [],
    motion: meta.motion ?? [],
    responsive: meta.responsive ?? [],
    whenToUse: meta.whenToUse ?? [],
    whenNotToUse: meta.whenNotToUse ?? [],
    usage: meta.usage ?? '',
  })
}

// Upstream CSS carries literal values; map them back onto our tokens.
tokenize([...written].map((local) => path.join('src', local)))

await mkdir('src/registry', { recursive: true })
await writeFile('src/registry/arc-free.json', JSON.stringify(manifest, null, 1))

// Names and public one-line descriptions only: the functional coverage checklist for Pro items.
const pro = catalog.items.filter((i) => i.tier === 'pro').map((i) => ({ name: i.name, kind: i.kind, category: i.category }))
await writeFile('src/registry/arc-pro-index.json', JSON.stringify(pro, null, 1))
const prev = await readFile('src/registry/arc-pro-index.json', 'utf8')
console.log(`vendored ${manifest.length} free items, ${written.size} files; indexed ${JSON.parse(prev).length} pro items`)
