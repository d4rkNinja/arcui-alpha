import { expect, test } from '@playwright/test'

for (const name of ['design-sync-card', 'weather-forecast-card', 'product-showcase-card', 'expandable-screen']) {
  test(`${name} grows with its content and returns focus on Escape`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 720 })
    await page.goto('/#/item/' + name)
    const demo = page.frameLocator('iframe')
    const trigger = demo.locator('main button[aria-expanded]').first()
    await trigger.press('Enter')
    await expect(trigger).toHaveAttribute('aria-expanded', 'true')
    if (name === 'design-sync-card') {
      await demo.getByRole('button', { name: 'Open chat' }).click()
      await demo.getByRole('textbox', { name: 'Local message' }).fill('Ready to review')
      await demo.getByRole('textbox', { name: 'Local message' }).press('Enter')
      await expect(demo.getByRole('log')).toContainText('Ready to review')
    } else if (name === 'product-showcase-card') {
      await demo.getByText('Add to cart', { exact: true }).first().click()
      await expect(demo.getByText('Subtotal $129.99')).toBeVisible()
    } else if (name === 'weather-forecast-card') {
      await demo.getByText('°C', { exact: true }).first().click()
      await expect(demo.getByText('High 26° / Low 18°')).toBeVisible()
    } else {
      await demo.getByLabel('Full name').fill('Alex Lee')
      await demo.getByLabel('Email').fill('alex@example.com')
      await demo.getByRole('combobox').click()
      await demo.getByRole('option', { name: '2 to 5' }).click()
      await demo.getByRole('button', { name: 'Join waitlist' }).click()
      await demo.getByRole('button', { name: 'Edit details' }).click()
      await expect(demo.getByLabel('Full name')).toHaveValue('Alex Lee')
    }
    await expect.poll(() => demo.locator('html').evaluate(root =>
      root.scrollHeight <= root.clientHeight + 1 && root.scrollWidth <= root.clientWidth + 1 &&
      ![...root.querySelectorAll('main *')].some(node => node.scrollHeight > node.clientHeight + 1 &&
        ['auto', 'scroll'].includes(getComputedStyle(node).overflowY))
    )).toBe(true)
    await page.keyboard.press('Escape')
    await expect(trigger).toHaveAttribute('aria-expanded', 'false')
    await expect(trigger).toBeFocused()
  })
}
