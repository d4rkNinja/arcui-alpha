// Batch capture item previews. Usage: node scripts/survey.mjs name1 name2 ... [--theme dark] [--density compact]
import { chromium } from '@playwright/test'
import { mkdirSync } from 'fs'

const args = process.argv.slice(2)
const get = (flag, fallback) => { const i = args.indexOf(flag); return i >= 0 ? args[i + 1] : fallback }
const theme = get('--theme', 'light')
const density = get('--density', 'default')
const width = parseInt(get('--width', '1280'))
const names = args.filter((a, i) => !a.startsWith('--') && (i === 0 || args[i - 1] !== '--theme' && args[i - 1] !== '--density' && args[i - 1] !== '--width'))
mkdirSync('evidence/shots/survey', { recursive: true })

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width, height: 800 } })
const errors = []
for (const name of names) {
  const q = new URLSearchParams({ theme, density })
  await page.goto(`http://localhost:5173/#/preview/${name}?${q}`, { waitUntil: 'networkidle' })
  await page.evaluate(([t, d]) => { document.documentElement.dataset.theme = t; document.documentElement.dataset.density = d }, [theme, density])
  await page.waitForTimeout(1100)
  // trim the canvas to content height where sensible
  await page.screenshot({ path: `evidence/shots/survey/${name}-${theme}-${density}.png` })
  const errs = await page.evaluate(() => window.__errs ?? [])
  if (errs.length) errors.push([name, errs])
  console.log('shot', name)
}
await browser.close()
if (errors.length) console.error('errors:', JSON.stringify(errors))
