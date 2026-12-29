// Captures the public UIArc demo and our preview for catalogue items, for side by side review.
// Only public demo pages are loaded and screenshotted; no reference source is read.
//
//   node scripts/capture-compare.mjs [names...] [--only ref|ours] [--theme dark] [--width 1280]
//        [--density compact] [--base http://localhost:5173] [--workers 8] [--skip-existing]
//
// Writes evidence/compare/<name>/{ref,ours}-<theme>-<width>.png and, for references, ref-info.json
// listing the controls found in the demo so reviewers know what to interact with.
import { chromium } from '@playwright/test'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'

const args = process.argv.slice(2)
const flags = ['--only', '--theme', '--width', '--density', '--base', '--workers']
const get = (flag, fallback) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : fallback)
const only = get('--only')
const theme = get('--theme', 'light')
const width = Number(get('--width', '1280'))
const density = get('--density', 'default')
const base = get('--base', 'http://localhost:5173')
const workers = Number(get('--workers', '8'))
const skip = args.includes('--skip-existing')
const named = args.filter((a, i) => !a.startsWith('--') && !flags.includes(args[i - 1]))

const catalog = await (await fetch('https://uiarc.dev/r/catalog.json')).json()
const alternatives = JSON.parse(readFileSync('src/registry/alternatives.json', 'utf8'))
const byName = new Map(catalog.items.map((i) => [i.name, i]))
const localName = (name) =>
  alternatives[name] ?? (name.startsWith('theme-switch-') ? 'theme-switch' : name)

const names = named.length ? named : catalog.items.map((i) => i.name)
const jobs = names.flatMap((name) => (only ? [only] : ['ref', 'ours']).map((side) => ({ name, side })))

const browser = await chromium.launch()
const failures = []

async function capture({ name, side }) {
  const dir = `evidence/compare/${name}`
  const out = `${dir}/${side}-${theme}-${width}${density === 'default' ? '' : `-${density}`}.png`
  if (skip && existsSync(out)) return
  const item = byName.get(name)
  if (side === 'ref' && !item) return
  mkdirSync(dir, { recursive: true })
  const context = await browser.newContext({ viewport: { width, height: 900 }, colorScheme: theme })
  const page = await context.newPage()
  try {
    if (side === 'ref') {
      await page.addInitScript((t) => localStorage.setItem('theme', t), theme)
      await page.goto(item.docs, { waitUntil: 'load', timeout: 45_000 })
      await page.evaluate((t) => (document.documentElement.dataset.theme = t), theme)
      const shell = page.locator('[class*="preview-shell_shell"]').first()
      const target = (await shell.count()) ? shell : page.locator('[class*="previewSection"]').first()
      await target.scrollIntoViewIfNeeded({ timeout: 15_000 })
      await page.waitForTimeout(2500)
      await target.screenshot({ path: out })
      const controls = await target.evaluate((root) =>
        [...root.querySelectorAll('button,a,input,textarea,select,[role],[tabindex]')]
          .map((e) => `${e.getAttribute('role') ?? e.tagName.toLowerCase()}: ${(e.getAttribute('aria-label') ?? e.textContent ?? '').trim().slice(0, 50)}`)
          .slice(0, 80),
      )
      writeFileSync(`${dir}/ref-info.json`, JSON.stringify({ url: item.docs, markdown: item.markdown, tier: item.tier, controls }, null, 1))
    } else {
      const local = localName(name)
      await page.goto(`${base}/#/preview/${local}?theme=${theme}&density=${density}`, { waitUntil: 'load' })
      await page.evaluate(([t, d]) => Object.assign(document.documentElement.dataset, { theme: t, density: d }), [theme, density])
      await page.waitForFunction(() => document.querySelector('main') && !document.querySelector('[data-preview-loading]'), null, { timeout: 60_000 })
      await page.evaluate(() => document.fonts.ready)
      await page.waitForTimeout(1600)
      await page.screenshot({ path: out })
    }
  } catch (error) {
    failures.push(`${side} ${name}: ${error.message.split('\n')[0]}`)
  } finally {
    await context.close()
  }
}

let next = 0
await Promise.all(Array.from({ length: workers }, async () => {
  while (next < jobs.length) await capture(jobs[next++])
}))
await browser.close()
console.log(`captured ${jobs.length - failures.length}/${jobs.length}`)
if (failures.length) console.log(failures.join('\n'))
