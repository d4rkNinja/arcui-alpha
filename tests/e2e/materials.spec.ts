import { expect, test } from '@playwright/test'
import { blur } from '../../src/design-system/tokens/tokens'

for (const theme of ['light', 'dark']) {
  test(`select follows transparency preferences while open in ${theme} mode`, async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'Emulating reduced transparency requires Chromium CDP')
    const session = await page.context().newCDPSession(page)
    const transparency = (value: 'reduce' | 'no-preference') =>
      session.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-transparency', value }] })
    await transparency('no-preference')
    await page.goto(`/#/preview/select?theme=${theme}`)
    const trigger = page.getByRole('combobox').first()
    await trigger.click()
    const list = page.getByRole('listbox')
    await expect(list).toHaveCSS('backdrop-filter', new RegExp(`^blur\\(${blur.floating}px\\)`))
    await transparency('reduce')
    await expect(list).toHaveCSS('backdrop-filter', 'none')
    expect(await list.evaluate(el => {
      const probe = document.createElement('span')
      probe.style.backgroundColor = 'var(--surface-raised)'
      el.append(probe)
      const solid = getComputedStyle(probe).backgroundColor
      probe.remove()
      return getComputedStyle(el).backgroundColor === solid
    })).toBe(true)
    await page.keyboard.press('Escape')
    await expect(trigger).toBeFocused()
    await trigger.press('ArrowDown')
    await expect(list).toHaveAttribute('data-state', 'open')
    await page.keyboard.press('Escape')
    await expect(list).toHaveCount(0)
    await expect(trigger).toBeFocused()
  })
}
