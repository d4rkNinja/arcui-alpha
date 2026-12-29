// A fuller queue for InboxTriage: the shared sample conversations plus a few more waiting for an owner.
import { sampleConversations, type SupportConversationRecord, type SupportCustomer } from './support-conversation-data'

const person = (name: string, title: string, company: string, domain: string, extra: Partial<SupportCustomer> = {}): SupportCustomer => ({
  name, title, company, email: `${name.split(' ')[0].toLowerCase()}@${domain}`, phone: '+1 415 555 0132', plan: 'Team, monthly', price: '$160 a month', seats: '7 of 8 used', since: 'January 2026', place: 'Toronto', ...extra,
})

const extra: SupportConversationRecord[] = [
  {
    id: 'queue', subject: 'Preview deploys stuck in the queue', channel: 'Chat', priority: 'urgent', status: 'open', assignee: null, due: -8, unread: true, tags: ['Deploys'],
    customer: person('Ana Ribeiro', 'Tech lead', 'Parcelwise', 'parcelwise.pt', { place: 'Porto', online: 'Viewing deployments' }),
    messages: [{ id: 'q1', kind: 'customer', author: 'Ana Ribeiro', text: 'Every preview has been “queued” for 20 minutes and we have a release at noon.', time: '09:52' }],
    history: [], note: '', answer: 'They started building. Thank you for the quick help.',
  },
  {
    id: 'soc2', subject: 'Request for the SOC 2 report', channel: 'Email', priority: 'normal', status: 'open', assignee: null, due: 240, unread: false, tags: ['Security'],
    customer: person('Liam Ferguson', 'Procurement', 'Aldergate Bank', 'aldergate.co.uk', { plan: 'Enterprise, yearly', price: '$24,000 a year', seats: '88 of 120 used', place: 'Edinburgh' }),
    messages: [{ id: 'c1', kind: 'customer', author: 'Liam Ferguson', text: 'Our vendor review needs your latest SOC 2 Type II report. Who can send it under NDA?', time: '08:11' }],
    history: [], note: '', answer: 'Received and filed. Thanks.',
  },
  {
    id: 'node', subject: 'Branch previews use the wrong Node version', channel: 'Slack', priority: 'normal', status: 'open', assignee: sampleConversations[0].assignee, due: 28, unread: true, tags: ['Deploys', 'Bug'],
    customer: person('Noor Aziz', 'Frontend engineer', 'Sable & Co', 'sable.co'),
    messages: [{ id: 'n1', kind: 'customer', author: 'Noor Aziz', text: 'Production builds on Node 22 but previews still pick 18. We set it in project settings.', time: '09:41' }],
    history: [{ title: 'Monorepo build settings', date: '19 Sep', summary: 'Set the root directory for the web package.' }],
    note: '', answer: 'Setting it in package.json fixed the previews.',
  },
]

export const sampleQueue: SupportConversationRecord[] = [...sampleConversations, ...extra]
