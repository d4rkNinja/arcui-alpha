/** Every variant view renders in a real browser without errors, overflow or serious axe findings. */
import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { readFileSync } from 'node:fs'

const names = [...readFileSync('src/examples/variants.tsx', 'utf8').matchAll(/^ {2}'?([\w-]+)'?: (?:\(\) =>|function Demo)/gm)].map((m) => m[1])
// Sections that are page level landmarks repeat by design when every variant is shown at once.
const repeatsLandmarks = ['contact-section', 'cta-section', 'faq-section', 'site-footer', 'stats-band', 'logo-marquee']

for (const name of names)
  test(`variants ${name}`, async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
    for (const theme of ['light', 'dark']) {
      await page.goto('about:blank')
      await page.goto(`/#/preview/${name}?view=variants&theme=${theme}`)
      await page.waitForFunction(() => document.querySelector('main h2') && !document.querySelector('[data-preview-loading]'))
      await page.waitForTimeout(900)
      const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
      const serious = result.violations.filter((v) => (v.impact === 'serious' || v.impact === 'critical') && !(repeatsLandmarks.includes(name) && v.id.startsWith('duplicate')))
      expect.soft(serious.map((v) => `${v.id}: ${v.nodes[0].target.join(' ')} ${v.nodes[0].failureSummary}`), `axe ${theme}`).toEqual([])
    }
    for (const width of [320, 1440]) {
      await page.setViewportSize({ width, height: 800 })
      await page.waitForTimeout(250)
      expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `overflow at ${width}`).toBeLessThanOrEqual(1)
    }
    expect(errors).toEqual([])
  })
