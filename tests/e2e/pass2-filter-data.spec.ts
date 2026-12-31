import { expect, test, type Page } from '@playwright/test'

const order = (page: Page) => page.locator('[data-chip]').evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-chip')))

test.describe('filter toolbar, second pass', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto('/#/preview/filter-toolbar?focus=1')
    await expect(page.getByRole('group', { name: 'Active filters' })).toBeVisible()
  })

  test('drags a chip to a new place without opening its editor', async ({ page }) => {
    expect(await order(page)).toEqual(['status', 'owner'])
    const from = (await page.locator('[data-chip=owner]').boundingBox())!
    const to = (await page.locator('[data-chip=status]').boundingBox())!
    await page.mouse.move(from.x + 40, from.y + from.height / 2)
    await page.mouse.down()
    await page.mouse.move(to.x + 20, to.y + to.height / 2, { steps: 12 })
    await page.mouse.up()
    await expect.poll(() => order(page)).toEqual(['owner', 'status'])
    await expect(page.locator('[role=dialog]')).toHaveCount(0)
  })

  test('keeps focus through a keyboard-only add, reorder and removal', async ({ page }) => {
    const trigger = page.getByRole('button', { name: /^Add filter/ })
    await trigger.focus()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('menuitem', { name: /Status/ })).toBeFocused()
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Enter')
    // The new page has focus, not the one on its way out.
    await expect(page.getByRole('menuitemcheckbox', { name: /Urgent/ })).toBeFocused()
    await page.keyboard.press(' ')
    await page.keyboard.press('Tab')
    await page.keyboard.press('Enter')
    await expect(trigger).toBeFocused()
    await expect(trigger).toContainText('active')
    await page.locator('[data-chip-edit=priority]').focus()
    await page.keyboard.press('Alt+ArrowLeft')
    await expect.poll(() => order(page)).toEqual(['status', 'priority', 'owner'])
    await expect(page.locator('[data-chip-edit=priority]')).toBeFocused()
    await page.keyboard.press('Delete')
    await expect.poll(() => order(page)).toEqual(['status', 'owner'])
    await expect(page.locator('[data-chip-remove=owner]')).toBeFocused()
  })

  test('changes a condition with the arrow keys without errors', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    await page.getByRole('button', { name: /Edit Status/ }).click()
    await page.getByRole('radio', { name: 'is any of' }).focus()
    await page.keyboard.press('ArrowRight')
    await expect(page.getByRole('radio', { name: 'is none of' })).toBeFocused()
    expect(errors).toEqual([])
  })

  test('resets one filter from its panel and every filter from the empty result', async ({ page }) => {
    await page.getByRole('button', { name: /Edit Owner/ }).click()
    await page.getByRole('button', { name: 'Reset Owner' }).click()
    await expect.poll(() => order(page)).toEqual(['status'])
    await page.getByRole('button', { name: 'Search tickets', exact: true }).click()
    await page.getByRole('searchbox', { name: 'Search tickets' }).fill('nothing matches this')
    await expect(page.getByText('No tickets match these filters.')).toBeVisible()
    await page.getByRole('button', { name: 'Reset filters' }).click()
    await expect(page.getByText('36 of 36 sample tickets')).toBeVisible()
    await expect(page.getByText('No filters applied')).toBeVisible()
  })
})
