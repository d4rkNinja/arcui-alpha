#!/usr/bin/env node
// ui-system: initialise a project and add components, blocks or templates.
//   ui-system init [--template saas-app]
//   ui-system add button budget-variance
//   ui-system list chart
//   ui-system tokens        (after editing the installed tokens.ts)
import { spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { buildItems, closure, exists, skills, DEFAULT_REGISTRY, NAMESPACE, TARGET, toShadcn } from './registry.mjs'
import { writeCss } from './write-css.mjs'

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    cwd: { type: 'string', default: process.cwd() },
    dir: { type: 'string' },
    registry: { type: 'string', default: DEFAULT_REGISTRY },
    template: { type: 'string' },
    'no-install': { type: 'boolean', default: false },
    'no-skills': { type: 'boolean', default: false },
    overwrite: { type: 'boolean', default: false },
    help: { type: 'boolean', short: 'h', default: false },
  },
})

const [command, ...names] = positionals
const project = path.resolve(values.cwd)
const usage = `ui-system <command>

  init [--template <name>]   set up tokens, motion, theme provider and agent skills (optionally add a template)
  add <name...>              copy items and their dependencies into the project
  skills                     install missing agent skills, or refresh them with --overwrite
  list [query]               search items
  tokens                     regenerate tokens.css from your installed tokens.ts

  --cwd <dir>  --dir <components dir>  --registry <url>  --no-install  --no-skills  --overwrite`

function install(packages) {
  if (!packages.length) return
  const manifest = JSON.parse(readFileSync(path.join(project, 'package.json'), 'utf8'))
  const have = { ...manifest.dependencies, ...manifest.devDependencies }
  const missing = packages.filter((p) => !have[p])
  if (!missing.length) return
  if (values['no-install']) return console.log(`Install these packages: ${missing.join(' ')}`)
  const manager = exists(path.join(project, 'pnpm-lock.yaml')) ? 'pnpm' : exists(path.join(project, 'yarn.lock')) ? 'yarn' : 'npm'
  // Package names come from this repository's own sources; validate them anyway before they reach a shell.
  if (missing.some((p) => !/^(@[\w.-]+\/)?[\w.-]+$/.test(p))) throw new Error('Unexpected package name')
  const result = spawnSync(`${manager} ${manager === 'npm' ? 'install' : 'add'} ${missing.join(' ')}`, { cwd: project, stdio: 'inherit', shell: true })
  if (result.status !== 0) throw new Error(`${manager} failed to install ${missing.join(' ')}`)
}

const targetDir = () => path.resolve(project, values.dir ?? (exists(path.join(project, 'src')) ? `src/components/${TARGET}` : `components/${TARGET}`))

function copy(items, list) {
  const dir = targetDir()
  if (path.relative(project, dir).startsWith('..')) throw new Error('--dir must be inside the project')
  let written = 0
  const kept = []
  const packages = new Set()
  for (const item of closure(items, list)) {
    item.dependencies.forEach((d) => packages.add(d))
    for (const file of toShadcn(item).files) {
      const destination = path.join(dir, file.path.replace(/^src\//, ''))
      if (exists(destination) && !values.overwrite) {
        if (readFileSync(destination, 'utf8') !== file.content) kept.push(path.relative(project, destination))
        continue
      }
      mkdirSync(path.dirname(destination), { recursive: true })
      writeFileSync(destination, file.content)
      written++
    }
  }
  console.log(`Added ${list.join(', ')}: ${written} files in ${path.relative(project, dir) || '.'}`)
  if (kept.length) console.log(`Kept ${kept.length} locally changed files (use --overwrite to replace):\n  ${kept.join('\n  ')}`)
  install([...packages])
  return path.relative(project, dir).replaceAll('\\', '/')
}

function installSkills() {
  const files = skills()
  let written = 0
  const kept = []
  for (const base of ['.claude/skills', '.agents/skills']) {
    for (const [file, content] of files) {
      const destination = path.join(project, base, file)
      if (exists(destination)) {
        if (readFileSync(destination, 'utf8').replace(/\r\n/g, '\n') === content) continue
        if (!values.overwrite) {
          kept.push(path.relative(project, destination))
          continue
        }
      }
      written++
      mkdirSync(path.dirname(destination), { recursive: true })
      writeFileSync(destination, content)
    }
  }
  console.log(`Updated ${written} skill files across .claude/skills and .agents/skills`)
  if (kept.length) console.log(`Kept ${kept.length} differing files. Review before running skills --overwrite:\n  ${kept.join('\n  ')}`)
}

function register() {
  const file = path.join(project, 'components.json')
  const config = exists(file) ? JSON.parse(readFileSync(file, 'utf8')) : {
    $schema: 'https://ui.shadcn.com/schema.json', style: 'new-york', rsc: false, tsx: true,
    tailwind: { config: '', css: 'src/index.css', baseColor: 'neutral', cssVariables: true },
    aliases: { components: '@/components', utils: '@/lib/utils', ui: '@/components/ui', lib: '@/lib', hooks: '@/hooks' },
  }
  config.registries = { ...config.registries, [NAMESPACE]: `${values.registry.replace(/\/$/, '')}/{name}.json` }
  writeFileSync(file, `${JSON.stringify(config, null, 2)}\n`)
  console.log(`Registered ${NAMESPACE} in components.json`)
}

async function main() {
  if (values.help || !command) return console.log(usage)
  if (command === 'skills') return installSkills()
  if (command === 'tokens') {
    const system = path.join(targetDir(), 'design-system')
    if (!exists(path.join(system, 'tokens/tokens.ts'))) throw new Error(`No tokens in ${system}. Run "ui-system init" first.`)
    return console.log(`Wrote ${path.relative(project, await writeCss(system))}`)
  }
  const items = buildItems()
  if (command === 'list') {
    const query = (names[0] ?? '').toLowerCase()
    const found = [...items.values()].filter((i) => `${i.name} ${i.kind} ${i.category} ${i.description}`.toLowerCase().includes(query))
    for (const i of found) console.log(`${i.name.padEnd(28)} ${i.kind.padEnd(10)} ${i.description.slice(0, 80)}`)
    return console.log(`${found.length} items`)
  }
  if (!exists(path.join(project, 'package.json'))) throw new Error(`No package.json in ${project}. Create the app first, for example: npm create vite@latest`)
  if (command === 'init') {
    register()
    if (!values['no-skills']) installSkills()
    const dir = copy(items, ['theme-provider', ...(values.template ? [values.template] : [])])
    const at = `./${dir.replace(/^src\//, '')}`
    return console.log(`\nWrap your app:\n  import { ThemeProvider } from '${at}/design-system/themes/theme-provider'\n  <ThemeProvider><App /></ThemeProvider>`)
  }
  if (command === 'add') {
    if (!names.length) throw new Error('Name at least one item, for example: ui-system add button')
    return copy(items, names)
  }
  throw new Error(`Unknown command "${command}"\n\n${usage}`)
}

try {
  await main()
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
