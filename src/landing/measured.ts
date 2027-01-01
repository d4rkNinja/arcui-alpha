/**
 * Figures measured by running Chromium against this page with Playwright. They are recorded, not computed in the browser,
 * so re-measure and update them when the page changes. The scripts are in .qa/landing. The section stays hidden while
 * there are no rows.
 */
export const facts = {
  date: 'latest',
  rows: [],
} as { date: string; rows: { label: string; value: string; note: string }[] }
