/** Settings schema for the workspace settings block: sections, settings and the saved values. Replace with your own. The search, the section rail and the setting rows all read from here. */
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
  { id: 'general', label: 'General', description: 'Name, address and regional formats.', icon: 'sliders' },
  { id: 'appearance', label: 'Appearance', description: 'How the workspace looks for you.', icon: 'palette' },
  { id: 'notifications', label: 'Notifications', description: 'What reaches your inbox and how often.', icon: 'bell' },
  { id: 'security', label: 'Security', description: 'Sign-in rules for everyone in the workspace.', icon: 'shield' },
  { id: 'members', label: 'Members', description: 'Who can join and what they can do.', icon: 'users' },
  { id: 'billing', label: 'Billing', description: 'Invoices and usage.', icon: 'card' },
]

const emailError = (v: string) => (/^\S+@\S+\.\S+$/.test(v) ? '' : 'Enter an address like name@example.com.')

export const settingDefinitions: SettingDefinition[] = [
  { id: 'name', section: 'general', label: 'Workspace name', description: 'Appears in invites and emails.', kind: 'text', icon: 'building', keywords: ['rename', 'title', 'organisation'], validate: (v) => (v.trim() ? '' : 'Give the workspace a name.') },
  { id: 'url', section: 'general', label: 'Workspace URL', description: 'Old links stop working after 30 days.', kind: 'text', icon: 'link', prefix: 'northline.app/', keywords: ['slug', 'address', 'link', 'domain'], validate: (v) => (/^[a-z0-9-]{3,}$/.test(v) ? '' : 'Use 3 or more lowercase letters, numbers or dashes.') },
  { id: 'language', section: 'general', label: 'Language', description: 'Used for dates, numbers and labels.', kind: 'select', icon: 'globe', keywords: ['locale', 'translation'], options: [{ value: 'en-gb', label: 'English (UK)' }, { value: 'pt', label: 'Portuguese' }, { value: 'de', label: 'German' }, { value: 'ja', label: 'Japanese' }] },
  { id: 'timezone', section: 'general', label: 'Time zone', description: 'Due dates and digests follow it.', kind: 'select', icon: 'clock', keywords: ['utc', 'gmt', 'zone'], options: [{ value: 'lisbon', label: 'Lisbon (GMT+1)' }, { value: 'berlin', label: 'Berlin (GMT+2)' }, { value: 'tokyo', label: 'Tokyo (GMT+9)' }, { value: 'denver', label: 'Denver (GMT-6)' }] },
  { id: 'week', section: 'general', label: 'First day of the week', description: 'Sets calendars and weekly reports.', kind: 'segmented', icon: 'calendar', keywords: ['calendar', 'monday', 'sunday'], options: [{ value: 'mon', label: 'Monday' }, { value: 'sun', label: 'Sunday' }] },

  { id: 'theme', section: 'appearance', label: 'Theme', description: 'Follow your device or choose one.', kind: 'segmented', icon: 'palette', keywords: ['dark mode', 'light', 'colour'], options: [{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }, { value: 'system', label: 'System' }] },
  { id: 'density', section: 'appearance', label: 'Density', description: 'Compact shows more rows in tables.', kind: 'segmented', icon: 'layout', keywords: ['compact', 'spacing', 'rows'], options: [{ value: 'comfortable', label: 'Comfortable' }, { value: 'compact', label: 'Compact' }] },
  { id: 'textsize', section: 'appearance', label: 'Text size', description: 'Scales text across the app.', kind: 'select', icon: 'type', keywords: ['font', 'zoom', 'large'], options: [{ value: 'small', label: 'Small' }, { value: 'default', label: 'Default' }, { value: 'large', label: 'Large' }] },
  { id: 'motion', section: 'appearance', label: 'Reduce movement', description: 'Swap sliding panels for short fades.', kind: 'switch', icon: 'zap', keywords: ['animation', 'motion', 'accessibility'] },

  { id: 'mentions', section: 'notifications', label: 'Mentions', description: 'When someone writes your name.', kind: 'switch', icon: 'bell', keywords: ['@', 'comment', 'email'] },
  { id: 'deploys', section: 'notifications', label: 'Failed deploys', description: 'Builds that fail on a branch you own.', kind: 'switch', icon: 'zap', keywords: ['build', 'alert', 'ci'] },
  { id: 'digest', section: 'notifications', label: 'Weekly summary', description: 'What shipped, sent on Monday morning.', kind: 'switch', icon: 'mail', keywords: ['digest', 'report', 'email'] },
  { id: 'delivery', section: 'notifications', label: 'Email delivery', description: 'Group emails to get fewer of them.', kind: 'select', icon: 'mail', keywords: ['batch', 'frequency', 'noise'], options: [{ value: 'instant', label: 'As it happens' }, { value: 'hourly', label: 'Every hour' }, { value: 'daily', label: 'Once a day' }] },

  { id: 'twofactor', section: 'security', label: 'Require two-factor', description: 'Everyone confirms sign-in with a second step.', kind: 'switch', icon: 'shield', keywords: ['2fa', 'mfa', 'authenticator'] },
  { id: 'sso', section: 'security', label: 'Single sign-on only', description: 'Turns off password sign-in.', kind: 'switch', icon: 'key', keywords: ['sso', 'saml', 'directory'] },
  { id: 'session', section: 'security', label: 'Session length', description: 'Idle people are signed out after this.', kind: 'select', icon: 'clock', keywords: ['timeout', 'logout', 'idle'], options: [{ value: '1h', label: '1 hour' }, { value: '24h', label: '24 hours' }, { value: '7d', label: '7 days' }, { value: '30d', label: '30 days' }] },
  { id: 'audit', section: 'security', label: 'Audit log history', description: 'How long changes are kept.', kind: 'select', icon: 'shield', keywords: ['retention', 'log', 'history'], options: [{ value: '90d', label: '90 days' }, { value: '1y', label: '1 year' }, { value: '3y', label: '3 years' }] },

  { id: 'role', section: 'members', label: 'Default role', description: 'Given to people who join by invite link.', kind: 'select', icon: 'users', keywords: ['permissions', 'access'], options: [{ value: 'viewer', label: 'Viewer' }, { value: 'editor', label: 'Editor' }, { value: 'admin', label: 'Admin' }] },
  { id: 'invites', section: 'members', label: 'Who can invite', description: 'Others send a request to an admin.', kind: 'segmented', icon: 'users', keywords: ['add people', 'invite'], options: [{ value: 'admins', label: 'Admins' }, { value: 'everyone', label: 'Everyone' }] },
  { id: 'guests', section: 'members', label: 'Guest access', description: 'Guests see only what is shared with them.', kind: 'switch', icon: 'users', keywords: ['external', 'share'] },
  { id: 'domains', section: 'members', label: 'Allowed email domain', description: 'These addresses can join without an invite.', kind: 'text', icon: 'globe', keywords: ['domain', 'join'], placeholder: 'yourcompany.com', validate: (v) => (!v || /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(v) ? '' : 'Enter a domain like yourcompany.com.') },

  { id: 'billingemail', section: 'billing', label: 'Billing email', description: 'Invoices and payment notices go here.', kind: 'text', icon: 'mail', keywords: ['invoice', 'receipt', 'accounts'], placeholder: 'billing@example.com', validate: emailError },
  { id: 'usage', section: 'billing', label: 'Usage warning', description: 'Email admins before the plan limit.', kind: 'select', icon: 'card', keywords: ['limit', 'quota', 'spend'], options: [{ value: '50', label: 'At 50%' }, { value: '80', label: 'At 80%' }, { value: '95', label: 'At 95%' }] },
  { id: 'receipts', section: 'billing', label: 'Attach invoice PDFs', description: 'Adds the file to each billing email.', kind: 'switch', icon: 'card', keywords: ['pdf', 'invoice'] },
]

export const savedSettings: Record<string, SettingValue> = {
  name: 'Northline', url: 'northline', language: 'en-gb', timezone: 'lisbon', week: 'mon',
  theme: 'system', density: 'comfortable', textsize: 'default', motion: false,
  mentions: true, deploys: true, digest: false, delivery: 'hourly',
  twofactor: true, sso: false, session: '24h', audit: '1y',
  role: 'editor', invites: 'admins', guests: true, domains: 'northline.example',
  billingemail: 'billing@northline.example', usage: '80', receipts: true,
}

export const suggestedSettingIds = ['twofactor', 'theme', 'billingemail', 'session', 'delivery']
