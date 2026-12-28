// Tile audit screenshots into contact sheets for fast review, using playwright's chromium to composite (no native deps).
// Usage: node scripts/contact-sheet.mjs evidence/shots/audit-light [columns] [thumbWidth]
import { chromium } from '@playwright/test'
import { readdirSync, writeFileSync } from 'fs'

const dir = process.argv[2] ?? 'evidence/shots/audit-light'
const cols = parseInt(process.argv[3] ?? '6')
const thumbW = parseInt(process.argv[4] ?? '380')
const files = readdirSync(dir).filter((f) => f.endsWith('.png')).sort()
if (!files.length) { console.error('no pngs in', dir); process.exit(1) }
const rowsPerSheet = 10
const perSheet = cols * rowsPerSheet

const browser = await chromium.launch()
for (let s = 0; s < Math.ceil(files.length / perSheet); s++) {
  const batch = files.slice(s * perSheet, (s + 1) * perSheet)
  const cells = batch.map((f) => {
    const name = f.replace('.png', '')
    return `<div class="cell"><div class="imgwrap"><img src="${encodeURIComponent(f)}"/></div><label>${name}</label></div>`
  }).join('')
  const html = `<!doctype html><style>
    body { margin: 0; background: #eee; font: 11px system-ui; }
    .grid { display: grid; grid-template-columns: repeat(${cols}, ${thumbW}px); gap: 4px; padding: 4px; }
    .cell { background: #fff; border: 1px solid #ccc; }
    .imgwrap { height: ${Math.round(thumbW * 0.62)}px; overflow: hidden; position: relative; }
    img { width: ${thumbW}px; display: block; }
    label { display: block; padding: 2px 4px; color: #333; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  </style><div class="grid">${cells}</div>`
  const page = await browser.newPage({ viewport: { width: cols * (thumbW + 4) + 8, height: 2000 } })
  await page.goto(`data:text/html,${encodeURIComponent(html)}`)
  // images are local files; embed them as data urls instead
  const imgs = await page.$$eval('img', (els) => els.map((e) => e.getAttribute('src')))
  for (const src of imgs) {
    const { readFileSync } = await import('fs')
    const data = readFileSync(`${dir}/${decodeURIComponent(src)}`).toString('base64')
    await page.evaluate(([s, d]) => {
      document.querySelectorAll('img').forEach((im) => { if (im.getAttribute('src') === s) im.src = 'data:image/png;base64,' + d })
    }, [src, data])
  }
  await page.waitForTimeout(300)
  const height = await page.evaluate(() => document.querySelector('.grid').getBoundingClientRect().height + 8)
  await page.setViewportSize({ width: cols * (thumbW + 4) + 8, height: Math.min(Math.ceil(height), 16000) })
  await page.screenshot({ path: `evidence/sheet-${s}.png`, fullPage: true })
  console.log(`evidence/sheet-${s}.png — ${batch.length} items`)
  await page.close()
}
await browser.close()
