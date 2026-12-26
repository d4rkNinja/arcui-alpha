// Authoring helper: splits a bundle with "//// path" marker lines into files.
import { mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import path from 'node:path'

for (const bundle of process.argv.slice(2)) {
  const parts = readFileSync(bundle, 'utf8').replace(/\r\n/g, '\n').split(/^\/\/\/\/ (.+)$/m)
  for (let i = 1; i < parts.length; i += 2) {
    const file = parts[i].trim()
    mkdirSync(path.dirname(file), { recursive: true })
    writeFileSync(file, parts[i + 1].replace(/^\n+/, '').replace(/\n+$/, '') + '\n')
  }
  unlinkSync(bundle)
  console.log(`${bundle}: ${(parts.length - 1) / 2} files`)
}
