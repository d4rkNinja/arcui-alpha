/** Settings schema for the settings block: sections, settings and the saved values. Replace with your own. The palette, nav and rows all read from here. */
export type SettingKind = 'text' | 'switch' | 'segmented' | 'select'
export type SettingIcon = 'sliders' | 'palette' | 'bell' | 'shield' | 'users' | 'card' | 'building' | 'link' | 'globe' | 'clock' | 'calendar' | 'mail' | 'key' | 'type' | 'layout' | 'zap'
export type SettingValue = string | boolean

export interface SettingsSection {
  /** Stable id. */
  id: string
  /** Name in the nav and the section heading. */
  label: string
  /** One line about the section. */
  description: string
  icon: SettingIcon
}
export interface SettingOption {
  value: string
  label: string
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
  /** Text shown before a text field, such as a domain. */
  prefix?: string
  /** Returns an error message for a bad value, or an empty string. */
  validate?: (value: string) => string
}

export const settingsSections: SettingsSection[] = [
  { id: 'general', label: 'General', description: 'Name, address, language and calendar.', icon: 'sliders' },
  { id: 'appearance', label: 'Appearance', description: 'Theme, density and motion.', icon: 'palette' },
  { id: 'notifications', label: 'Notifications', description: 'What reaches you and when.', icon: 'bell' },
  { id: 'security', label: 'Security', description: 'Sign in and sessions.', icon: 'shield' },
  { id: 'members', label: 'Members', description: 'Roles and invitations.', icon: 'users' },
  { id: 'billing', label: 'Billing', description: 'Invoices and receipts.', icon: 'card' },
]

