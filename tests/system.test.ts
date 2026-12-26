// @vitest-environment node
import { execFileSync } from 'node:child_process'
import { mkdtempSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { buildItems, closure, toShadcn } from '../cli/registry.mjs'
import { buildCss } from '../src/design-system/tokens/build-css'
import * as tokens from '../src/design-system/tokens/tokens'
import { type } from '../src/design-system/typography/type-styles'

const lf = (s: string) => s.replace(/\r\n/g, '\n')

describe('token source', () => {
  it('matches the committed tokens.css (run `npm run tokens` if this fails)', () => {
    expect(lf(readFileSync('src/design-system/tokens/tokens.css', 'utf8'))).toBe(lf(buildCss(tokens, type)))
  })
})

describe('registry', () => {
  const items = buildItems()
  it('owns every file exactly once and has no cycles or missing dependencies', () => {
    const files = [...items.values()].flatMap((i) => i.files)
    expect(new Set(files).size).toBe(files.length)
    for (const item of items.values()) for (const dep of item.registryDependencies) expect(items.has(dep)).toBe(true)
  })
  it('resolves the foundation and motion engine once for any set of items', () => {
    const names = closure(items, ['button', 'saas-app', 'analytics-dashboard']).map((i) => i.name)
    expect(names.filter((n) => n === 'foundation')).toHaveLength(1)
    expect(names.filter((n) => n === 'motion')).toHaveLength(1)
    expect(names.indexOf('foundation')).toBeLessThan(names.indexOf('button'))
  })
  it('emits installable shadcn items', () => {
    const json = toShadcn(items.get('button')!)
    expect(json.dependencies).toContain('motion')
    expect(json.registryDependencies).toContain('@ui-system/motion')
    expect(json.files.every((f) => f.target.startsWith('@components/ui-system/') && f.content.length > 0)).toBe(true)
  })
})

describe('cli', () => {
  it('copies items into a project, keeps local edits and rejects unknown names', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'ui-cli-'))
    writeFileSync(path.join(dir, 'package.json'), '{"name":"x","dependencies":{}}')
    const run = (...args: string[]) => execFileSync(process.execPath, ['cli/index.mjs', ...args, '--cwd', dir, '--no-install'], { encoding: 'utf8', stdio: 'pipe' })
    try {
      run('init')
      expect(existsSync(path.join(dir, '.claude/skills/ui-system/SKILL.md'))).toBe(true)
      expect(existsSync(path.join(dir, '.agents/skills/ui-charts/SKILL.md'))).toBe(true)
      expect(existsSync(path.join(dir, 'components/ui-system/design-system/themes/theme-provider.tsx'))).toBe(true)
      expect(readFileSync(path.join(dir, 'components.json'), 'utf8')).toContain('@ui-system')
      run('add', 'button')
      const file = path.join(dir, 'components/ui-system/components/actions/button/button.tsx')
      const system = path.join(dir, 'components/ui-system/design-system')
      const source = path.join(system, 'tokens/tokens.ts')
      writeFileSync(source, readFileSync(source, 'utf8').replace("control: '.875rem'", "control: '3px'"))
      run('tokens')
      expect(readFileSync(path.join(system, 'tokens/tokens.css'), 'utf8')).toContain('--radius-control: 3px;')
      writeFileSync(file, '// mine')
      expect(run('add', 'button')).toContain('locally changed')
      expect(readFileSync(file, 'utf8')).toBe('// mine')
      expect(() => run('add', 'nope')).toThrow()
      expect(() => run('add', 'button', '--dir', '../outside')).toThrow()
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  }, 30000)
})
