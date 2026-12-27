/** Settings schema for the tasting room settings block: sections, settings and the saved values. Replace with your own. The search, the section rail and the setting rows all read from here. */
export type SettingKind = 'text' | 'switch' | 'segmented' | 'select' | 'slider' | 'radio'
export type SettingIcon = 'sliders' | 'palette' | 'bell' | 'shield' | 'users' | 'card' | 'building' | 'link' | 'globe' | 'clock' | 'calendar' | 'mail' | 'key' | 'type' | 'layout' | 'zap'
export type SettingValue = string | boolean

export interface SettingsSection {
  /** Stable id. */
  id: string
  /** Name in the section rail and the pane heading. */
  label: string
  /** One line about the section. */
  description: string
  icon: SettingIcon
}
export interface SettingOption {
  value: string
  label: string
  /** Short line under the label when the options show as radio cards. */
  hint?: string
}
export interface SettingDefinition {
  /** Stable id. */
  id: string
  /** Id of the section it belongs to. */
  section: string
  label: string
  description: string
  kind: SettingKind
  icon: SettingIcon
  options?: SettingOption[]
  /** Extra words people type when they look for it. */
  keywords?: string[]
  placeholder?: string
  /** Text shown before a text field, such as a web address. */
  prefix?: string
  /** Lowest value of a slider. */
  min?: number
  /** Highest value of a slider. */
  max?: number
  /** Distance between slider stops. */
  step?: number
  /** Text shown after a slider value, such as a percent sign. */
  unit?: string
  /** Returns an error message for a bad value, or an empty string. */
  validate?: (value: string) => string
}

export const settingsSections: SettingsSection[] = [
  { id: 'service', label: 'Seatings', description: 'How long guests stay and how the tables are released.', icon: 'calendar' },
  { id: 'screen', label: 'Counter screen', description: 'How the menu board looks from across the room.', icon: 'palette' },
  { id: 'notices', label: 'Notices', description: 'Which stock news reaches the counter, and how often.', icon: 'bell' },
  { id: 'till', label: 'Till lock', description: 'Who can open the till and when it locks itself.', icon: 'shield' },
  { id: 'crew', label: 'Crew', description: 'What a new colleague can do on the first shift.', icon: 'users' },
  { id: 'shop', label: 'Shop details', description: 'Name, web address, language and where invoices go.', icon: 'building' },
]

