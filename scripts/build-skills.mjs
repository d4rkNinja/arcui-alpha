// Writes the catalogue skills and one reference file per item. Run with `npm run skills`.
// Guidance comes from arc-free.json, use-cases.json and patterns.json. Props, tokens, motion and composition are read
// from the source itself, so a reference cannot drift from the code it describes.
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { buildItems, isProjectSkill, root, skills } from '../cli/registry.mjs'
import { docComment, parseProps } from '../src/documentation/props.ts'

const read = (file) => JSON.parse(readFileSync(path.join(root, 'src/registry', file), 'utf8'))
const source = (file) => readFileSync(path.join(root, 'src', file), 'utf8').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n')
const human = (word) => word.replace(/-/g, ' ').replace(/^ai$/, 'AI').replace(/^crm$/, 'CRM').replace(/^./, (c) => c.toUpperCase())
const pascal = (s) => s.split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join('')
const code = (list) => list.map((v) => `\`${v}\``).join(', ')

const catalogues = [
  {
    name: 'ui-catalog-components',
    title: 'Components and charts',
    description: 'When to use each @ui-system component and chart, and what to pick instead. Search it by item id after ui-discovery narrows the choice.',
    kinds: ['component', 'chart'],
  },
  {
    name: 'ui-catalog-blocks',
    title: 'Blocks and templates',
    description: 'When to use each @ui-system block and starter template, and what to pick instead. Search it by item id after ui-discovery narrows the choice.',
    kinds: ['block', 'template'],
  },
]
const catalogueOf = (kind) => catalogues.find((c) => c.kinds.includes(kind))

/** Every component, chart, block and template with its guidance. */
export function itemGuidance(items = buildItems()) {
  const arc = new Map(read('arc-free.json').map((i) => [i.name, i]))
  const written = read('use-cases.json')
  return [...items.values()]
    .filter((i) => catalogueOf(i.kind))
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((i) => {
      const upstream = arc.get(i.name)
      const use = upstream?.whenToUse?.length ? upstream.whenToUse.slice(0, 2).join(' ') : written[i.name]?.use
      const avoid = upstream?.whenNotToUse?.length ? upstream.whenNotToUse.slice(0, 2).join(' ') : written[i.name]?.avoid
      return { name: i.name, kind: i.kind, category: i.category, use, avoid }
    })
}

/** Tokens that change with density, so a reference can say which part follows it. */
const DENSITY = /^--(control-height|button-height|field-height|tab-height|menu-item-height|nav-item-height|row-height|table-row-height|table-head-height|card-pad|dialog-pad|chip-height|avatar-size|check-size|switch-|slider-|space-(3|4|5|6|7|8|9|10|11|12|14|16|20|24)\b|radius-(control|panel|surface))/

