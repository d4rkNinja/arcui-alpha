// Shared browser helpers for the verification skills. Playwright is resolved from the project being checked.
import { createRequire } from 'node:module'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

export async function fromProject(name) {
  const require = createRequire(path.join(process.cwd(), 'package.json'))
  return import(pathToFileURL(require.resolve(name)).href)
}

export async function launch() {
  for (const name of ['@playwright/test', 'playwright']) {
    try {
      const mod = await fromProject(name)
      return await (mod.chromium ?? mod.default.chromium).launch()
    } catch (error) {
      if (!/Cannot find/.test(error.message)) throw error
    }
  }
  console.error('Playwright is not installed here. Run: npm i -D playwright @axe-core/playwright && npx playwright install chromium')
  process.exit(2)
}

/** Common flags: --base, --paths (or --items for this repository's preview pages), --themes, --densities, --widths, --out. */
export function options(defaults = {}) {
  const args = process.argv.slice(2)
  const value = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback)
  const list = (text) => text.split(',').filter(Boolean)
  const base = value('base', 'http://localhost:5173')
  const items = list(value('items', ''))
  return {
    base,
    routes: items.length ? items.map((n) => ({ name: n, path: `/#/preview/${n}` })) : list(value('paths', '/')).map((p) => ({ name: p.replace(/[^\w-]+/g, '-').replace(/^-|-$/g, '') || 'home', path: p })),
    themes: list(value('themes', defaults.themes ?? 'light,dark')),
    densities: list(value('densities', defaults.densities ?? 'default')),
    widths: list(value('widths', defaults.widths ?? '1024')).map(Number),
    height: Number(value('height', '800')),
    out: value('out', defaults.out ?? 'ui-review'),
  }
}

/** Opens a route and applies theme and density the way the ThemeProvider does: attributes on <html>. */
export async function open(browser, o, route, { theme, density, width }, extra = {}) {
  const page = await browser.newPage({ viewport: { width, height: o.height }, colorScheme: theme, reducedMotion: 'reduce', ...extra })
  const errors = []
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  page.on('pageerror', (e) => errors.push(e.message))
  const url = new URL(route.path, o.base)
  // This repository's preview pages read their theme from the hash.
  if (url.hash.startsWith('#/preview/')) url.hash += `${url.hash.includes('?') ? '&' : '?'}theme=${theme}&density=${density}&motion=reduced`
  await page.goto(url.href)
  await page.waitForLoadState('networkidle').catch(() => {})
  await page.waitForFunction(() => !document.querySelector('[data-preview-loading]'), null, { timeout: 20_000 }).catch(() => errors.push('did not finish loading'))
  await page.evaluate(([t, d]) => { document.documentElement.dataset.theme = t; document.documentElement.dataset.density = d }, [theme, density])
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(500)
  return { page, errors }
}
