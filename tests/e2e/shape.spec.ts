import { expect, test, type Page } from '@playwright/test'

/* The soft brand rounds controls heavily. A radius meant for a button must never turn a large box into an oval, which
   clips the text in its corners. This walks every catalogue item and site page under that brand. */

const listings = ['components', 'ai-library', 'animated', 'charts', 'blocks', 'templates']
const site = ['', 'overview', 'getting-started', 'design-system', 'themes', 'animation', 'installation', 'ai', 'changelog', ...listings]
const shards = 6

/** Painted boxes taller than a control whose corners are rounder than the soft brand's surface radius (2rem). */
function ovals(page: Page) {
  return page.evaluate(() =>
    [...document.body.querySelectorAll<HTMLElement>('*')].flatMap((el) => {
      if (el instanceof SVGElement || !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return []
      const { width, height } = el.getBoundingClientRect()
      if (height <= 72 || width <= 96 || Math.abs(width - height) < 4) return []
      const style = getComputedStyle(el)
      const painted = style.backgroundColor !== 'rgba(0, 0, 0, 0)' || parseFloat(style.borderTopWidth) > 0 || style.boxShadow !== 'none'
      const raw = style.borderTopLeftRadius
      const radius = Math.min(raw.endsWith('%') ? (parseFloat(raw) / 100) * Math.min(width, height) : parseFloat(raw) || 0, width / 2, height / 2)
      return painted && radius > 33 ? [`${el.tagName.toLowerCase()}.${el.classList[0] ?? ''} ${Math.round(width)}x${Math.round(height)} r=${Math.round(radius)}`] : []
    }),
  )
}

async function open(page: Page, url: string) {
  await page.goto(url)
  await page.waitForFunction(() => document.querySelector('main') && !document.querySelector('[data-preview-loading]'))
  await page.waitForTimeout(250)
}

test.use({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' })
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('ui-system-theme', JSON.stringify({ brand: 'soft', appearance: 'light' })))
})

test('site pages have no oval boxes under the soft brand', async ({ page }) => {
  test.setTimeout(240_000)
  const found: string[] = []
  for (const route of site) {
    await open(page, `/#/${route}`)
    found.push(...(await ovals(page)).map((o) => `/${route}: ${o}`))
  }
  expect(found).toEqual([])
})

for (let shard = 0; shard < shards; shard++) {
  test(`previews have no oval boxes under the soft brand (${shard + 1}/${shards})`, async ({ page }) => {
    test.setTimeout(900_000)
    const names = new Set<string>()
    for (const route of listings) {
      await open(page, `/#/${route}`)
      for (const href of await page.locator('a[href^="#/item/"]').evaluateAll((links) => links.map((a) => a.getAttribute('href')!))) names.add(href.slice('#/item/'.length))
    }
    expect(names.size).toBeGreaterThan(300)
    const found: string[] = []
    for (const name of [...names].sort().filter((_, index) => index % shards === shard)) {
      await open(page, `/#/preview/${name}?focus=1&brand=soft&theme=light`)
      found.push(...(await ovals(page)).map((o) => `${name}: ${o}`))
    }
    expect(found).toEqual([])
  })
}
