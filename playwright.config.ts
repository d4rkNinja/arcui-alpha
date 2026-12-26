import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'tests/e2e',
  outputDir: 'test-results/artifacts',
  fullyParallel: true,
  workers: process.env.CI ? 4 : 6,
  retries: 0,
  timeout: 90_000,
  reporter: [['dot'], ['json', { outputFile: 'test-results/report.json' }]],
  snapshotPathTemplate: 'tests/e2e/__screenshots__/{platform}/{arg}{ext}',
  use: { baseURL: 'http://127.0.0.1:4173', trace: 'off' },
  webServer: { command: 'npx vite preview --port 4173 --strictPort --host 127.0.0.1', url: 'http://127.0.0.1:4173', reuseExistingServer: !process.env.CI },
})
