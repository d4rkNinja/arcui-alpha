// One pass quality check for preview items. Screenshots each item across widths, themes and density into a
// single contact sheet, and reports console errors, horizontal overflow, small touch targets and axe violations.
//
//   node scripts/check-item.mjs name... [--base http://localhost:5173] [--out .scratch/check] [--workers 3]
//
// Writes <out>/<name>.png and <out>/<name>.json, and prints one summary line per item.
import AxeBuilder from '@axe-core/playwright'
import { chromium } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'

const args = process.argv.slice(2)
const flags = ['--base', '--out', '--workers']
const get = (flag, fallback) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : fallback)
const base = get('--base', 'http://localhost:5173')
const out = get('--out', '.scratch/check')
const workers = Number(get('--workers', '3'))
const names = args.filter((a, i) => !a.startsWith('--') && !flags.includes(args[i - 1]))

const views = [
  { id: '1920-light', width: 1920, theme: 'light' },
  { id: '1440-dark', width: 1440, theme: 'dark' },
  { id: '1280-light', width: 1280, theme: 'light', axe: true },
  { id: '1280-dark', width: 1280, theme: 'dark', axe: true },
  { id: '1280-compact', width: 1280, theme: 'light', density: 'compact' },
  { id: '1280-comfortable', width: 1280, theme: 'light', density: 'comfortable' },
  { id: '1024-light', width: 1024, theme: 'light' },
  { id: '768-light', width: 768, theme: 'light' },
  { id: '430-light', width: 430, theme: 'light', touch: true },
  { id: '375-light', width: 375, theme: 'light', touch: true },
  { id: '320-dark', width: 320, theme: 'dark', touch: true },
]

mkdirSync(out, { recursive: true })
const browser = await chromium.launch()

async function shoot(name, view) {
  const context = await browser.newContext({
    viewport: { width: view.width, height: 900 },
    hasTouch: !!view.touch,
    isMobile: !!view.touch,
    reducedMotion: 'reduce',
  })
  const page = await context.newPage()
  const errors = []
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 200)))
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 200)))
  try {
    await page.goto(`${base}/#/preview/${name}?theme=${view.theme}&density=${view.density ?? 'default'}&motion=reduced`, { waitUntil: 'load' })
    await page.waitForFunction(() => document.querySelector('main') && !document.querySelector('[data-preview-loading]'), null, { timeout: 60_000 })
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(1200)
    const layout = await page.evaluate((touch) => {
      const vw = document.documentElement.clientWidth
      const scrolls = (el) => {
        for (let p = el.parentElement; p; p = p.parentElement) {
          const o = getComputedStyle(p).overflowX
          if (o !== 'visible') return true
        }
        return false
      }
      const label = (el) => `${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]} "${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 30)}"`
      const all = [...document.querySelectorAll('main *')]
      const overflow = all
        .filter((el) => { const r = el.getBoundingClientRect(); return r.width > 1 && (r.right > vw + 1 || r.left < -1) && !scrolls(el) })
        .slice(0, 8).map(label)
      const small = !touch ? [] : [...document.querySelectorAll('main :is(button,a[href],input,select,textarea,[role=button],[role=tab],[role=switch],[role=checkbox],[role=radio],[role=menuitem])')]
        .filter((el) => {
          const r = el.getBoundingClientRect()
          if (r.width < 2 || r.height < 2 || getComputedStyle(el).visibility === 'hidden') return false
          const after = getComputedStyle(el, '::after')
          const grown = after.content !== 'none' && after.position === 'absolute'
          return !grown && (r.height < 32 || r.width < 32) && !el.closest('label')
        }).slice(0, 8).map((el) => { const r = el.getBoundingClientRect(); return `${label(el)} ${Math.round(r.width)}x${Math.round(r.height)}` })
      // Text crushed into a narrow column: three or more lines that average only a word each.
      const squeezed = all
        .filter((el) => {
          if (el.childElementCount || el.closest('pre,code,svg')) return false
          const text = (el.textContent ?? '').trim()
          const r = el.getBoundingClientRect()
          if (text.length < 8 || r.width < 2) return false
          const lines = Math.round(r.height / (parseFloat(getComputedStyle(el).lineHeight) || 20))
          return lines >= 3 && text.length / lines < 9
        })
        .slice(0, 8).map(label)
      return { pageOverflow: document.documentElement.scrollWidth - vw, overflow, small, squeezed }
    }, !!view.touch)
    const axe = view.axe
      ? (await new AxeBuilder({ page }).include('main').disableRules(['region', 'page-has-heading-one', 'landmark-one-main', 'heading-order']).analyze())
          .violations.map((v) => `${v.id} (${v.nodes.length}): ${v.nodes[0].target.join(' ')}`)
      : []
    const image = await page.screenshot({ fullPage: true })
    return { view: view.id, errors, axe, ...layout, image }
  } catch (error) {
    return { view: view.id, errors: [...errors, error.message.split('\n')[0]], axe: [], overflow: [], small: [], squeezed: [], pageOverflow: 0 }
  } finally {
    await context.close()
  }
}

async function check(name) {
  const results = []
  for (const view of views) results.push(await shoot(name, view))
  const cells = results.map((r, i) => `<figure style="width:${Math.min(views[i].width, 590)}px"><figcaption>${r.view}</figcaption>${r.image ? `<img src="data:image/png;base64,${r.image.toString('base64')}">` : 'failed'}</figure>`)
  const page = await browser.newPage({ viewport: { width: 1800, height: 600 } })
  await page.setContent(`<style>body{margin:0;padding:8px;background:#808080;font:13px sans-serif;display:flex;flex-wrap:wrap;gap:8px;align-items:flex-start}
figure{margin:0}figcaption{color:#fff;font-weight:600}img{display:block;max-width:100%}</style>${cells.join('')}`)
  await page.screenshot({ path: `${out}/${name}.png`, fullPage: true })
  await page.close()
  const report = results.map(({ image, ...r }) => r)
  writeFileSync(`${out}/${name}.json`, JSON.stringify(report, null, 1))
  const count = (key) => new Set(report.flatMap((r) => r[key])).size
  const wide = report.filter((r) => r.pageOverflow > 1).map((r) => r.view)
  console.log(`${name}: errors=${count('errors')} axe=${count('axe')} overflow=${count('overflow')}${wide.length ? ` page-scrolls=${wide.join(',')}` : ''} small-targets=${count('small')} squeezed=${count('squeezed')}`)
}

let next = 0
await Promise.all(Array.from({ length: workers }, async () => {
  while (next < names.length) await check(names[next++])
}))
await browser.close()
