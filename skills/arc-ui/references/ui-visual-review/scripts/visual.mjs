#!/usr/bin/env node
// Visual consistency: screenshots every route in each theme, density and width, builds contact sheets to look at, and
// reports mismatched control heights, clipped text and console errors.
//   node visual.mjs --base http://localhost:5173 --paths /,/settings --widths 375,1440
//   node visual.mjs --base http://127.0.0.1:5173 --items button,input --densities compact,default,comfortable
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { launch, open, options } from './browser.mjs'

const o = options({ widths: '375,1440' })
mkdirSync(o.out, { recursive: true })
const browser = await launch()
const shots = []
const problems = []

for (const route of o.routes)
  for (const theme of o.themes)
    for (const density of o.densities)
      for (const width of o.widths) {
        const label = `${route.name} ${theme} ${density} ${width}`
        const { page, errors } = await open(browser, o, route, { theme, density, width })
        const findings = await page.evaluate(() => {
          const out = []
          const visible = (n) => n.offsetParent !== null && n.getBoundingClientRect().width > 0
          const name = (n) => `${n.tagName.toLowerCase()} "${(n.getAttribute('aria-label') || n.textContent || n.getAttribute('placeholder') || '').trim().slice(0, 32)}"`
          // Controls that share a row should share a height.
          const controls = 'button, input:not([type=checkbox], [type=radio], [type=range]), select, [role=combobox]'
          for (const parent of new Set([...document.querySelectorAll(controls)].map((n) => n.parentElement))) {
            const row = [...parent.children].filter((n) => n.matches(controls) && visible(n))
            for (let i = 1; i < row.length; i++) {
              const a = row[i - 1].getBoundingClientRect()
              const b = row[i].getBoundingClientRect()
              const sameRow = Math.abs(a.top + a.height / 2 - (b.top + b.height / 2)) < 4
              if (sameRow && Math.abs(a.height - b.height) > 1.5) out.push(`uneven control heights: ${name(row[i - 1])} ${a.height}px beside ${name(row[i])} ${b.height}px`)
            }
          }
          // Text cut off without an ellipsis reads as a bug.
          for (const n of document.querySelectorAll('button, a, th, td, label, h1, h2, h3, span, p')) {
            if (!visible(n) || n.childElementCount || !n.textContent.trim()) continue
            const style = getComputedStyle(n)
            if (style.overflow !== 'hidden' || style.textOverflow === 'ellipsis' || style.clipPath !== 'none') continue
            if (n.scrollWidth > n.clientWidth + 1 && n.clientWidth > 4) out.push(`clipped text: ${name(n)}`)
          }
          return out.slice(0, 8)
        })
        const file = `${label.replace(/\s+/g, '-')}.png`
        await page.screenshot({ path: path.join(o.out, file) })
        shots.push({ label, file })
        for (const f of [...errors.map((e) => `console: ${e}`), ...findings]) problems.push(`${label}  ${f}`)
        await page.close()
      }

const sheet = await browser.newPage()
for (let i = 0, n = 1; i < shots.length; i += 12, n++) {
  const cells = shots.slice(i, i + 12).map((s) => `<figure><figcaption>${s.label}</figcaption><img src="data:image/png;base64,${readFileSync(path.join(o.out, s.file)).toString('base64')}"></figure>`)
  await sheet.setViewportSize({ width: 1800, height: 400 })
  await sheet.setContent(`<style>body{margin:0;background:#888;display:grid;grid-template-columns:repeat(3,600px);align-items:start}figure{margin:0;padding:4px}figcaption{font:13px system-ui;background:#000;color:#fff;padding:2px 6px}img{display:block;width:100%}</style>${cells.join('')}`)
  await sheet.screenshot({ path: path.join(o.out, `sheet-${n}.png`), fullPage: true })
}
await browser.close()
writeFileSync(path.join(o.out, 'visual.json'), JSON.stringify({ shots, problems }, null, 1))
for (const p of problems) console.log(p)
console.log(`visual: ${shots.length} screenshots and ${Math.ceil(shots.length / 12)} contact sheets in ${o.out}, ${problems.length} findings. Now look at the sheets.`)
process.exitCode = problems.length ? 1 : 0
