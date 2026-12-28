/**
 * Real-browser sweep of every installable item: console errors, horizontal overflow at five widths,
 * axe (including contrast) in light and dark, and a reduced motion load. Evidence lands in evidence/items/.
 */
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'

const index: { name: string; kind: string }[] = JSON.parse(readFileSync('public/r/index.json', 'utf8'))
const items = index.filter((i) => ['component', 'chart', 'block', 'template'].includes(i.kind))
const widths = [320, 375, 768, 1024, 1440]

// Vendored controls where axe's label-in-name rule misreads stacked or animated text. Scoped to that one rule.
const labelInNameExceptions: Record<string, string> = {
  'donut-chart': 'legend spans are spaced by CSS, so their text content has no separators',
  'hold-to-confirm': 'the label is painted twice for the fill effect',
  'json-viewer': 'the tree row name adds the node type between visible parts',
  'theme-switch': 'the text is a visually hidden hint; the control shows icons',
  'theme-switch-rise': 'same control as theme-switch',
  'theme-switch-split': 'same control as theme-switch',
  'usage-meter': 'rolling digit reels put every digit in the text content',
  'file-manager': 'embeds usage-meter',
  'shortcut-recorder': 'each key is its own element spaced by CSS, so the visible text reads as one word',
}
mkdirSync('evidence/items', { recursive: true })

async function open(page: Page, name: string, query: string) {
  await page.goto(`/#/preview/${name}?${query}`)
  await page.waitForFunction(() => document.querySelector('main') && !document.querySelector('[data-preview-loading]'))
  await page.evaluate(() => document.fonts.ready)
  // Let entrance springs finish so measurements and contrast are of the resting state.
  await page.waitForTimeout(700)
}

async function scan(page: Page) {
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  return result.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
}

async function violations(page: Page, name: string) {
  let found = (await scan(page)).filter((v) => !(v.id === 'label-content-name-mismatch' && labelInNameExceptions[name]))
  // Self-playing previews fade text in, so a scan can land mid-fade. A contrast failure counts only if
  // the same element still fails in two later scans.
  for (let retry = 0; retry < 2 && found.some((v) => v.id === 'color-contrast'); retry++) {
    await page.waitForTimeout(500)
    const again = new Set((await scan(page)).filter((v) => v.id === 'color-contrast').flatMap((v) => v.nodes.map((n) => n.target.join(' '))))
    found = found
      .map((v) => (v.id === 'color-contrast' ? { ...v, nodes: v.nodes.filter((n) => again.has(n.target.join(' '))) } : v))
      .filter((v) => v.nodes.length)
  }
  return found.map((v) => ({ id: v.id, nodes: v.nodes.slice(0, 3).map((n) => `${n.target.join(' ')} :: ${n.failureSummary?.split('\n').slice(1, 2).join(' ')}`) }))
}

for (const item of items) {
  test(item.name, async ({ page }) => {
    const errors: string[] = []
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
    page.on('pageerror', (e) => errors.push(e.message))

    await page.setViewportSize({ width: 1024, height: 800 })
    await open(page, item.name, 'theme=light')
    const light = await violations(page, item.name)

    const overflow: Record<number, number> = {}
    for (const width of widths) {
      await page.setViewportSize({ width, height: 800 })
      await page.waitForTimeout(250)
      const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
      if (extra > 1) overflow[width] = extra
    }

    await page.setViewportSize({ width: 1024, height: 800 })
    await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'dark' })
    await page.goto('about:blank')
    await open(page, item.name, 'theme=dark&motion=reduced')
    const dark = await violations(page, item.name)

    const result = { name: item.name, kind: item.kind, errors, overflow, light, dark }
    writeFileSync(`evidence/items/${item.name}.json`, JSON.stringify(result, null, 1))
    expect.soft(errors, 'console errors').toEqual([])
    expect.soft(overflow, 'horizontal overflow (px) by width').toEqual({})
    expect.soft(light, 'axe, light').toEqual([])
    expect.soft(dark, 'axe, dark with reduced motion').toEqual([])
  })
}
