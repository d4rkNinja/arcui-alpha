import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'

export function writeSkills(project, files, overwrite) {
  let written = 0
  const kept = []
  for (const base of ['.claude/skills', '.agents/skills']) {
    for (const [file, content] of files) {
      const destination = path.join(project, base, file)
      if (existsSync(destination)) {
        if (readFileSync(destination, 'utf8').replace(/\r\n/g, '\n') === content) continue
        if (!overwrite) {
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
  if (kept.length) console.log(`Kept ${kept.length} differing files. Review before using --overwrite:\n  ${kept.join('\n  ')}`)
}
