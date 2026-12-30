// @vitest-environment node
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { unzipSync } from 'fflate'
import { buildItems, closure, skills, toShadcn } from '../cli/registry.mjs'
import { buildSkillPack } from '../scripts/build-skill-pack.mjs'
import { catalogueSkills, itemGuidance, referenceFiles } from '../scripts/build-skills.mjs'
import { buildCss } from '../src/design-system/tokens/build-css'
import * as tokens from '../src/design-system/tokens/tokens'
import { type } from '../src/design-system/typography/type-styles'

const lf = (s: string) => s.replace(/\r\n/g, '\n')

describe('token source', () => {
  it('matches the committed tokens.css (run `npm run tokens` if this fails)', () => {
    expect(lf(readFileSync('src/design-system/tokens/tokens.css', 'utf8'))).toBe(lf(buildCss(tokens, type)))
  })
})

describe('density', () => {
  it('keeps the spacing scale in order, so a larger step is never smaller', () => {
    const pixels = (value: string) => (value.endsWith('rem') ? parseFloat(value) * 16 : parseFloat(value))
    const order = Object.keys(tokens.space).sort((a, b) => pixels(tokens.space[a as unknown as keyof typeof tokens.space]) - pixels(tokens.space[b as unknown as keyof typeof tokens.space]))
    for (const [name, overrides] of Object.entries(tokens.density)) {
      const sizes = order.map((step) => pixels(overrides[`space-${step}`] ?? tokens.space[step as unknown as keyof typeof tokens.space]))
      expect(sizes, name).toEqual([...sizes].sort((a, b) => a - b))
    }
  })
})