export const settingDefinitions: SettingDefinition[] = [
  { id: 'name', section: 'general', label: 'Workspace name', description: 'Shown in the sidebar, invites, and emails.', kind: 'text', icon: 'building', keywords: ['rename', 'title'], validate: (v) => (v.trim() ? '' : 'Enter a name.') },
  { id: 'url', section: 'general', label: 'Workspace URL', description: 'Changing it breaks old links for 30 days.', kind: 'text', icon: 'link', prefix: 'arc.so/', keywords: ['slug', 'address', 'domain'], validate: (v) => (/^[a-z0-9-]{3,}$/.test(v) ? '' : 'Use at least 3 lowercase letters, numbers or dashes.') },
  { id: 'language', section: 'general', label: 'Language', description: 'Used for dates, numbers, and interface text.', kind: 'select', icon: 'globe', keywords: ['locale', 'translate'], options: [{ value: 'en-gb', label: 'English (UK)' }, { value: 'en-us', label: 'English (US)' }, { value: 'pt', label: 'Portuguese' }, { value: 'de', label: 'German' }] },
  { id: 'timezone', section: 'general', label: 'Time zone', description: 'Due dates and digests follow this zone.', kind: 'select', icon: 'clock', keywords: ['utc', 'gmt', 'clock'], options: [{ value: 'lisbon', label: 'Lisbon (GMT+1)' }, { value: 'london', label: 'London (GMT)' }, { value: 'berlin', label: 'Berlin (GMT+1)' }, { value: 'new-york', label: 'New York (GMT-5)' }] },
  { id: 'week', section: 'general', label: 'Week starts on', description: 'Affects calendars and weekly reports.', kind: 'segmented', icon: 'calendar', keywords: ['monday', 'sunday', 'calendar'], options: [{ value: 'monday', label: 'Monday' }, { value: 'sunday', label: 'Sunday' }] },
  { id: 'theme', section: 'appearance', label: 'Theme', description: 'Match the system or pick one.', kind: 'segmented', icon: 'palette', keywords: ['dark mode', 'light', 'colors'], options: [{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }, { value: 'system', label: 'System' }] },
  { id: 'density', section: 'appearance', label: 'Density', description: 'Compact fits more rows in lists and tables.', kind: 'segmented', icon: 'layout', keywords: ['spacing', 'compact'], options: [{ value: 'comfortable', label: 'Comfortable' }, { value: 'compact', label: 'Compact' }] },
  { id: 'textsize', section: 'appearance', label: 'Text size', description: 'Scales text across the app.', kind: 'select', icon: 'type', keywords: ['font', 'zoom'], options: [{ value: 'default', label: 'Default' }, { value: 'large', label: 'Large' }, { value: 'small', label: 'Small' }] },
  { id: 'counts', section: 'appearance', label: 'Sidebar counts', description: 'Show unread counts beside each view.', kind: 'switch', icon: 'palette', keywords: ['badges', 'unread'] },
  { id: 'motion', section: 'appearance', label: 'Interface motion', description: 'Turn off to swap movement for fades.', kind: 'switch', icon: 'zap', keywords: ['animation', 'reduce motion'] },
  { id: 'digest', section: 'notifications', label: 'Email digest', description: 'A summary of what changed.', kind: 'select', icon: 'mail', keywords: ['summary', 'email'], options: [{ value: 'daily', label: 'Daily' }, { value: 'weekly', label: 'Weekly' }, { value: 'never', label: 'Never' }] },
  { id: 'mentions', section: 'notifications', label: 'Mention alerts', description: 'Tell me when someone mentions me.', kind: 'switch', icon: 'bell', keywords: ['@', 'alerts'] },
  { id: 'desktop', section: 'notifications', label: 'Desktop alerts', description: 'Show alerts while the app is in the background.', kind: 'switch', icon: 'bell', keywords: ['push', 'browser'] },
  { id: 'twofactor', section: 'security', label: 'Two-factor sign in', description: 'Ask for a code after the password.', kind: 'switch', icon: 'shield', keywords: ['2fa', 'mfa', 'authenticator'] },
  { id: 'sso', section: 'security', label: 'Require single sign-on', description: 'Members must sign in through your identity provider.', kind: 'switch', icon: 'key', keywords: ['sso', 'saml', 'okta'] },
  { id: 'timeout', section: 'security', label: 'Session timeout', description: 'Sign people out after this long idle.', kind: 'select', icon: 'clock', keywords: ['logout', 'idle'], options: [{ value: '1h', label: '1 hour' }, { value: '1d', label: '1 day' }, { value: '30d', label: '30 days' }] },
  { id: 'role', section: 'members', label: 'Default role', description: 'Given to people who join by invite.', kind: 'segmented', icon: 'users', keywords: ['permissions', 'access'], options: [{ value: 'member', label: 'Member' }, { value: 'guest', label: 'Guest' }] },
  { id: 'invites', section: 'members', label: 'Members can invite', description: 'Let any member invite teammates.', kind: 'switch', icon: 'users', keywords: ['invite', 'add people'] },
  { id: 'billingemail', section: 'billing', label: 'Billing email', description: 'Invoices are sent here.', kind: 'text', icon: 'mail', keywords: ['invoice', 'receipt'], placeholder: 'billing@example.com', validate: (v) => (/^\S+@\S+\.\S+$/.test(v) ? '' : 'Enter a valid email address.') },
  { id: 'receipts', section: 'billing', label: 'Email receipts', description: 'Send a receipt after every payment.', kind: 'switch', icon: 'card', keywords: ['invoice', 'payment'] },
]

export const savedSettings: Record<string, SettingValue> = {
  name: 'Northwind Studio', url: 'northwind', language: 'en-gb', timezone: 'lisbon', week: 'monday',
  theme: 'system', density: 'comfortable', textsize: 'default', counts: true, motion: true,
  digest: 'weekly', mentions: true, desktop: false, twofactor: true, sso: false, timeout: '1d',
  role: 'member', invites: true, billingemail: 'billing@northwind.example', receipts: true,
}

export const suggestedSettingIds = ['theme', 'twofactor', 'timezone', 'billingemail']
