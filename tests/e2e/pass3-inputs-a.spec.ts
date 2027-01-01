/** Pass 3, inputs A: overlays by keyboard, rapid toggling, validation feedback and the calendar month grid. */
import { expect, test, type Page } from '@playwright/test'

const open = async (page: Page, name: string) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  await page.goto(`/#/preview/${name}?focus=1`)
  await page.waitForFunction(() => document.querySelector('main') && !document.querySelector('[data-preview-loading]'))
  return errors
}

const overlays = [
  { name: 'color-picker', role: 'button', label: /Accent/ },
  { name: 'combobox', role: 'combobox', label: /Assignee/ },
  { name: 'date-picker', role: 'button', label: /Due date/ },
  { name: 'date-range-picker', role: 'button', label: /Date range/ },
  { name: 'emoji-grid', role: 'button', label: /Insert emoji/ },
  { name: 'morph-select', role: 'combobox', label: /^Status/ },
  { name: 'multi-select', role: 'combobox', label: /Events to send/ },
] as const

for (const overlay of overlays) {
  test(`${overlay.name}: opens by keyboard, Escape returns focus, survives rapid toggling`, async ({ page }) => {
    const errors = await open(page, overlay.name)
    const trigger = page.locator('main').getByRole(overlay.role, { name: overlay.label }).first()
    const expanded = () => trigger.getAttribute('aria-expanded')
    await trigger.focus()
    await page.keyboard.press(overlay.role === 'combobox' ? 'ArrowDown' : 'Enter')
    // The range picker's trigger becomes inert inside its own panel, so ask for the dialog there.
    if (overlay.name === 'date-range-picker') await expect(page.getByRole('dialog')).toBeVisible()
    else await expect.poll(expanded).toBe('true')
    await page.waitForTimeout(400)
    await page.keyboard.press('Escape')
    await expect(trigger).toBeFocused()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    for (let i = 0; i < 4; i++) {
      await page.keyboard.press(overlay.role === 'combobox' ? 'ArrowDown' : 'Enter')
      await page.waitForTimeout(40)
      await page.keyboard.press('Escape')
      await page.waitForTimeout(40)
    }
    await expect(page.getByRole('dialog')).toHaveCount(0)
    expect(errors).toEqual([])
  })
}

test('input shakes once when a value is refused, and not on load', async ({ page }) => {
  const errors = await open(page, 'input')
  const name = page.getByRole('textbox', { name: 'Workspace name' })
  const travelled = () => name.evaluate((node) => new Promise<number>((done) => {
    const shell = node.parentElement!
    let most = 0
    const start = performance.now()
    const tick = () => {
      most = Math.max(most, Math.abs(new DOMMatrix(getComputedStyle(shell).transform).m41))
      if (performance.now() - start < 350) requestAnimationFrame(tick)
      else done(most)
    }
    requestAnimationFrame(tick)
  }))
  expect(await travelled()).toBe(0)
  const moved = travelled()
  await name.fill('')
  expect(await moved).toBeGreaterThan(2)
  await expect(name).toHaveAttribute('aria-invalid', 'true')
  expect(errors).toEqual([])
})

test('form field: a refused submit marks the field and says why', async ({ page }) => {
  const errors = await open(page, 'form-field')
  const address = page.locator('main input').first()
  await address.fill('ac')
  await page.getByRole('button', { name: 'Create workspace' }).click()
  await expect(address).toHaveAttribute('aria-invalid', 'true')
  await expect(page.locator('main').getByText(/at least 3/)).toBeVisible()
  expect(errors).toEqual([])
})

test('calendar month grid turns years, closes on Escape and hands focus back', async ({ page }) => {
  const errors = await open(page, 'calendar')
  const title = page.getByRole('button', { name: /choose month/ })
  await title.click()
  await page.getByRole('button', { name: 'Next year' }).click()
  await expect(page.getByRole('group', { name: 'Months of 2028' })).toBeVisible()
  await page.getByRole('button', { name: 'September 2028' }).focus()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('group', { name: /Months of/ })).toHaveCount(0)
  await expect(title).toBeFocused()
  await expect(page.getByRole('grid')).toHaveCount(1)
  expect(errors).toEqual([])
})

test('calendar header keeps one row on a phone, also for the longest month name', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 375, height: 800 }, hasTouch: true, isMobile: true, baseURL: test.info().project.use.baseURL })
  const page = await context.newPage()
  await open(page, 'calendar')
  await page.getByRole('button', { name: /choose month/ }).click()
  await page.getByRole('button', { name: /^September/ }).click()
  const title = await page.getByRole('button', { name: /September.*choose month/ }).boundingBox()
  const today = await page.getByRole('button', { name: /^Today/ }).boundingBox()
  expect(Math.abs(title!.y + title!.height / 2 - (today!.y + today!.height / 2))).toBeLessThan(4)
  expect(title!.x + title!.width).toBeLessThanOrEqual(today!.x + 1)
  await context.close()
})
