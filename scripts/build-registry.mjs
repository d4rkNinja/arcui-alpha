// Writes public/r/*.json (shadcn registry) from src/. Run with `npm run registry`.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { buildItems, root, skills, toShadcn, DEFAULT_REGISTRY } from '../cli/registry.mjs'

const out = path.join(root, 'public/r')
rmSync(out, { recursive: true, force: true })
mkdirSync(out, { recursive: true })
const items = buildItems()
for (const item of items.values()) writeFileSync(path.join(out, `${item.name}.json`), JSON.stringify(toShadcn(item), null, 1))

const index = [...items.values()].sort((a, b) => a.name.localeCompare(b.name))
writeFileSync(path.join(out, 'registry.json'), JSON.stringify({
  $schema: 'https://ui.shadcn.com/schema/registry.json',
  name: 'ui-system',
  homepage: DEFAULT_REGISTRY.replace(/\/r$/, ''),
  items: index.map((i) => { const { files, ...rest } = toShadcn(i); return { ...rest, files: files.map(({ path, target, type }) => ({ path, target, type })) } }),
}, null, 1))
writeFileSync(path.join(out, 'index.json'), JSON.stringify(index.map(({ name, kind, category, description }) => ({ name, kind, category, description })), null, 1))
// The agent skills as a plain file item: npx shadcn add @ui-system/ui-system-skill
writeFileSync(path.join(out, 'ui-system-skill.json'), JSON.stringify({
  $schema: 'https://ui.shadcn.com/schema/registry-item.json',
  name: 'ui-system-skill',
  type: 'registry:file',
  description: 'The /ui-system agent skill and its supporting skills.',
  files: skills().map(([name, content]) => ({ path: `skills/${name}/SKILL.md`, target: `~/.claude/skills/${name}/SKILL.md`, type: 'registry:file', content })),
}, null, 1))
console.log(`registry: ${items.size} items and the skill file item`)