describe('css modules', () => {
  it('uses only pure selectors, which Next.js requires (each needs a local class or id)', () => {
    const walk = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${dir}/${e.name}`) : e.name.endsWith('.module.css') ? [`${dir}/${e.name}`] : []))
    const impure: string[] = []
    for (const file of walk('src')) {
      const css = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
      // Prelude of every rule block, with the blocks that enclose it.
      const stack: string[] = []
      let start = 0
      for (let i = 0; i < css.length; i++) {
        if (css[i] === ';') start = i + 1
        if (css[i] === '}') { stack.pop(); start = i + 1 }
        if (css[i] !== '{') continue
        const prelude = css.slice(start, i).trim()
        start = i + 1
        // Keyframe steps and rules nested inside a styled rule are already scoped.
        const scoped = stack.some((p) => p.startsWith('@keyframes') || !p.startsWith('@'))
        stack.push(prelude)
        if (scoped || prelude.startsWith('@')) continue
        // Split the list at top level commas only: `:is(a, b)` is one selector.
        const selectors = ['']
        let depth = 0
        for (const char of prelude) {
          if (char === '(' || char === '[') depth++
          if (char === ')' || char === ']') depth--
          if (char === ',' && !depth) selectors.push('')
          else selectors[selectors.length - 1] += char
        }
        for (const selector of selectors) {
          const local = selector.replace(/:global\((?:[^()]|\([^()]*\))*\)/g, '').replace(/\[[^\]]*\]/g, '')
          if (!/[.#]-?[_a-zA-Z]/.test(local)) impure.push(`${file}: ${selector.trim()}`)
        }
      }
    }
    expect(impure).toEqual([])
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
    const names = closure(items, ['button', 'saas-app', 'budget-variance']).map((i) => i.name)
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

describe('catalogue skills', () => {
  it('installs the complete offline pack outside the repository', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'ui pack '))
    try {
      const files = skills()
      const archive = unzipSync(buildSkillPack(files))
      for (const [name, data] of Object.entries(archive)) {
        expect(name).not.toContain('ui-review/')
        const file = path.join(dir, 'download', name)
        mkdirSync(path.dirname(file), { recursive: true })
        writeFileSync(file, data)
      }
      const project = path.join(dir, 'sample app')
      mkdirSync(project)
      const install = (...args: string[]) => execFileSync(process.execPath, [path.join(dir, 'download/install.mjs'), ...args], {
        cwd: dir, env: { ...process.env, HOME: dir, USERPROFILE: dir },
      })
      install('--cwd', project)
      install('--global')
      for (const target of [project, dir]) {
        for (const agent of ['.agents', '.claude']) {
          for (const [file, content] of files) {
            expect(readFileSync(path.join(target, agent, 'skills', file), 'utf8')).toBe(content)
          }
        }
      }
      const custom = path.join(project, '.agents/skills/ui-system/SKILL.md')
      writeFileSync(custom, 'local instructions')
      install('--cwd', project)
      expect(readFileSync(custom, 'utf8')).toBe('local instructions')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  }, 30000)
  it('says when to use every item (add it to src/registry/use-cases.json)', () => {
    expect(itemGuidance().filter((i) => !i.use || !i.avoid).map((i) => i.name)).toEqual([])
  })
  it('matches the committed skill files (run `npm run skills` if this fails)', () => {
    for (const [name, content] of catalogueSkills())
      for (const base of ['.agents/skills', '.claude/skills']) expect(lf(readFileSync(`${base}/${name}/SKILL.md`, 'utf8'))).toBe(content)
  })
  it('keeps one up to date reference per item (run `npm run skills` if this fails)', () => {
    const stale: string[] = []
    for (const [skill, files] of referenceFiles())
      for (const [file, content] of files) for (const base of ['.agents', '.claude']) {
        const at = `${base}/skills/${skill}/references/${file}`
        if (!existsSync(at) || lf(readFileSync(at, 'utf8')) !== content) stale.push(at)
      }
    expect(stale).toEqual([])
  })
  it('routes new disclosures and filters to installed, actionable examples', () => {
    const references = referenceFiles().get('ui-catalog-components')!
    const discovery = readFileSync('.agents/skills/ui-discovery/SKILL.md', 'utf8')
    for (const [id, detail] of Object.entries({
      'design-sync-card': "['Alice', 'Bob', 'Charlie', 'David']",
      'product-showcase-card': 'onQuantityChange={setQuantity}',
      'weather-forecast-card': 'initialUnit="C"',
      'expandable-screen': '{form}',
      'filter-toolbar': 'chip.values',
      'filter-builder': 'defaultRows={[]}',
    })) {
      expect(discovery).toContain(`../ui-catalog-components/references/${id}.md`)
      expect(references.get(`${id}.md`)).toContain(detail)
    }
  })
  it('tells every agent which subskills exist', () => {
    const master = readFileSync('.agents/skills/ui-system/SKILL.md', 'utf8')
    const unlisted = readdirSync('.agents/skills').filter((n) => n.startsWith('ui-') && n !== 'ui-system' && !master.includes(n))
    expect(unlisted).toEqual([])
  })
})

describe('cli', () => {
  it('refreshes only project skills and preserves custom guidance unless overwrite is explicit', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'ui-skills-'))
    const install = (...args: string[]) => execFileSync(process.execPath, ['cli/index.mjs', 'skills', '--cwd', dir, ...args])
    try {
      install()
      expect(readdirSync(dir).sort()).toEqual(['.agents', '.claude'])
      const original = readFileSync('.agents/skills/ui-navigation/SKILL.md', 'utf8').replace(/\r\n/g, '\n')
      for (const base of ['.agents', '.claude']) {
        const folder = path.join(dir, base, 'skills')
        expect(existsSync(path.join(folder, 'ui-review'))).toBe(false)
        expect(existsSync(path.join(folder, 'ui-catalog-blocks/references/sidebar-shell.md'))).toBe(true)
        expect(readFileSync(path.join(folder, 'ui-navigation/SKILL.md'), 'utf8')).toBe(original)
      }
      const local = path.join(dir, '.agents/skills/ui-navigation/SKILL.md')
      const custom = path.join(dir, '.agents/skills/ui-navigation/local.md')
      writeFileSync(local, 'custom instructions')
      writeFileSync(custom, 'project notes')
      install()
      expect(readFileSync(local, 'utf8')).toBe('custom instructions')
      install('--overwrite')
      expect(readFileSync(local, 'utf8')).toBe(original)
      expect(readFileSync(custom, 'utf8')).toBe('project notes')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  }, 30000)

  it('copies items into a project, keeps local edits and rejects unknown names', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'ui-cli-'))
    writeFileSync(path.join(dir, 'package.json'), '{"name":"x","dependencies":{}}')
    const run = (...args: string[]) => execFileSync(process.execPath, ['cli/index.mjs', ...args, '--cwd', dir, '--no-install'], { encoding: 'utf8', stdio: 'pipe' })
    try {
      run('init')
      expect(existsSync(path.join(dir, '.claude/skills/ui-system/SKILL.md'))).toBe(true)
      expect(existsSync(path.join(dir, '.agents/skills/ui-charts/SKILL.md'))).toBe(true)
      expect(existsSync(path.join(dir, '.agents/skills/ui-catalog-components/references/button.md'))).toBe(true)
      expect(existsSync(path.join(dir, '.agents/skills/ui-verify-tokens/scripts/check-tokens.mjs'))).toBe(true)
      expect(existsSync(path.join(dir, 'components/ui-system/design-system/themes/theme-provider.tsx'))).toBe(true)
      expect(readFileSync(path.join(dir, 'components.json'), 'utf8')).toContain('@ui-system')
      run('add', 'button')
      const file = path.join(dir, 'components/ui-system/components/actions/button/button.tsx')
      const system = path.join(dir, 'components/ui-system/design-system')
      const source = path.join(system, 'tokens/tokens.ts')
      writeFileSync(source, readFileSync(source, 'utf8').replace("control: '.625rem'", "control: '3px'"))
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
