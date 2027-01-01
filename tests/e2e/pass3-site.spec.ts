/** Site pages: theme safety, listing cards, landing controls and overflow. */
import { expect, test, type Page } from '@playwright/test'

const chosen = { appearance: 'light', density: 'default', brand: 'soft', accent: 'blue', reducedMotion: false }

async function open(page: Page, hash: string) {
  await page.addInitScript((state) => {
    if (location.protocol === 'about:' || window.top !== window.self) return
    if (sessionStorage.getItem('seeded')) return
    localStorage.setItem('ui-system-theme', state)
    sessionStorage.setItem('seeded', '1')
  }, JSON.stringify(chosen))
  await page.goto(`/#/${hash}`)
  await expect(page.locator('main h1').first()).toBeVisible()
}

test('template thumbnails do not restyle or overwrite the saved theme', async ({ page }) => {
  await open(page, 'templates')
  await expect(page.locator('iframe[title="SaaS App thumbnail"], iframe[title$="thumbnail"]').first()).toBeAttached()
  await expect(page.frameLocator('iframe[title$="thumbnail"]').first().locator('[data-accent]').first()).toBeAttached()
  await expect(page.locator('html')).toHaveAttribute('data-accent', 'blue')
  await expect(page.locator('html')).toHaveAttribute('data-brand', 'soft')
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('ui-system-theme')!).accent)).toBe('blue')
})

test('a listing card is one link over its preview, with a visible keyboard focus', async ({ page }) => {
  await open(page, 'components')
  const link = page.locator('a[href="#/item/accordion"]')
  await expect(link).toBeVisible()
  expect(await page.locator('a a').count()).toBe(0)
  await page.getByRole('button', { name: 'All', exact: true }).focus()
  await link.focus()
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.press('Tab')
  await expect(link).toBeFocused()
  expect(await link.evaluate((el) => getComputedStyle(el.parentElement!).outlineStyle)).toBe('solid')
  // A click in the preview area lands on the link's overlay.
  const card = link.locator('..')
  await card.click({ position: { x: 40, y: 40 } })
  await expect(page).toHaveURL(/#\/item\/accordion$/)
})

test('inert overview previews keep the page at the top', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 870 })
  await open(page, 'overview')
  await page.locator('li:has(a[href="#/item/command-palette"]) [inert] button').first().waitFor({ state: 'attached' })
  expect(await page.evaluate(() => window.scrollY)).toBe(0)
})

test('an empty listing offers a way back', async ({ page }) => {
  await open(page, 'charts')
  await page.getByRole('searchbox', { name: 'Filter charts' }).fill('zzzz-nothing')
  await expect(page.getByText('No items match')).toBeVisible()
  await page.getByRole('button', { name: 'Clear filters' }).click()
  await expect(page.locator('a[href="#/item/line-chart"]')).toBeVisible()
})

test('landing controls change what they say they change', async ({ page }) => {
  await open(page, '')
  const pop = page.getByRole('button', { name: 'pop', exact: true })
  await pop.click()
  await expect(pop).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByText('A card arriving with the pop preset.')).toBeVisible()

  const curve = page.getByRole('img', { name: /^Step response/ })
  await curve.scrollIntoViewIfNeeded()
  const before = await curve.locator('path').getAttribute('d')
  await page.getByText('playful', { exact: true }).click()
  await expect.poll(() => curve.locator('path').getAttribute('d')).not.toBe(before)

  await page.getByRole('button', { name: 'rose', exact: true }).click()
  await expect(page.locator('html')).toHaveAttribute('data-accent', 'rose')
})

test('the themes page applies a brand shape to the whole site', async ({ page }) => {
  await open(page, 'themes')
  await page.getByText('Sharp', { exact: true }).click()
  await expect(page.locator('html')).toHaveAttribute('data-brand', 'sharp')
})

test('the landing page never scrolls sideways', async ({ page }) => {
  for (const width of [320, 768, 1024]) {
    await page.setViewportSize({ width, height: 800 })
    await open(page, '')
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${width}px`).toBeLessThanOrEqual(1)
  }
})
