// Mass visual audit: capture every item in the catalog, both themes, flag console errors and empty renders.
// Usage: node scripts/mass-audit.mjs [--theme light] [--concurrency 4] [--only name1,name2] [--kind component]
import { chromium } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'fs'

const args = process.argv.slice(2)
const get = (flag, fallback) => { const i = args.indexOf(flag); return i >= 0 ? args[i + 1] : fallback }
const theme = get('--theme', 'light')
const concurrency = parseInt(get('--concurrency', '4'))
const only = get('--only', '').split(',').filter(Boolean)
const kindFilter = get('--kind', '')

// read the catalog by evaluating it in the browser (it is a vite module graph)
const browser = await chromium.launch()
const probe = await browser.newPage()
await probe.goto('http://localhost:5173/', { waitUntil: 'networkidle' })
const catalog = await probe.evaluate(async () => {
  const mod = await import('/src/examples/catalog.ts')
  return mod.items.map((i) => ({ name: i.name, kind: i.kind, category: i.category }))
})
await probe.close()

let targets = catalog
if (only.length) targets = targets.filter((t) => only.includes(t.name))
if (kindFilter) targets = targets.filter((t) => t.kind === kindFilter)
mkdirSync(`evidence/shots/audit-${theme}`, { recursive: true })
console.log(`auditing ${targets.length} items (${theme})`)

const results = []
let index = 0
async function worker() {
  while (index < targets.length) {
    const item = targets[index++]
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
    const errors = []
    page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)))
    page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text().slice(0, 150)) })
    try {
      await page.goto(`http://localhost:5173/#/preview/${item.name}?theme=${theme}`, { waitUntil: 'networkidle', timeout: 15000 })
      await page.waitForTimeout(1200)
      const stats = await page.evaluate(() => {
        const stage = document.querySelector('main') ?? document.body
        const r = stage.getBoundingClientRect()
        const text = (stage.textContent ?? '').trim()
        return { height: r.height, width: r.width, textLength: text.length, children: stage.querySelectorAll('*').length }
      })
      await page.screenshot({ path: `evidence/shots/audit-${theme}/${item.name}.png` })
      results.push({ name: item.name, kind: item.kind, errors, ...stats })
    } catch (e) {
      results.push({ name: item.name, kind: item.kind, errors: ['navigation: ' + String(e).slice(0, 150)], height: 0, width: 0, textLength: 0, children: 0 })
    }
    await page.close()
    if (results.length % 25 === 0) console.log(`${results.length}/${targets.length}`)
  }
}
await Promise.all(Array.from({ length: concurrency }, worker))
writeFileSync(`evidence/audit-${theme}.json`, JSON.stringify(results, null, 1))
const failed = results.filter((r) => r.errors.length || r.children < 3)
console.log(`done. ${failed.length} flagged of ${results.length}`)
for (const f of failed.slice(0, 20)) console.log(' flagged:', f.name, f.errors[0] ?? `thin render (${f.children} nodes, ${f.textLength} chars)`)
await browser.close()