export const settingDefinitions: SettingDefinition[] = [
  { id: 'slot', section: 'service', label: 'Seating length', description: 'A booking holds its table for this long.', kind: 'slider', icon: 'clock', min: 30, max: 120, step: 15, unit: ' min', keywords: ['duration', 'table', 'booking', 'minutes'] },
  { id: 'walkins', section: 'service', label: 'Tables held for walk-ins', description: 'The share of tables that never go online.', kind: 'slider', icon: 'sliders', min: 0, max: 60, step: 10, unit: '%', keywords: ['reserve', 'door', 'percent'] },
  { id: 'window', section: 'service', label: 'Bookings open', description: 'How far ahead a guest may reserve.', kind: 'segmented', icon: 'calendar', keywords: ['advance', 'calendar', 'ahead'], options: [{ value: 'day', label: 'Same day' }, { value: 'week', label: '7 days' }, { value: 'month', label: '30 days' }] },
  { id: 'pour', section: 'service', label: 'Flight on the menu by default', description: 'Pre-selected when a guest picks a table.', kind: 'radio', icon: 'layout', keywords: ['sample', 'pot', 'tasting', 'pour'], options: [{ value: 'taster', label: 'Taster', hint: 'Three 30 ml pours' }, { value: 'flight', label: 'Flight', hint: 'Five 50 ml pours' }, { value: 'pot', label: 'Pot', hint: 'One 400 ml pot' }] },

  { id: 'theme', section: 'screen', label: 'Board colours', description: 'Light reads best by the window, dark in the back room.', kind: 'radio', icon: 'palette', keywords: ['theme', 'dark mode', 'light', 'appearance'], options: [{ value: 'light', label: 'Light', hint: 'Cream board' }, { value: 'dark', label: 'Dark', hint: 'Slate board' }, { value: 'system', label: 'Match tablet', hint: 'Follows the device' }] },
  { id: 'textsize', section: 'screen', label: 'Menu text scale', description: 'Bigger print for the board by the door.', kind: 'slider', icon: 'type', min: 90, max: 130, step: 10, unit: '%', keywords: ['font', 'zoom', 'large print', 'size'] },
  { id: 'counts', section: 'screen', label: 'Lots left on each shelf', description: 'Print a small number beside every shelf name.', kind: 'switch', icon: 'layout', keywords: ['badges', 'shelf', 'numbers'] },
  { id: 'motion', section: 'screen', label: 'Moving board', description: 'Turn off to swap sliding panels for plain fades.', kind: 'switch', icon: 'zap', keywords: ['interface motion', 'animation', 'reduce motion'] },

  { id: 'lowshelf', section: 'notices', label: 'Low shelf warning', description: 'Flag a shelf once fewer lots than this remain.', kind: 'slider', icon: 'bell', min: 1, max: 20, step: 1, unit: ' lots', keywords: ['threshold', 'stock', 'reorder', 'empty'] },
  { id: 'digest', section: 'notices', label: 'Stock round-up', description: 'Arrivals and thin shelves in one message.', kind: 'select', icon: 'mail', keywords: ['summary', 'email', 'arrivals'], options: [{ value: 'daily', label: 'Every morning' }, { value: 'weekly', label: 'Every Monday' }, { value: 'never', label: 'Not at all' }] },
  { id: 'mentions', section: 'notices', label: 'Mentions in tasting notes', description: 'Ping me when a colleague writes my name in a note.', kind: 'switch', icon: 'bell', keywords: ['@', 'notes', 'mention'] },
  { id: 'desktop', section: 'notices', label: 'Pop-ups on the counter screen', description: 'Show them even while another page is in front.', kind: 'switch', icon: 'bell', keywords: ['push', 'till', 'screen'] },

  { id: 'twofactor', section: 'till', label: 'Code at sign in', description: 'After the passphrase, ask for a six digit code.', kind: 'switch', icon: 'shield', keywords: ['2fa', 'mfa', 'code', 'authenticator'] },
  { id: 'timeout', section: 'till', label: 'Lock after idle', description: 'The till locks itself when nobody touches it.', kind: 'segmented', icon: 'clock', keywords: ['logout', 'idle', 'lock', 'timeout'], options: [{ value: '5m', label: '5 min' }, { value: '15m', label: '15 min' }, { value: '1h', label: '1 hour' }] },
  { id: 'sso', section: 'till', label: 'Staff directory only', description: 'Nobody signs in with a separate passphrase.', kind: 'switch', icon: 'key', keywords: ['sso', 'saml', 'directory'] },

  { id: 'role', section: 'crew', label: 'Role on the first shift', description: 'Applied to everyone who accepts an invitation.', kind: 'radio', icon: 'users', keywords: ['permissions', 'access', 'steward'], options: [{ value: 'steward', label: 'Steward', hint: 'Can edit menus and stock' }, { value: 'guest', label: 'Guest taster', hint: 'Can read notes only' }] },
  { id: 'invites', section: 'crew', label: 'Any steward may invite', description: 'Otherwise only the owner can add people.', kind: 'switch', icon: 'users', keywords: ['invite', 'add people', 'colleague'] },

  { id: 'name', section: 'shop', label: 'Room name', description: 'Shown at the top of every menu and booking email.', kind: 'text', icon: 'building', keywords: ['rename', 'title', 'shop'], validate: (v) => (v.trim() ? '' : 'Give the room a name.') },
  { id: 'url', section: 'shop', label: 'Booking address', description: 'Printed QR codes stop working for 30 days if this changes.', kind: 'text', icon: 'link', prefix: 'lanternleaf.example/', keywords: ['slug', 'address', 'qr', 'link'], validate: (v) => (/^[a-z0-9-]{3,}$/.test(v) ? '' : 'Use 3 or more lowercase letters, numbers or dashes.') },
  { id: 'language', section: 'shop', label: 'Menu language', description: 'Applies to tea names, dates and prices.', kind: 'select', icon: 'globe', keywords: ['locale', 'translate', 'menu'], options: [{ value: 'en-gb', label: 'British English' }, { value: 'ja', label: 'Japanese' }, { value: 'zh', label: 'Mandarin' }, { value: 'de', label: 'German' }] },
  { id: 'timezone', section: 'shop', label: 'Clock the shop runs on', description: 'Opening hours and booking slots follow it.', kind: 'select', icon: 'clock', keywords: ['utc', 'gmt', 'hours', 'zone'], options: [{ value: 'bristol', label: 'Bristol (GMT)' }, { value: 'colombo', label: 'Colombo (GMT+5:30)' }, { value: 'tokyo', label: 'Tokyo (GMT+9)' }, { value: 'portland', label: 'Portland (GMT-8)' }] },
  { id: 'billingemail', section: 'shop', label: 'Where invoices land', description: 'Supplier invoices are forwarded to this inbox.', kind: 'text', icon: 'mail', keywords: ['invoice', 'receipt', 'accounts', 'supplier'], placeholder: 'accounts@example.com', validate: (v) => (/^\S+@\S+\.\S+$/.test(v) ? '' : 'Enter an address like name@example.com.') },
  { id: 'receipts', section: 'shop', label: 'Receipt after each booking', description: 'Guests get an email once their table is confirmed.', kind: 'switch', icon: 'card', keywords: ['invoice', 'payment', 'booking'] },
]

export const savedSettings: Record<string, SettingValue> = {
  slot: '75', walkins: '20', window: 'week', pour: 'flight',
  theme: 'dark', textsize: '110', counts: false, motion: true,
  lowshelf: '6', digest: 'daily', mentions: true, desktop: true,
  twofactor: false, timeout: '15m', sso: false,
  role: 'guest', invites: false,
  name: 'Lantern Leaf Tasting Room', url: 'lantern-leaf', language: 'en-gb', timezone: 'colombo', billingemail: 'invoices@lanternleaf.example', receipts: true,
}

export const suggestedSettingIds = ['slot', 'theme', 'twofactor', 'billingemail']
