/** Sample data for the security settings block. */

export const SETUP_KEY = 'N4XGK3LQ7RPM2VWDY6HTA5CJ'
export const BACKUP_CODES = ['7KQ4-M2XD', 'P9WN-4HTR', 'C3VB-8LZE', 'R6FJ-1QSA', 'H2TY-9MNK', 'X5DG-3WPC', 'B8LM-6VRF', 'N4ZS-7EJH']

export const SAMPLE_SESSIONS = [
  { id: 'laptop', name: 'MacBook Pro', device: 'laptop' as const, detail: 'Chrome 129 · Lisbon, PT · Active now', current: true },
  { id: 'phone', name: 'iPhone 15', device: 'phone' as const, detail: 'Northline for iOS · Lisbon, PT · 2 hours ago' },
  { id: 'desktop', name: 'Windows desktop', device: 'desktop' as const, detail: 'Edge 128 · Porto, PT · Yesterday at 4:12 PM' },
  { id: 'tablet', name: 'iPad Air', device: 'tablet' as const, detail: 'Safari 18 · Madrid, ES · Sep 14' },
  { id: 'unknown', name: 'ThinkPad X1', device: 'laptop' as const, detail: 'Firefox 130 · Berlin, DE · Sep 9', newLocation: true },
]
