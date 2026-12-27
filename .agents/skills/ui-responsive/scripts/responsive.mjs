#!/usr/bin/env node
// Responsiveness: horizontal overflow at five widths in every density, touch targets and tiny text on a phone.
//   node responsive.mjs --base http://localhost:5173 --paths /,/settings
import { launch, open, options } from '../../ui-visual-review/scripts/browser.mjs'

const o = options({ themes: 'light', densities: 'compact,default,comfortable', widths: '320,375,768,1024,1440' })
const browser = await launch()
const problems = []

for (const route of o.routes)
  for (const density of o.densities)
    for (const width of o.widths) {
      const phone = width < 500
      const { page } = await open(browser, o, route, { theme: o.themes[0], density, width }, phone ? { hasTouch: true, isMobile: true } : {})
      const found = await page.evaluate((touch) => {
        const out = []
        const extra = document.documentElement.scrollWidth - document.documentElement.clientWidth
        if (extra > 1) {
          const widest = [...document.body.querySelectorAll('*')].find((n) => n.getBoundingClientRect().right > document.documentElement.clientWidth + 1)
          out.push(`horizontal overflow ${extra}px (first: ${widest?.tagName.toLowerCase()}.${[...(widest?.classList ?? [])].join('.')})`)
        }
        if (!touch) return out
        for (const n of document.querySelectorAll('button, a[href], input:not([type=hidden]), select, [role=switch], [role=checkbox]')) {
          const box = n.getBoundingClientRect()
          if (!box.width || !box.height || n.closest('p, li p, [inert], [aria-hidden=true]')) continue
          // A pseudo element may extend the hit area beyond the painted box.
          const after = getComputedStyle(n, '::after')
          const reach = after.content !== 'none' && after.position === 'absolute' ? Math.max(0, -parseFloat(after.top) || 0) * 2 : 0
          const label = n.closest('label')?.getBoundingClientRect()
          const w = Math.max(box.width + reach, label?.width ?? 0)
          const h = Math.max(box.height + reach, label?.height ?? 0)
          if (w < 24 || h < 24) out.push(`target under 24px: ${n.tagName.toLowerCase()} "${(n.getAttribute('aria-label') || n.textContent).trim().slice(0, 32)}" ${Math.round(w)}x${Math.round(h)}`)
        }
        for (const n of document.querySelectorAll('p, span, td, li, label')) {
          if (!n.childElementCount && n.textContent.trim().length > 2 && n.offsetParent && parseFloat(getComputedStyle(n).fontSize) < 10) out.push(`text under 10px: "${n.textContent.trim().slice(0, 32)}"`)
        }
        return [...new Set(out)].slice(0, 6)
      }, phone)
      for (const f of found) problems.push(`${route.name} ${density} ${width}  ${f}`)
      await page.close()
    }
await browser.close()
for (const p of problems) console.log(p)
console.log(`responsive: ${o.routes.length} routes, ${o.densities.length} densities, ${o.widths.length} widths, ${problems.length} findings`)
process.exitCode = problems.length ? 1 : 0
