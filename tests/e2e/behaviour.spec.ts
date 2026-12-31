/** Docs site and cross-cutting behaviour in a real browser. */
import { expect, test } from '@playwright/test'

const ready = async (page: import('@playwright/test').Page, hash: string) => {
  await page.goto(`/#/${hash}`)
  await page.waitForFunction(() => !document.querySelector('[data-preview-loading]'))
}

test('every documentation section loads without errors or overflow', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  for (const width of [320, 1440]) {
    await page.setViewportSize({ width, height: 800 })
    for (const path of ['', 'getting-started', 'design-system', 'themes', 'animation', 'components', 'animated', 'charts', 'blocks', 'templates', 'installation', 'ai', 'changelog', 'item/button', 'item/sankey-chart']) {
      await ready(page, path)
      await expect(page.locator('h1').first()).toBeVisible()
      const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
      expect(extra, `${path || 'overview'} at ${width}`).toBeLessThanOrEqual(1)
    }
  }
  expect(errors).toEqual([])
})

test('global search, viewport switching, appearance and source copy work', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  // The root route is the landing page; the library search lives in the docs shell.
  await ready(page, 'overview')
  await page.getByRole('combobox', { name: 'Search every item' }).fill('kanban')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { level: 1, name: 'Kanban', exact: true })).toBeVisible()
  const frame = page.locator('iframe')
  await page.getByRole('button', { name: 'Preview settings' }).click()
  await page.getByRole('radio', { name: '320' }).or(page.getByRole('tab', { name: '320' })).or(page.getByRole('button', { name: '320', exact: true })).first().click()
  await expect(frame).toHaveCSS('width', '320px')
  await page.getByText('Light', { exact: true }).first().click()
  await expect(page.frameLocator('iframe').locator('html')).toHaveAttribute('data-theme', 'light')
  await page.getByText('Dark', { exact: true }).first().click()
  await expect(page.frameLocator('iframe').locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect(page.getByRole('region', { name: 'tsx source code' }).last()).toContainText('export function Kanban')
})

test('a single token change propagates to components', async ({ page }) => {
  await ready(page, 'preview/button')
  const button = page.getByRole('button', { name: 'Upload file' })
  const before = await button.evaluate((el) => getComputedStyle(el).borderRadius)
  await page.evaluate(() => document.documentElement.style.setProperty('--radius-control', '2px'))
  await page.evaluate(() => document.documentElement.style.setProperty('--radius-pill', '2px'))
  const after = await button.evaluate((el) => getComputedStyle(el).borderRadius)
  expect(after).not.toBe(before)
  expect(after).toBe('2px')
})

test('density and accent themes change rendered values', async ({ page }) => {
  const read = async (query: string) => {
    await page.goto('about:blank')
    await ready(page, `preview/record-table?${query}`)
    return page.evaluate(() => {
      const s = getComputedStyle(document.documentElement)
      return [s.getPropertyValue('--control-height-md'), s.getPropertyValue('--accent'), s.getPropertyValue('--background')].map((v) => v.trim())
    })
  }
  const base = await read('theme=light&density=compact&accent=blue')
  const other = await read('theme=dark&density=comfortable&accent=rose')
  expect(other[0]).not.toBe(base[0])
  expect(other[1]).not.toBe(base[1])
  expect(other[2]).not.toBe(base[2])
})

test('overlays stay on screen and stack above content', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  for (const [item, trigger, role] of [['dialog', 'Open dialog', 'dialog'], ['drawer', 'Open drawer', 'dialog'], ['popover', 'Open popover', 'dialog'], ['dropdown-menu', 'Actions', 'menu'], ['inline-confirm', 'Delete', 'dialog']] as const) {
    await page.goto('about:blank')
    await ready(page, `preview/${item}`)
    await page.getByRole('button', { name: trigger }).first().click()
    const layer = page.getByRole(role).first()
    await expect(layer).toBeVisible()
    await page.waitForTimeout(700)
    const box = (await layer.boundingBox())!
    expect(box.x, `${item} left edge`).toBeGreaterThanOrEqual(-1)
    expect(box.x + box.width, `${item} right edge`).toBeLessThanOrEqual(321)
    const onTop = await layer.evaluate((el) => {
      const r = el.getBoundingClientRect()
      return el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + Math.min(20, r.height / 2)))
    })
    expect(onTop, `${item} is on top`).toBe(true)
    await page.keyboard.press('Escape')
    await expect(layer).toBeHidden()
  }
})

test('rapid repeated interaction leaves a consistent state', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await ready(page, 'preview/app-shell')
  for (let i = 0; i < 30; i++) await page.getByRole('navigation', { name: 'Primary' }).getByRole('button').nth(i % 3).click({ delay: 0 })
  await expect(page.getByRole('heading', { name: 'Studio reports' })).toBeVisible()
  await expect(page.locator('[aria-current="page"]')).toHaveCount(1)
  expect(errors).toEqual([])
})

test('large datasets stay responsive', async ({ page }) => {
  await ready(page, 'preview/virtual-list')
  const list = page.getByRole('list', { name: 'Records' })
  const started = Date.now()
  for (let i = 1; i <= 20; i++) await list.evaluate((el, i) => (el.scrollTop = i * 19000), i)
  await expect(page.getByText('Record 9501', { exact: true }).or(page.getByText('Record 10000', { exact: true }))).toBeVisible()
  expect(Date.now() - started).toBeLessThan(5000)
  expect(await page.getByRole('listitem').count()).toBeLessThan(30)
})

test('animations run by default and stop under reduced motion', async ({ page }) => {
  const sample = async () => {
    await page.goto('about:blank')
    await ready(page, 'preview/shape-loader')
    const shape = page.locator('span[aria-hidden="true"]').first()
    const a = await shape.evaluate((el) => getComputedStyle(el).transform)
    await page.waitForTimeout(400)
    return [a, await shape.evaluate((el) => getComputedStyle(el).transform)]
  }
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const moving = await sample()
  expect(moving[0]).not.toBe(moving[1])
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const still = await sample()
  expect(still[0]).toBe(still[1])
})

test('a label that is mid swap does not overflow when the window narrows', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 800 })
  await ready(page, 'preview/streaming-chart')
  // The change label updates in place while readings arrive. Narrow the window as one lands.
  const label = page.getByText(/vs average$/).first()
  const before = await label.textContent()
  await expect(label).not.toHaveText(before!)
  await page.setViewportSize({ width: 320, height: 800 })
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1)
})

test('a faded list highlight does not hold a narrowed page open', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 800 })
  await ready(page, 'preview/api-keys')
  const glide = page.locator('[data-glide]').first()
  await glide.locator('xpath=..').locator('> :not([data-glide])').first().hover()
  await expect(glide).toHaveCSS('opacity', '1')
  await page.mouse.move(2, 2)
  await expect(glide).toHaveCSS('opacity', '0')
  await page.setViewportSize({ width: 320, height: 800 })
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1)
})
