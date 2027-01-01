/** Pass 3, inputs B: a scrolling segmented control shows that there is more, and reaches it. */
import { expect, test } from '@playwright/test'

test.use({ viewport: { width: 375, height: 800 } })

test('segmented control cues and reaches options out of view', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('ui-system-theme', JSON.stringify({ appearance: 'light', density: 'default', brand: 'soft', accent: 'blue', reducedMotion: false })))
  await page.goto('/#/preview/activity-feed?focus=1&brand=soft')
  const group = page.getByRole('group', { name: 'Kind of entry' })
  const end = group.locator('button[data-side="end"]')
  const start = group.locator('button[data-side="start"]')

  await expect(end).toBeVisible()
  await expect(start).toBeHidden()
  await end.click()
  await expect(group.getByRole('button', { name: 'Files', exact: true })).toBeInViewport({ ratio: 1 })
  await expect(start).toBeVisible()
  await expect(end).toBeHidden()

  // The chevrons are a pointer aid only: keyboard users move through the options themselves.
  await expect(start).toHaveAttribute('tabindex', '-1')
  await group.getByRole('button', { name: 'All', exact: true }).focus()
  await page.keyboard.press('End')
  await expect(group.getByRole('button', { name: 'Files', exact: true })).toHaveAttribute('aria-pressed', 'true')
})
