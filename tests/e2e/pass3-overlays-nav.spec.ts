import { expect, test, type Page } from '@playwright/test'

const open = async (page: Page, name: string, query = '') => {
  await page.goto(`/#/preview/${name}?focus=1${query}`)
  await page.locator('main button:visible').first().waitFor()
}

for (const brand of ['default', 'soft', 'editorial']) {
  test(`site menu keeps its sections clear of the actions, ${brand} comfortable`, async ({ page }) => {
    await page.setViewportSize({ width: 900, height: 720 })
    await open(page, 'site-menu', `&brand=${brand}&density=comfortable`)
    await expect.poll(() => page.locator('main nav[aria-label]').first().evaluate((nav) => {
      const bar = nav.firstElementChild!
      const sections = bar.querySelector('ul')
      if (!sections) return 0 // folded
      return Math.max(0, sections.getBoundingClientRect().right - bar.lastElementChild!.getBoundingClientRect().left)
    })).toBe(0)
  })

  test(`pagination stays on one line, ${brand} comfortable`, async ({ page }) => {
    await page.setViewportSize({ width: 900, height: 720 })
    await open(page, 'pagination', `&brand=${brand}&density=comfortable`)
    const next = page.getByRole('button', { name: 'Next page' })
    await expect.poll(async () => Math.abs((await next.boundingBox())!.y - (await page.getByRole('button', { name: 'Previous page' }).boundingBox())!.y)).toBeLessThan(2)
  })
}

test.describe('phone', () => {
  test.use({ viewport: { width: 375, height: 760 }, hasTouch: true, isMobile: true })

  test('reading outline starts folded and opens from its row', async ({ page }) => {
    await open(page, 'reading-outline')
    const link = page.getByRole('link', { name: 'What we watch' })
    await expect(link).toBeHidden()
    await page.getByRole('button', { name: /on this page/i }).tap()
    await expect(link).toBeVisible()
  })

  test('workspace menu in the drawer takes Escape before the drawer', async ({ page }) => {
    await open(page, 'app-shell')
    await page.getByRole('button', { name: 'Open menu' }).tap()
    const menu = page.getByRole('dialog', { name: /northline menu/i })
    await menu.getByRole('button', { name: /northline studio/i }).tap()
    await expect(page.getByRole('dialog', { name: 'Switch workspace' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog', { name: 'Switch workspace' })).toBeHidden()
    await expect(menu).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(menu).toBeHidden()
    await expect(page.getByRole('button', { name: 'Open menu' })).toBeFocused()
  })

  test('theme choices in the account sheet are 44px', async ({ page }) => {
    await open(page, 'user-menu')
    await page.getByRole('button', { name: /account menu/i }).tap()
    for (const name of ['Light', 'Dark', 'System']) expect((await page.getByRole('menuitemradio', { name }).boundingBox())!.height).toBeGreaterThanOrEqual(43.5)
  })
})
