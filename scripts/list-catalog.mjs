// Writes the docs catalogue (name, kind, category, ai, path) to documentation/audit/catalog.json.
// Needs the dev server: node scripts/list-catalog.mjs [--base http://localhost:5173]
import { chromium } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'

const i = process.argv.indexOf('--base')
const base = i >= 0 ? process.argv[i + 1] : 'http://localhost:5173'
const browser = await chromium.launch()
const page = await browser.newPage()
await page.goto(`${base}/`, { waitUntil: 'load' })
const catalog = await page.evaluate(async () => {
  const mod = await import('/src/examples/catalog.ts')
  return mod.items.map(({ name, kind, category, ai, path }) => ({ name, kind, category, ai, path }))
})
await browser.close()
mkdirSync('documentation/audit', { recursive: true })
writeFileSync('documentation/audit/catalog.json', `${JSON.stringify(catalog, null, 1)}\n`)
console.log(`${catalog.length} items`)
