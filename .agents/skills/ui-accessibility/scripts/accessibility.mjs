#!/usr/bin/env node
// Accessibility: axe (WCAG 2.1 AA) in light and dark, plus a keyboard walk that requires visible focus.
//   node accessibility.mjs --base http://localhost:5173 --paths /,/settings
import { fromProject, launch, open, options } from '../../ui-visual-review/scripts/browser.mjs'

const o = options()
let Axe = null
try {
  const mod = await fromProject('@axe-core/playwright')
  Axe = mod.default?.default ?? mod.default ?? mod.AxeBuilder
} catch {
  console.log('note: @axe-core/playwright is not installed, so only the keyboard walk runs')
}
const browser = await launch()
const problems = []

for (const route of o.routes)
  for (const theme of o.themes) {
    const context = await browser.newContext({ viewport: { width: o.widths[0], height: o.height }, colorScheme: theme, reducedMotion: 'reduce' })
    const { page } = await open({ newPage: () => context.newPage() }, o, route, { theme, density: o.densities[0], width: o.widths[0] })
    if (Axe) {
      const result = await new Axe({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
      for (const v of result.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'))
        problems.push(`${route.name} ${theme}  ${v.id}: ${v.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(', ')}`)
    }
    // Tab through the page. Every stop must look different from how it looked without focus.
    const seen = new Set()
    for (let i = 0; i < 25; i++) {
      await page.keyboard.press('Tab')
      await page.waitForTimeout(60)
      const stop = await page.evaluate(() => {
        const n = document.activeElement
        if (!n || n === document.body) return null
        const look = (node) => {
          const s = getComputedStyle(node)
          return [s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0 ? s.outlineColor : '', s.boxShadow, s.borderColor, s.backgroundColor, s.backgroundSize, s.textDecorationLine].join('|')
        }
        const nodes = [n, n.parentElement, n.parentElement?.parentElement].filter(Boolean)
        const focused = nodes.map(look).join()
        const id = `${n.tagName.toLowerCase()} "${(n.getAttribute('aria-label') || n.textContent || n.getAttribute('placeholder') || '').trim().slice(0, 32)}"`
        n.blur()
        const resting = nodes.map(look).join()
        n.focus({ focusVisible: true })
        return { id, visible: focused !== resting }
      })
      if (!stop) break
      if (seen.has(stop.id)) continue
      seen.add(stop.id)
      if (!stop.visible) problems.push(`${route.name} ${theme}  no visible focus: ${stop.id}`)
    }
    await context.close()
  }
await browser.close()
for (const p of problems) console.log(p)
console.log(`accessibility: ${o.routes.length} routes, ${problems.length} findings`)
process.exitCode = problems.length ? 1 : 0
