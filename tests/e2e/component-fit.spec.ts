import { expect, test } from '@playwright/test'

test.use({ viewport: { width: 320, height: 800 }, hasTouch: true, reducedMotion: 'reduce' })

test('nested density resolves type locally and preserves touch and reduced motion settings', async ({ page }) => {
  await page.goto('/#/preview/button?density=compact')
  await expect(page.locator('html')).toHaveAttribute('data-density', 'compact')
  const metrics = await page.evaluate(() => {
    const probe = document.createElement('div')
    probe.className = 'v2-body'
    probe.style.cssText = 'height: var(--button-height); scale: var(--press-scale)'
    document.body.append(probe)
    const read = () => {
      const style = getComputedStyle(probe)
      return [style.height, style.fontSize, style.scale]
    }
    const root = read()
    probe.dataset.density = 'comfortable'
    const nested = read()
    probe.remove()
    return { root, nested }
  })
  expect(metrics.root).toEqual(['44px', '13px', '1'])
  expect(metrics.nested).toEqual(['48px', '14px', '1'])
})

for (const density of ['compact', 'default', 'comfortable']) {
  test(`query chart keeps its plot and actions inside the card at 320px (${density})`, async ({ page }) => {
    await page.goto(`/#/preview/query-chart?density=${density}&motion=reduced`)
    await expect(page.locator('html')).toHaveAttribute('data-density', density)
    const views = page.getByRole('radiogroup', { name: 'Chart view' })
    const panels = page.getByRole('group', { name: /panels\./ })
    const form = page.locator('main form')
    // The outer card clips overflow. Measuring the document would miss an oversized grid track.
    const column = form.locator('..')
    await expect(panels).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    for (const region of [column, views, panels, form]) {
      await expect(region).toBeVisible()
      expect(await region.evaluate((el) => el.scrollWidth - el.clientWidth), region.toString()).toBeLessThanOrEqual(1)
    }
    const field = form.locator('input')
    await expect(field).toHaveCSS('font-size', '16px')
    expect(await field.evaluate((el) => el.clientHeight)).toBeGreaterThanOrEqual(44)
  })
}
