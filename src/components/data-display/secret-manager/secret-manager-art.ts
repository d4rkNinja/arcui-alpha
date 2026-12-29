/** Line drawings for the built in services, on a 24 by 24 grid. Stroke only, drawn in the current text color. */
export type ServiceMarkId = 'payments' | 'email' | 'storage' | 'monitoring' | 'sms'

export const SERVICE_MARKS: Record<ServiceMarkId, string> = {
  payments: 'M3 6h18a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1z M2 10h20 M6 15h4',
  email: 'M3 5h18v14H3z M3 6l9 7 9-7',
  storage: 'M5 6c0-1.7 3.1-3 7-3s7 1.3 7 3-3.1 3-7 3-7-1.3-7-3z M5 6v12c0 1.7 3.1 3 7 3s7-1.3 7-3V6 M5 12c0 1.7 3.1 3 7 3s7-1.3 7-3',
  monitoring: 'M3 12h4l3-8 4 16 3-8h4',
  sms: 'M4 4h16a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H9l-5 4v-4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z M8 10h8',
}

/** Used for services that bring no drawing of their own: a key. */
export const KEY_MARK = 'M15 3a6 6 0 1 0 0 12a6 6 0 1 0 0-12z M10.8 13.2L3 21 M6 18l3 3'