function facts(item) {
  const scripts = item.files.filter((f) => /\.tsx?$/.test(f))
  const tsx = scripts.map(source).join('\n')
  const css = item.files.filter((f) => f.endsWith('.css')).map(source).join('\n')
  const tokens = [...new Set([...`${css}\n${tsx}`.matchAll(/var\((--[a-z][\w-]*)/g)].map((m) => m[1]))]
  const named = new RegExp('^--(accent|surface|foreground|text-muted|text-secondary|ring|border-strong|shadow-|radius-(control|panel|surface)|field-|menu-|tab-|table-|card-|dialog-|control-height|button-|row-height|nav-item|indicator-|chip-|check-|switch-|slider-|success|warning|danger|series-)')
  const presetImport = [...tsx.matchAll(/import\s*\{([^}]*)\}\s*from\s*['"][^'"]*motion\/presets['"]/g)].flatMap((m) => m[1].split(',')).map((s) => s.trim()).filter(Boolean)
  const motion = []
  if (/<ElasticIndicator\b/.test(tsx)) motion.push('A travelling `ElasticIndicator` marks the selection.')
  if (/<GlideHighlight\b/.test(tsx)) motion.push('A `GlideHighlight` follows the pointer and keyboard between rows.')
  if (presetImport.length) motion.push(`Presets: ${code([...new Set(presetImport)].sort())}.`)
  if (/from ['"]motion\/react['"]/.test(tsx) && /AnimatePresence/.test(tsx)) motion.push('Entrances and exits are animated and can be interrupted.')
  if (/layout(Id)?[={ ]/.test(tsx) && /motion\./.test(tsx)) motion.push('Position and size changes are animated with shared layout.')
  if (/@keyframes|transition\s*:/.test(css)) motion.push('State changes also transition in CSS with the motion tokens.')
  if (motion.length && /useReducedMotion|prefers-reduced-motion/.test(`${tsx}\n${css}`)) motion.push('Has an explicit reduced motion branch.')
  const responsive = []
  if (/@container/.test(css)) responsive.push('Adapts to its container width.')
  if (/@media[^{]*(max|min)-width/.test(css)) responsive.push('Has breakpoints for narrow screens.')
  if (/pointer:\s*coarse/.test(css)) responsive.push('Grows targets to 44px on touch screens.')
  const keys = [...new Set([...tsx.matchAll(/\.key\s*===?\s*['"](ArrowUp|ArrowDown|ArrowLeft|ArrowRight|Enter|Escape|Home|End| )['"]/g)].map((m) => (m[1] === ' ' ? 'Space' : m[1])))]
  const a11y = []
  if (/@radix-ui\/react-/.test(tsx)) a11y.push('Built on Radix primitives for focus and keyboard behaviour.')
  if (keys.length) a11y.push(`Handles ${code(keys)}.`)
  if (/role=["'](status|alert)["']|aria-live/.test(tsx)) a11y.push('Announces results to screen readers.')
  return { tokens: tokens.filter((t) => named.test(t)).sort(), density: tokens.filter((t) => DENSITY.test(t)).sort(), motion, responsive, a11y }
}

/** `references/<name>.md` for every item: skill folder name -> Map(file -> content). */
export function referenceFiles(items = buildItems()) {
  const arc = new Map(read('arc-free.json').map((i) => [i.name, i]))
  const patterns = read('patterns.json')
  const guidance = new Map(itemGuidance(items).map((i) => [i.name, i]))
  const usedBy = new Map()
  for (const item of items.values()) for (const dep of item.registryDependencies) usedBy.set(dep, [...(usedBy.get(dep) ?? []), item.name])
  const files = new Map(catalogues.map((c) => [c.name, new Map()]))

  for (const item of items.values()) {
    const catalogue = catalogueOf(item.kind)
    if (!catalogue) continue
    const main = item.files.find((f) => f.endsWith(`/${item.name}.tsx`)) ?? item.files.find((f) => f.endsWith('.tsx'))
    const text = main ? source(main) : ''
    const upstream = arc.get(item.name)
    const g = guidance.get(item.name)
    // The summary, keyboard behavior and size transition live in the shared card.
    const card = item.registryDependencies.includes('expandable-card') && items.get('expandable-card')
    const fact = facts(card ? { ...item, files: [...item.files, ...card.files] } : item)
    if (card || item.name === 'expandable-card') {
      fact.motion.unshift('Width and natural height follow the same spring. The page grows with the details.')
      fact.a11y.push('Enter or Space toggles the header. Escape closes the details and returns focus to the header.')
    }
    const exported = [...text.matchAll(/^export (?:default )?(?:function|const) ([A-Z]\w*)/gm)].map((m) => m[1])
    const name = exported.includes(pascal(item.name)) ? pascal(item.name) : (exported.find((e) => !e.endsWith('Demo')) ?? pascal(item.name))
    const names = [...new Set([name, ...exported.filter((e) => !e.endsWith('Demo'))])]
    const importPath = main ? `./components/ui-system/${main.replace(/\.tsx$/, '')}` : ''

    const props = names.slice(0, 4).flatMap((component) => {
      const list = parseProps(text, component)
      return list.length ? [{ component, list }] : []
    })
    const cell = (v) => String(v).replace(/\|/g, '\\|')
    const defaultCell = (value) => {
      if (!value) return ''
      const fence = value.includes('`') ? '``' : '`'
      return fence + cell(value) + fence
    }
    const propTables = props.map(({ component, list }) =>
      `### ${component}\n\n| Prop | Type | Default | Notes |\n| --- | --- | --- | --- |\n${list.map((p) => `| \`${p.name}\`${p.optional ? '' : ' (required)'} | \`${cell(p.type)}\` | ${defaultCell(p.defaultValue)} | ${cell(p.note ?? '')} |`).join('\n')}`)
    const variants = props.flatMap(({ list }) =>
      list.filter((p) => /^(variant|size|tone|layout|placement|side|orientation|status)$/.test(p.name)).map((p) => `- \`${p.name}\`: \`${p.type}\``))

    const required = props[0]?.list.filter((p) => !p.optional).map((p) => p.name) ?? []
    const upstreamExample = upstream?.usage?.replace(/@\/components\/arc\/([\w-]+)\/([\w-]+)/g, (all, dir, file) => {
      const found = items.get(dir)?.files.find((f) => f.endsWith(`/${file}.tsx`))
      return found ? `./components/ui-system/${found.replace(/\.tsx$/, '')}` : all
    })
    const pattern = patterns.items?.[item.name] ?? patterns[item.kind === 'block' || item.kind === 'template' ? item.kind : item.category] ?? patterns.special
    const sample = pattern.example ?? `// Renders with built in sample data. Replace it through the props below.\n<${name}${required.map((r) => ` ${r}={${r}}`).join('')} />`
    const example = item.kind === 'block' || item.kind === 'template' || item.origin.startsWith('original')
      ? `import { ${name} } from '${importPath}'\n\n${sample}`
      : (upstreamExample ?? `import { ${name} } from '${importPath}'`)

    const parts = item.registryDependencies.filter((d) => catalogueOf(items.get(d)?.kind)).sort()
    const users = (usedBy.get(item.name) ?? []).filter((u) => catalogueOf(items.get(u)?.kind)).sort()
    const section = (title, lines) => (lines.length ? `\n## ${title}\n\n${lines.join('\n')}\n` : '')
    const bullets = (list) => list.map((l) => `- ${l}`)
    const summary = upstream?.description ?? docComment(text, name) ?? item.description

    files.get(catalogue.name).set(`${item.name}.md`, `<!-- Generated by scripts/build-skills.mjs. Do not edit. -->
# ${item.name}

${summary}

${human(item.category)} ${item.kind}. Install: \`npx shadcn@latest add @ui-system/${item.name}\`. Source: \`${main ?? item.files[0]}\`.

## When to use

${g?.use ?? ''}
${g?.avoid ? `\n**Not for:** ${g.avoid}\n` : ''}
## Example

\`\`\`tsx
${example}
\`\`\`
${section('Variants', [...new Set(variants)])}${propTables.length ? `\n## Props\n\n${propTables.join('\n\n')}\n` : ''}${section('Composition', [pattern.compose, ...(parts.length ? [`\nBuilt from: ${code(parts)}.`] : []), ...(users.length ? [`${parts.length ? '' : '\n'}Used by: ${code(users.slice(0, 12))}${users.length > 12 ? ` and ${users.length - 12} more` : ''}.`] : [])])}${section('Tokens', fact.tokens.length ? [code(fact.tokens)] : [])}${section('Density', fact.density.length ? [`Follows the density mode through ${code(fact.density)}.`] : ['Sizes are fixed artwork or inherit from its container.'])}${section('Motion', bullets(fact.motion))}${section('Accessibility', bullets([...(upstream?.accessibility ?? []), ...fact.a11y]))}${section('Responsive', bullets(fact.responsive))}${section('Anti-patterns', bullets(pattern.avoid))}`)
  }
  return files
}

/** Skill name -> SKILL.md content. */
export function catalogueSkills(items = buildItems()) {
  const guidance = itemGuidance(items)
  return catalogues.map((c) => {
    const own = guidance.filter((i) => c.kinds.includes(i.kind))
    const groups = [...new Set(own.map((i) => `${i.kind}/${i.category}`))].sort()
    const sections = groups.map((group) => {
      const [kind, category] = group.split('/')
      const title = kind === 'template' ? 'Templates' : kind === 'chart' ? 'Charts' : `${human(category)} ${kind}s`
      const lines = own.filter((i) => `${i.kind}/${i.category}` === group).map((i) => `- \`${i.name}\`: ${i.use}${i.avoid ? ` Avoid: ${i.avoid}` : ''}`)
      return `## ${title}\n\n${lines.join('\n')}`
    })
    return [c.name, `---\nname: ${c.name}\ndescription: ${c.description}\n---\n\n<!-- Generated by scripts/build-skills.mjs. Edit src/registry/use-cases.json, then run \`npm run skills\`. -->\n\n# ${c.title}: when to use each\n\nThis file is long. Search it for an item id or a category heading; do not read it from top to bottom. \`ui-discovery\` maps a job to ids, this file says whether an id fits.\n\nOnce you have chosen an item, read \`references/<id>.md\` in this folder for its example, variants, props, composition, tokens, density, motion, accessibility and anti-patterns.\n\n${sections.join('\n\n')}\n`]
  })
}

/** `.claude/skills` mirrors `.agents/skills`, so tools that only look in one place find the same files. */
function mirror(from, to) {
  mkdirSync(to, { recursive: true })
  for (const entry of readdirSync(from, { withFileTypes: true })) {
    const a = path.join(from, entry.name)
    const b = path.join(to, entry.name)
    if (entry.isDirectory()) mirror(a, b)
    else writeFileSync(b, readFileSync(a))
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const items = buildItems()
  const missing = itemGuidance(items).filter((i) => !i.use)
  if (missing.length) throw new Error(`No use case for: ${missing.map((i) => i.name).join(', ')}. Add them to src/registry/use-cases.json.`)
  const agents = path.join(root, '.agents/skills')
  const references = referenceFiles(items)
  for (const [name, content] of catalogueSkills(items)) {
    const dir = path.join(agents, name)
    rmSync(path.join(dir, 'references'), { recursive: true, force: true })
    mkdirSync(path.join(dir, 'references'), { recursive: true })
    writeFileSync(path.join(dir, 'SKILL.md'), content)
    for (const [file, text] of references.get(name)) writeFileSync(path.join(dir, 'references', file), text)
    console.log(`${name}: ${content.length} characters, ${references.get(name).size} references`)
  }
  for (const name of readdirSync(agents).filter(isProjectSkill)) {
    rmSync(path.join(root, '.claude/skills', name), { recursive: true, force: true })
    mirror(path.join(agents, name), path.join(root, '.claude/skills', name))
  }
  const standalone = path.join(root, 'skills/arc-ui')
  rmSync(path.join(standalone, 'references'), { recursive: true, force: true })
  for (const [file, content] of standaloneSkill(skills())) {
    const dest = path.join(standalone, file)
    mkdirSync(path.dirname(dest), { recursive: true })
    writeFileSync(dest, content)
  }
}

// skills.sh installs a single directory. Preserve relative guide and script links.
export function standaloneSkill(files) {
  const result = new Map()
  for (const [file, content] of files) {
    if (file === 'ui-system/SKILL.md') {
      result.set('SKILL.md', content
        .replace('name: ui-system', 'name: arc-ui')
        .replace(/^description: .+$/m, 'description: Build accessible React interfaces with the Arc UI @ui-system registry. Use for component selection, animated cards, filter toolbars, dashboards, forms, navigation, responsive layouts and UI verification.')
        .replace('# UI system orchestrator', '# Arc UI')
        .replace(/^Each subskill .+$/m, 'Read each matching guide at `references/<name>/guide.md` relative to this file. Resolve links inside guides from their own folders. The registry is https://d4rkninja.github.io/arcui-alpha/r.')
        .replace(/init` when setup is needed\..+/, 'init --no-skills` when setup is needed. This installation already includes all guides.')
        .replace('`ui-system add <name>`', '`npx github:d4rkNinja/arcui-alpha add <name>`')
        .replace('the parent directory of this skill', 'the `references/` directory of this skill')
        .replace('paths relative to the skills folder', 'paths relative to references/'))
    } else if (file === 'ui-system/agents/openai.yaml') {
      result.set('agents/openai.yaml', content.replace('UI system', 'Arc UI').replace('$ui-system', '$arc-ui'))
    } else if (!file.includes('/agents/')) {
      const dest = 'references/' + file.replace(/\/SKILL\.md$/, '/guide.md')
      result.set(dest, content.replaceAll('/SKILL.md)', '/guide.md)'))
    }
  }
  return result
}
