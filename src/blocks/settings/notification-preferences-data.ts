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
  /** Person who triggers the event. Events without one use the app mark. */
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

export const categories: EventCategory[] = [
  {
    id: 'conversations',
    label: 'Conversations',
    events: [
      { id: 'mentions', label: 'Mentions', icon: 'mention', actor: 'Jasmine Brooks', preview: { email: { subject: 'Jasmine Brooks mentioned you in Checkout copy review', preheader: '@Emma can you take a pass on the empty cart state before Thursday?' }, push: { title: 'Jasmine Brooks mentioned you', body: '@Emma can you take a pass on the empty cart state before Thursday?' }, slack: { lead: 'Jasmine Brooks mentioned you in Checkout copy review', detail: '@Emma can you take a pass on the empty cart state before Thursday?' }, inApp: { text: 'Jasmine Brooks mentioned you', context: 'Checkout copy review · 2 min ago' } } },
      { id: 'replies', label: 'Replies', icon: 'reply', actor: 'Marcus Johnson', preview: { email: { subject: 'Marcus Johnson replied to your comment', preheader: 'Agreed, the shorter label tests better on small screens.' }, push: { title: 'Marcus Johnson replied', body: 'Agreed, the shorter label tests better on small screens.' }, slack: { lead: 'Marcus Johnson replied to your comment on Pricing page', detail: 'Agreed, the shorter label tests better on small screens.' }, inApp: { text: 'Marcus Johnson replied to you', context: 'Pricing page · 14 min ago' } } },
      { id: 'direct', label: 'Direct messages', icon: 'direct', actor: 'Sofia Ramirez', preview: { email: { subject: 'New message from Sofia Ramirez', preheader: 'Do you have ten minutes to walk through the onboarding flow?' }, push: { title: 'Sofia Ramirez', body: 'Do you have ten minutes to walk through the onboarding flow?' }, slack: { lead: 'Sofia Ramirez sent you a message', detail: 'Do you have ten minutes to walk through the onboarding flow?' }, inApp: { text: 'Sofia Ramirez sent you a message', context: 'Direct message · 1 hour ago' } } },
    ],
  },
  {
    id: 'tasks',
    label: 'Tasks',
    events: [
      { id: 'assigned', label: 'Assigned to you', icon: 'assign', actor: 'Ryan Sullivan', preview: { email: { subject: 'Ryan Sullivan assigned you Fix address validation', preheader: 'Due Friday. High priority. Part of the Checkout project.' }, push: { title: 'New task assigned', body: 'Fix address validation, due Friday' }, slack: { lead: 'Ryan Sullivan assigned you a task', detail: 'Fix address validation, due Friday' }, inApp: { text: 'Ryan Sullivan assigned you Fix address validation', context: 'Checkout · 3 hours ago' } } },
      { id: 'due', label: 'Due tomorrow', icon: 'due', preview: { email: { subject: '3 tasks are due tomorrow', preheader: 'Fix address validation, Update receipt copy and 1 more.' }, push: { title: '3 tasks due tomorrow', body: 'Fix address validation and 2 more' }, slack: { lead: 'Reminder: 3 tasks are due tomorrow', detail: 'Fix address validation, Update receipt copy and 1 more' }, inApp: { text: '3 tasks are due tomorrow', context: 'Reminder · 9:00 AM' } } },
      { id: 'status', label: 'Status changes', icon: 'status', actor: 'Hannah Walsh', preview: { email: { subject: 'Hannah Walsh moved Receipt copy to Done', preheader: 'The task was completed ahead of schedule.' }, push: { title: 'Receipt copy is done', body: 'Hannah Walsh moved it to Done' }, slack: { lead: 'Hannah Walsh moved Receipt copy to Done', detail: 'Completed ahead of schedule' }, inApp: { text: 'Hannah Walsh moved Receipt copy to Done', context: 'Checkout · yesterday' } } },
    ],
  },
  {
    id: 'account',
    label: 'Account',
    events: [
      { id: 'security', label: 'Security alerts', icon: 'security', locked: { email: 'Sign-in alerts always go to email' }, unmutable: 'Security alerts cannot be muted', preview: { email: { subject: 'New sign-in to your account', preheader: 'A new device signed in from Lisbon. If this was not you, secure your account.' }, push: { title: 'New sign-in', body: 'A new device signed in from Lisbon' }, slack: { lead: 'New sign-in to your account', detail: 'A new device signed in from Lisbon' }, inApp: { text: 'New sign-in from Lisbon', context: 'Security · just now' } } },
      { id: 'digest', label: 'Weekly digest', icon: 'digest', preview: { email: { subject: 'Your week at Northwind', preheader: '12 tasks closed, 4 comments waiting for you.' }, push: { title: 'Your weekly digest', body: '12 tasks closed, 4 comments waiting' }, slack: { lead: 'Your weekly digest is ready', detail: '12 tasks closed, 4 comments waiting for you' }, inApp: { text: 'Your weekly digest is ready', context: 'Monday · 8:00 AM' } } },
    ],
  },
]

export const projects: Project[] = [
  { id: 'checkout', name: 'Checkout', lead: 'Jasmine Brooks' },
  { id: 'onboarding', name: 'Onboarding', lead: 'Sofia Ramirez' },
  { id: 'mobile', name: 'Mobile app', lead: 'Ryan Sullivan' },
]

const row = (email: boolean, push: boolean, slack: boolean, inApp: boolean) => ({ email, push, slack, inApp })
export const defaultRouting: Routing = {
  mentions: row(true, true, true, true),
  replies: row(false, true, false, true),
  direct: row(false, true, true, true),
  assigned: row(true, true, false, true),
  due: row(true, true, false, true),
  status: row(false, false, false, true),
  security: row(true, true, false, true),
  digest: row(true, false, false, false),
}

export const defaultOverrides: Overrides = {
  checkout: { replies: { email: true }, status: { push: true } },
  mobile: { mentions: { slack: false } },
}

export const defaultRecipient: Recipient = { name: 'Emma Collins', email: 'emma@northwind.studio', workspace: 'Northwind' }
