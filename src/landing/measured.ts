/**
 * Figures measured by running Chromium against this page with Playwright. They are recorded, not computed in the browser,
 * so re-measure and update them when the page changes. The scripts are in .qa/landing.
 */
export const facts = {
  date: 'latest',
  rows: [{ label: 'Pending', value: '-', note: 'Measurements are added after the page is verified.' }],
} as { date: string; rows: { label: string; value: string; note: string }[] }
