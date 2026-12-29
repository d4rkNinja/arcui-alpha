/**
 * Uses every item in a real browser: presses each control twice in quick succession, types into fields,
 * moves with the keyboard and closes layers, then checks that nothing threw and nothing overflowed.
 */
import { expect, test } from '@playwright/test'
import { readFileSync } from 'node:fs'

const index: { name: string; kind: string }[] = JSON.parse(readFileSync('public/r/index.json', 'utf8'))
const items = index.filter((i) => ['component', 'chart', 'block', 'template'].includes(i.kind))
const controls = 'main button:not([disabled]), main [role="tab"], main [role="radio"], main [role="switch"], main [role="checkbox"], main [role="slider"], main [role="spinbutton"], main [tabindex="0"]'
const fields = 'main input:not([type="file"]):not([type="hidden"]):not([type="range"]):not([type="checkbox"]):not([type="radio"]), main textarea'

for (const item of items) {
  test(item.name, async ({ page, context }) => {
    const errors: string[] = []
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('dialog', (d) => void d.dismiss())
    context.on('page', (popup) => void popup.close())
    await page.setViewportSize({ width: 768, height: 900 })
    await page.goto(`/#/preview/${item.name}?theme=light`)
    await page.waitForFunction(() => document.querySelector('main') && !document.querySelector('[data-preview-loading]'))
    await page.waitForTimeout(300)
    const home = page.url()

    // Keyboard: if the item has something to operate, Tab must reach it.
    const operable = await page.locator(`${controls}, ${fields}, main a[href]`).count()
    if (operable) {
      let reached = false
      for (let i = 0; i < 4 && !reached; i++) {
        await page.keyboard.press('Tab')
        reached = await page.evaluate(() => !!document.activeElement && document.activeElement !== document.body)
      }
      expect.soft(reached, 'Tab reaches a control').toBe(true)
      for (const key of ['Enter', 'ArrowDown', 'ArrowRight', 'Escape']) await page.keyboard.press(key)
    }

    const count = Math.min(await page.locator(controls).count(), 14)
    for (let i = 0; i < count; i++) {
      const control = page.locator(controls).nth(i)
      if (!(await control.isVisible().catch(() => false))) continue
      await control.click({ timeout: 600, clickCount: 1 }).catch(() => {})
      await control.click({ timeout: 300 }).catch(() => {})
      await page.keyboard.press('Escape')
      if (page.url() !== home) await page.goto(home)
    }

    const typed = Math.min(await page.locator(fields).count(), 4)
    for (let i = 0; i < typed; i++) {
      const field = page.locator(fields).nth(i)
      if (!(await field.isVisible().catch(() => false)) || !(await field.isEditable().catch(() => false))) continue
      // The field can close between the visibility check and here, so this must not wait for it.
      const type = await field.getAttribute('type', { timeout: 600 }).catch(() => null)
      await field.fill(type === 'number' ? '12' : type === 'email' ? 'a@example.com' : type === 'date' ? '2026-03-04' : 'https://example.com test', { timeout: 600 }).catch(() => {})
      await field.press('Enter', { timeout: 600 }).catch(() => {})
      await page.keyboard.press('Escape')
      if (page.url() !== home) await page.goto(home)
    }

    await page.waitForTimeout(500)
    if (page.url().startsWith(home.split('#')[0])) {
      const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
      expect.soft(extra, 'horizontal overflow after interaction').toBeLessThanOrEqual(1)
    }
    expect(errors, 'errors during interaction').toEqual([])
  })
}
