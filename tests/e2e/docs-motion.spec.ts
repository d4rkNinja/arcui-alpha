import { expect, test } from '@playwright/test'

test('inert overview previews keep the page at the top', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 870 })
  await page.goto('/#/overview')
  // The preview sits beside the card link, so links are never nested inside links.
  await page.locator('li:has(a[href="#/item/command-palette"]) [inert] button').first().waitFor({ state: 'attached' })
  expect(await page.evaluate(() => window.scrollY)).toBe(0)
})

for (const reducedMotion of ['reduce', 'no-preference'] as const) {
  test('phone motion controls with ' + reducedMotion, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 })
    await page.emulateMedia({ reducedMotion })
    await page.goto('/#/animation')
    await expect(page.getByRole('link', { name: 'Animation system' })).toBeInViewport()
    await page.getByRole('button', { name: 'Next', exact: true }).click()
    await expect(page.getByText('2. Review')).toBeVisible()
    await page.getByRole('button', { name: 'Back', exact: true }).press('Enter')
    await expect(page.getByText('1. Details')).toBeVisible()
    const toggle = page.getByRole('button', { name: 'Toggle', exact: true })
    await toggle.click()
    await expect(page.getByText('Revealed content.')).toHaveCount(0)
    await toggle.press('Space')
    await expect(page.getByText('Revealed content.')).toBeVisible()
    await page.getByRole('button', { name: 'Resize', exact: true }).click()
    await expect.poll(() => page.getByText('Morph', { exact: true }).evaluate(el => el.clientWidth / el.parentElement!.clientWidth)).toBeGreaterThan(0.9)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
  })
}
