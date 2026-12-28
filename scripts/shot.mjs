// Screenshot helper: captures docs pages or item previews at configurable width/theme/density.
// Usage: node scripts/shot.mjs <name> [--url path] [--width 1280] [--theme light] [--density default] [--out evidence/shots/x.png] [--wait 900] [--interact script]
import { chromium } from '@playwright/test'

const args = process.argv.slice(2)
const get = (flag, fallback) => { const i = args.indexOf(flag); return i >= 0 ? args[i + 1] : fallback }
const name = args[0] && !args[0].startsWith('--') ? args[0] : 'shot'
const path = get('--url', '/')
const width = parseInt(get('--width', '1280'))
const height = parseInt(get('--height', '900'))
const theme = get('--theme', 'light')
const density = get('--density', 'default')
const out = get('--out', `evidence/shots/${name}.png`)
const wait = parseInt(get('--wait', '900'))
const base = get('--base', 'http://localhost:5173')

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width, height } })
// Docs pages keep the theme in React state seeded from localStorage, so seed it before the app boots.
if (theme !== 'light' || density !== 'default') {
  await page.addInitScript(([t, d]) => {
    try { localStorage.setItem('ui-system-theme', JSON.stringify({ appearance: t, density: d })) } catch { /* ignore */ }
  }, [theme, density])
}
page.on('console', (m) => { if (m.type() === 'error') console.error('[console.error]', m.text().slice(0, 200)) })
page.on('pageerror', (e) => console.error('[pageerror]', String(e).slice(0, 300)))
await page.goto(`${base}${path}`, { waitUntil: 'networkidle' })
await page.evaluate(([t, d]) => {
  document.documentElement.dataset.theme = t
  document.documentElement.dataset.density = d
}, [theme, density])
await page.waitForTimeout(wait)
await page.screenshot({ path: out })
console.log('saved', out)
await browser.close()
