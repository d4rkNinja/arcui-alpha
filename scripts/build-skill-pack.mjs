import { readFileSync } from 'node:fs'
import path from 'node:path'
import { zipSync, strToU8 } from 'fflate'
import { root } from '../cli/registry.mjs'

export function buildSkillPack(files) {
  const entries = Object.fromEntries(files.map(([file, content]) => [`skills/${file}`, strToU8(content)]))
  for (const file of ['scripts/skill-pack/README.md', 'scripts/skill-pack/install.mjs', 'cli/write-skills.mjs', 'LICENSE', 'THIRD_PARTY_NOTICES.md']) {
    entries[path.basename(file)] = readFileSync(path.join(root, file))
  }
  return zipSync(entries, { mtime: new Date(2000, 0, 1) })
}
