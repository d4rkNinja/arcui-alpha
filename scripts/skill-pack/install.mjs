import { readFileSync, readdirSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { writeSkills } from './write-skills.mjs'

const { values } = parseArgs({
  options: { cwd: { type: 'string' }, global: { type: 'boolean' }, overwrite: { type: 'boolean' } },
})
if (Boolean(values.cwd) === Boolean(values.global)) {
  console.error('Usage: node install.mjs (--cwd "project directory" | --global) [--overwrite]')
  process.exit(1)
}
const destination = values.global ? homedir() : path.resolve(values.cwd)
if (!statSync(destination).isDirectory()) throw new Error('Choose an existing directory')
const source = fileURLToPath(new URL('./skills/', import.meta.url))
const files = readdirSync(source, { recursive: true, withFileTypes: true })
  .filter(entry => entry.isFile() && /\.(md|mjs|yaml)$/.test(entry.name))
  .map(entry => {
    const file = path.join(entry.parentPath, entry.name)
    return [path.relative(source, file), readFileSync(file, 'utf8')]
  })
writeSkills(destination, files, values.overwrite)
