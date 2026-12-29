export type ChannelId = 'email' | 'push' | 'slack' | 'inApp'
export type Channel = { id: ChannelId; label: string; short: string }
export type EventPreview = {
  email: { subject: string; preheader: string }
  push: { title: string; body: string }
  slack: { lead: string; detail: string }
  inApp: { text: string; context: string }
}
export type NotificationEvent = {
  id: string
  label: string
  /** Icon key, resolved by the component. */
  icon: 'mention' | 'reply' | 'direct' | 'assign' | 'due' | 'status' | 'security' | 'digest'
  preview: EventPreview
  /** Person who triggers the event. Events without one use the product mark. */
  actor?: string
  /** Channels that stay on, with the reason. */
  locked?: Partial<Record<ChannelId, string>>
  /** Reason the event cannot be muted. */
  unmutable?: string
}
export type EventCategory = { id: string; label: string; events: NotificationEvent[] }
export type Project = { id: string; name: string; lead: string }
export type Routing = Record<string, Record<ChannelId, boolean>>
export type Overrides = Record<string, Record<string, Partial<Record<ChannelId, boolean>>>>
export type NotificationPreferencesState = { routing: Routing; muted: string[]; overrides: Overrides }
export type Recipient = { name: string; email: string; workspace: string }

export const channels: Channel[] = [
  { id: 'email', label: 'Email', short: 'Email' },
  { id: 'push', label: 'Push', short: 'Push' },
  { id: 'slack', label: 'Slack', short: 'Slack' },
  { id: 'inApp', label: 'In-app', short: 'In-app' },
]

/** One sample message written for every channel from the same two lines. */
const sample = (title: string, body: string, context: string): EventPreview => ({
  email: { subject: title, preheader: body },
  push: { title, body },
  slack: { lead: title, detail: body },
  inApp: { text: title, context },
})

export const categories: EventCategory[] = [
  {
    id: 'conversations',
    label: 'Conversations',
    events: [
      { id: 'mention', label: 'Mentions', icon: 'mention', actor: 'Jasmine Brooks', preview: sample('Jasmine Brooks mentioned you in Checkout copy review', '@Maya can you look at the empty cart state before Thursday?', 'Website redesign, now') },
      { id: 'reply', label: 'Replies', icon: 'reply', actor: 'Sam Okafor', preview: sample('Sam Okafor replied to your comment', 'Shipped the fix. The totals match the invoice now.', 'Billing migration, 4 min ago') },
      { id: 'direct', label: 'Direct messages', icon: 'direct', actor: 'Dana Reyes', preview: sample('Dana Reyes sent you a message', 'Do you have ten minutes for the release notes?', 'Direct message, 12 min ago') },
    ],
  },
  {
    id: 'tasks',
    label: 'Tasks',
    events: [
      { id: 'assigned', label: 'Assigned to you', icon: 'assign', actor: 'Priya Natarajan', preview: sample('Priya Natarajan assigned you a task', 'Write the migration plan for invoices. Due Friday.', 'Billing migration, 1 hour ago') },
      { id: 'due', label: 'Due tomorrow', icon: 'due', preview: sample('2 tasks are due tomorrow', 'Review the pricing page and update the onboarding email.', 'Reminder, 18:00') },
      { id: 'status', label: 'Status changes', icon: 'status', actor: 'Jordan Reyes', preview: sample('Jordan Reyes moved a task to Done', 'Offline sync on the settings screen is finished.', 'Mobile app, yesterday') },
    ],
  },
  {
    id: 'account',
    label: 'Account',
    events: [
      { id: 'signin', label: 'New sign-in', icon: 'security', locked: { email: 'Sign-in alerts are always emailed' }, unmutable: 'Sign-in alerts cannot be muted', preview: sample('New sign-in from Berlin', 'Firefox on a ThinkPad. If this was not you, end the session.', 'Security, just now') },
      { id: 'summary', label: 'Weekly summary', icon: 'digest', preview: sample('Your week in Northline', '14 tasks finished, 3 still open.', 'Monday, 07:00') },
    ],
  },
]

export const projects: Project[] = [
  { id: 'web', name: 'Website redesign', lead: 'Jasmine Brooks' },
  { id: 'billing', name: 'Billing migration', lead: 'Sam Okafor' },
  { id: 'mobile', name: 'Mobile app', lead: 'Dana Reyes' },
]

const row = (email: boolean, push: boolean, slack: boolean, inApp: boolean) => ({ email, push, slack, inApp })
export const defaultRouting: Routing = {
  mention: row(true, true, true, true),
  reply: row(false, true, false, true),
  direct: row(false, true, true, true),
  assigned: row(true, true, false, true),
  due: row(true, true, false, true),
  status: row(false, false, false, true),
  signin: row(true, true, false, true),
  summary: row(true, false, false, false),
}

export const defaultOverrides: Overrides = {
  web: { assigned: { slack: true } },
  billing: { status: { email: true }, mention: { push: false } },
}

export const defaultRecipient: Recipient = { name: 'Maya Chen', email: 'maya.chen@northline.example', workspace: 'Northline' }
