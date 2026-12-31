import { expect, test } from '@playwright/test'

test('share panel keeps its full size after rapid reopen', async ({ page }) => {
  await page.goto('/#/preview/share-panel')
  const share = page.getByRole('button', { name: 'Share', exact: true })
  await share.waitFor()
  for (let i = 0; i < 4; i++) {
    await share.click()
    await page.waitForTimeout(60)
    await page.keyboard.press('Escape')
    await page.waitForTimeout(60)
  }
  await share.click()
  const panel = page.getByRole('dialog')
  // The dialog is clipped by the surface around it, so measure the surface.
  await expect.poll(() => panel.evaluate(node => node.parentElement!.parentElement!.getBoundingClientRect().height)).toBeGreaterThan(300)
})

test('resizable panels readout follows the divider and Enter hides the pane', async ({ page }) => {
  await page.goto('/#/preview/resizable-panels')
  const divider = page.getByRole('separator', { name: 'Files' })
  const readout = page.locator('main strong + span').first()
  await expect(readout).toHaveText('26%')
  const box = (await divider.boundingBox())!
  await page.mouse.move(box.x, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + 80, box.y + box.height / 2, { steps: 8 })
  await expect(readout).not.toHaveText('26%')
  await page.mouse.up()
  await divider.press('Enter')
  await expect(divider).toHaveAttribute('aria-valuetext', 'Files hidden, press Enter to show')
})

test('expandable screen closes back to its action', async ({ page }) => {
  await page.goto('/#/preview/expandable-screen')
  const action = page.getByRole('button', { name: 'Get early access' })
  await action.click()
  await expect(page.getByLabel('Full name')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(action).toBeFocused()
  await expect(action).toHaveAttribute('aria-expanded', 'false')
})
