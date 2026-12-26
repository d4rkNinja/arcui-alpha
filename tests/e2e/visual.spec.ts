/**
 * Visual regression for a representative set, light and dark. Baselines are per platform.
 * Update intentionally with `npm run test:visual -- --update-snapshots`.
 */
import { expect, test } from '@playwright/test'

const items = ['button', 'input', 'record-table', 'kanban', 'pricing-calculator', 'login-split', 'area-chart', 'sankey-chart', 'radar-chart', 'analytics-dashboard', 'saas-app', 'settings-search']

for (const name of items)
  for (const theme of ['light', 'dark'])
    test(`${name} ${theme}`, async ({ page }) => {
      await page.setViewportSize({ width: 1024, height: 720 })
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.goto(`/#/preview/${name}?theme=${theme}&motion=reduced`)
      await page.waitForFunction(() => document.querySelector('main') && !document.querySelector('[data-preview-loading]'))
      await page.evaluate(() => document.fonts.ready)
      await page.waitForTimeout(800)
      await expect(page).toHaveScreenshot(`${name}-${theme}.png`, { animations: 'disabled', maxDiffPixelRatio: 0.01 })
    })
