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
  /** Person who triggers the event. Events without one use the team mark. */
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
  { id: 'push', label: 'Pager app', short: 'Pager' },
  { id: 'slack', label: 'Radio relay', short: 'Radio' },
  { id: 'inApp', label: 'Base board', short: 'Board' },
]

export const categories: EventCategory[] = [
  {
    id: 'callouts',
    label: 'Callouts',
    events: [
      { id: 'callout', label: 'New callout', icon: 'mention', actor: 'Bryn Halloran', preview: { email: { subject: 'Callout 41: walker overdue on Harrow Edge', preheader: 'Bryn Halloran opened a callout. Muster at the base hut by 18:30.' }, push: { title: 'Callout 41, muster 18:30', body: 'Walker overdue on Harrow Edge. Bring winter kit.' }, slack: { lead: 'Callout 41 opened by Bryn Halloran', detail: 'Walker overdue on Harrow Edge. Muster at the base hut by 18:30.' }, inApp: { text: 'Callout 41 is open', context: 'Harrow Edge · 2 min ago' } } },
      { id: 'standdown', label: 'Stand down', icon: 'reply', actor: 'Ioan Peverell', preview: { email: { subject: 'Callout 41 stood down', preheader: 'The walker found their own way to the road. No team needed.' }, push: { title: 'Callout 41 stood down', body: 'The walker is safe. Return to base.' }, slack: { lead: 'Ioan Peverell stood down callout 41', detail: 'The walker is safe. Teams may return to base.' }, inApp: { text: 'Callout 41 stood down', context: 'Harrow Edge · 14 min ago' } } },
      { id: 'radio', label: 'Radio check requests', icon: 'direct', actor: 'Maren Tolliver', preview: { email: { subject: 'Maren Tolliver asked for a radio check', preheader: 'Please confirm your handset is charged and on channel 3.' }, push: { title: 'Radio check', body: 'Confirm your handset is on channel 3.' }, slack: { lead: 'Maren Tolliver asked for a radio check', detail: 'Please confirm your handset is charged and on channel 3.' }, inApp: { text: 'Radio check requested', context: 'Control room · 1 hour ago' } } },
    ],
  },
  {
    id: 'rota',
    label: 'Rota',
    events: [
      { id: 'vehicle', label: 'Vehicle assigned', icon: 'assign', actor: 'Tobias Wren', preview: { email: { subject: 'You are driving the Land Rover on Saturday', preheader: 'Pick up the keys from the base hut by 07:30. Fuel card is in the glovebox.' }, push: { title: 'Vehicle assigned', body: 'Land Rover, Saturday. Keys at the base hut.' }, slack: { lead: 'Tobias Wren assigned you the Land Rover', detail: 'Saturday, keys at the base hut by 07:30' }, inApp: { text: 'You are driving the Land Rover on Saturday', context: 'Rota · 3 hours ago' } } },
      { id: 'training', label: 'Training tomorrow', icon: 'due', preview: { email: { subject: 'Rope rescue training starts at 09:00 tomorrow', preheader: 'Bring harness, helmet and two prusiks. Meet at the quarry car park.' }, push: { title: 'Training tomorrow', body: 'Rope rescue, 09:00, quarry car park' }, slack: { lead: 'Reminder: rope rescue training tomorrow', detail: '09:00 at the quarry car park. Bring harness, helmet and two prusiks.' }, inApp: { text: 'Rope rescue training is tomorrow', context: 'Reminder · 18:00' } } },
      { id: 'kit', label: 'Kit check results', icon: 'status', actor: 'Linnea Ostrander', preview: { email: { subject: 'Linnea Ostrander passed the stretcher kit check', preheader: 'Two straps replaced. The stretcher is back on the shelf.' }, push: { title: 'Stretcher kit passed', body: 'Linnea Ostrander replaced two straps' }, slack: { lead: 'Linnea Ostrander passed the stretcher kit check', detail: 'Two straps replaced. Back on the shelf.' }, inApp: { text: 'Stretcher kit passed its check', context: 'Store room · yesterday' } } },
    ],
  },
  {
    id: 'safety',
    label: 'Safety',
    events: [
      { id: 'weather', label: 'Weather warnings', icon: 'security', locked: { push: 'Avalanche and storm warnings always reach the pager app' }, unmutable: 'Weather warnings cannot be muted', preview: { email: { subject: 'Storm warning for the high fells from 15:00', preheader: 'Gusts above 80 km/h expected on the ridge. Check before you travel.' }, push: { title: 'Storm warning from 15:00', body: 'Gusts above 80 km/h on the high fells' }, slack: { lead: 'Storm warning for the high fells', detail: 'Gusts above 80 km/h from 15:00. Check before you travel.' }, inApp: { text: 'Storm warning from 15:00', context: 'Weather · just now' } } },
      { id: 'summary', label: 'Weekly summary', icon: 'digest', preview: { email: { subject: 'Your week with Kestrel Ridge Rescue', preheader: '3 callouts attended, 2 training nights still open.' }, push: { title: 'Your weekly summary', body: '3 callouts attended, 2 training nights open' }, slack: { lead: 'Your weekly summary is ready', detail: '3 callouts attended, 2 training nights still open' }, inApp: { text: 'Your weekly summary is ready', context: 'Monday · 07:00' } } },
    ],
  },
]

export const projects: Project[] = [
  { id: 'winter', name: 'Winter team', lead: 'Bryn Halloran' },
  { id: 'dogs', name: 'Search dogs', lead: 'Maren Tolliver' },
  { id: 'cave', name: 'Cave unit', lead: 'Tobias Wren' },
]

const row = (email: boolean, push: boolean, slack: boolean, inApp: boolean) => ({ email, push, slack, inApp })
export const defaultRouting: Routing = {
  callout: row(true, true, true, true),
  standdown: row(false, true, false, true),
  radio: row(false, true, true, true),
  vehicle: row(true, true, false, true),
  training: row(true, true, false, true),
  kit: row(false, false, false, true),
  weather: row(true, true, false, true),
  summary: row(true, false, false, false),
}

export const defaultOverrides: Overrides = {
  dogs: { radio: { email: true }, training: { slack: true } },
  cave: { vehicle: { inApp: false }, summary: { push: true } },
  winter: { weather: { slack: true } },
}

export const defaultRecipient: Recipient = { name: 'Orla Fenwick', email: 'orla@kestrelridge.example', workspace: 'Kestrel Ridge Rescue' }
