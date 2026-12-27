/** Types and sample data for the mail order desk of the fictional Tallow Lane Books, a second hand bookshop with a cellar. All people and messages are made up. */

export type SupportChannel = 'chat' | 'email'
export type SupportStatus = 'open' | 'snoozed' | 'closed'

/** One entry in a conversation thread. */
export type SupportThreadItem =
  | { kind: 'message'; id: string; from: 'customer' | 'agent'; author: string; text: string; time: string; file?: { name: string; size: string }; article?: string; seen?: string }
  | { kind: 'note'; id: string; author: string; text: string; time: string }
  | { kind: 'event'; id: string; text: string }

/** A conversation with its thread and optional scripted customer replies. */
export type SupportConversationRecord = {
  /** Stable id. */
  id: string
  /** Id of the customer it belongs to. */
  customerId: string
  /** One line summary. */
  subject: string
  /** Where the customer wrote from. */
  channel: SupportChannel
  /** Desk that owns it, such as Returns. */
  team: string
  /** Open, snoozed or closed. */
  status: SupportStatus
  /** Agent id, or null when unassigned. */
  assignee: string | null
  /** Marks a conversation that needs a quick answer. */
  priority?: boolean
  /** True until someone opens it. */
  unread?: boolean
  /** True when a note mentions the current agent. */
  mention?: boolean
  /** Minutes the customer has been waiting for a reply, or null when nobody is waiting. */
  waitingMins: number | null
  /** Messages, notes and events, oldest first. */
  thread: SupportThreadItem[]
  /** Customer replies played back after each agent reply. */
  replies?: string[]
}

/** A customer shown in the details card. */
export type SupportCustomer = {
  /** Stable id. */
  id: string
  /** Full name. */
  name: string
  /** Shop, school or household they order for. */
  company: string
  /** Contact email. */
  email: string
  /** Kind of account, such as Standing order. */
  plan: string
  /** Orders placed this year. */
  seats: number
  /** Local time line. */
  localTime: string
  /** How they like to be reached. */
  browser: string
  /** Linked job, such as a courier reference. */
  issue?: string
  /** A private note about the customer. */
  note?: string
  /** Earlier conversations. */
  past: Array<{ id: string; subject: string; when: string }>
  /** Recent events on the account. */
  activity: Array<{ id: string; text: string; when: string }>
}

/** A teammate in the assign menu and note author. */
export type SupportAgent = { id: string; name: string; role: string }

/** Reply targets in minutes per channel. */
export const replyTarget: Record<SupportChannel, number> = { chat: 15, email: 240 }

export const sampleAgents: SupportAgent[] = [
  { id: 'ines', name: 'Ines Varga', role: 'Mail order desk' },
  { id: 'osric', name: 'Osric Penhallow', role: 'Packing and returns' },
  { id: 'thea', name: 'Thea Lindqvist', role: 'Desk lead' },
]

export const sampleCustomers: SupportCustomer[] = [
  { id: 'ottoline', name: 'Ottoline Marsh', company: 'Marsh Hall Reading Room', email: 'ottoline@marshhall.example', plan: 'Standing order', seats: 7, localTime: '16:42 local time', browser: 'Prefers post and a phone call', issue: 'PK-118 Parcel held at the depot overnight', note: 'Orders county atlases for a reading room. Short, friendly replies suit her.', past: [{ id: 'p1', subject: 'Change the delivery day', when: 'Last month' }, { id: 'p2', subject: 'Gift wrap for a donation', when: 'In March' }], activity: [{ id: 'a1', text: 'Parcel PK-118 delivered damp', when: '9 hours ago' }, { id: 'a2', text: 'Opened this conversation', when: '16:03' }] },
  { id: 'bartholomew', name: 'Bartholomew Quill', company: 'Quill and Sons Solicitors', email: 'bart@quillsons.example', plan: 'Invoice account', seats: 12, localTime: '16:42 local time', browser: 'Email only', issue: 'INV-2208 Postage added twice', past: [{ id: 'p1', subject: 'Receipt for March', when: 'Last month' }], activity: [{ id: 'a1', text: 'Paid invoice TL-2194', when: 'Yesterday' }] },
  { id: 'rosalind', name: 'Rosalind Achebe', company: 'Private collector', email: 'rosalind@achebe.example', plan: 'Single orders', seats: 2, localTime: '16:42 local time', browser: 'Chat and text message', past: [], activity: [{ id: 'a1', text: 'Asked for an order lookup', when: '26 minutes ago' }] },
  { id: 'caspian', name: 'Caspian Moyo', company: 'Moyo Field Studies', email: 'caspian@moyofield.example', plan: 'Book search', seats: 3, localTime: '16:42 local time', browser: 'Chat', issue: 'BS-310 Search for a 1962 river guide', past: [{ id: 'p1', subject: 'Search for a bird atlas', when: 'In February' }], activity: [{ id: 'a1', text: 'Search BS-310 widened to 1960 to 1965', when: '12 minutes ago' }] },
  { id: 'leopold', name: 'Leopold Fenn', company: 'Fenn Harbour Cafe', email: 'leopold@fennharbour.example', plan: 'Single orders', seats: 1, localTime: '16:42 local time', browser: 'Email', past: [], activity: [{ id: 'a1', text: 'Viewed the shipping page', when: '1 hour ago' }] },
  { id: 'hesper', name: 'Hesper Drummond', company: 'Drummond Poetry Circle', email: 'hesper@drummondcircle.example', plan: 'Standing order', seats: 5, localTime: '16:42 local time', browser: 'Email', past: [], activity: [{ id: 'a1', text: 'Sent a suggestion', when: 'Today' }] },
  { id: 'ambrose', name: 'Ambrose Kettle', company: 'Kettle Rare Maps', email: 'ambrose@kettlemaps.example', plan: 'Invoice account', seats: 9, localTime: '17:42 local time', browser: 'Email', past: [], activity: [] },
  { id: 'philippa', name: 'Philippa Stroud', company: 'Private collector', email: 'philippa@stroud.example', plan: 'Single orders', seats: 1, localTime: '16:42 local time', browser: 'Chat', past: [], activity: [] },
]

export const sampleConversations: SupportConversationRecord[] = [
  {
    id: 'ottoline', customerId: 'ottoline', subject: 'Atlas parcel arrived damp', channel: 'chat', team: 'Returns', status: 'open', assignee: 'ines', priority: true, unread: true, mention: true, waitingMins: 4,
    thread: [
      { kind: 'message', id: 's1', from: 'customer', author: 'Ottoline Marsh', time: '16:03', text: 'The parcel with the two county atlases came this morning and one corner of the box is soaked.', file: { name: 'wet-box-corner.jpg', size: '312 KB' } },
      { kind: 'message', id: 's2', from: 'agent', author: 'You', time: '16:06', text: 'Are the books damp, or only the wrapping?' },
      { kind: 'message', id: 's3', from: 'customer', author: 'Ottoline Marsh', time: '16:09', text: 'Only the first atlas. One page has a tide mark.' },
      { kind: 'note', id: 's4', author: 'Osric Penhallow', time: '16:14', text: '@Ines We packed that parcel on a wet cellar day. Offer a replacement from rack C.' },
      { kind: 'message', id: 's5', from: 'agent', author: 'You', time: '16:18', text: 'Ottoline, I will send a replacement atlas tomorrow at no charge.', article: 'How we pack parcels in damp weather', seen: 'Seen by Ottoline' },
      { kind: 'message', id: 's6', from: 'customer', author: 'Ottoline Marsh', time: '16:38', text: 'That is kind. Should I post the stained one back?' },
    ],
    replies: ['Thank you, that is generous.', 'I will post it on Thursday.'],
  },
  { id: 'bartholomew', customerId: 'bartholomew', subject: 'Postage charged twice on the invoice', channel: 'email', team: 'Mail orders', status: 'open', assignee: 'ines', unread: true, waitingMins: 420, thread: [{ kind: 'message', id: 'd1', from: 'customer', author: 'Bartholomew Quill', time: '09:40', text: 'Invoice TL-2208 lists postage on two lines. Could you check it before our clerk pays?' }] },
  { id: 'rosalind', customerId: 'rosalind', subject: 'I cannot find my order number', channel: 'chat', team: 'Mail orders', status: 'open', assignee: 'ines', mention: true, unread: true, waitingMins: 26, thread: [{ kind: 'message', id: 'c1', from: 'customer', author: 'Rosalind Achebe', time: '16:16', text: 'I paid at the counter last week and was told an email would follow. Nothing came.' }] },
  { id: 'caspian', customerId: 'caspian', subject: 'Search for a 1962 river guide', channel: 'chat', team: 'Searches', status: 'open', assignee: 'ines', waitingMins: 12, thread: [{ kind: 'message', id: 'o1', from: 'customer', author: 'Caspian Moyo', time: '16:30', text: 'Any luck with the Fenland river guide? A later printing would also do.' }] },
  { id: 'leopold', customerId: 'leopold', subject: 'Hold a book until Saturday', channel: 'email', team: 'Mail orders', status: 'open', assignee: 'osric', waitingMins: 60, thread: [{ kind: 'message', id: 'r1', from: 'customer', author: 'Leopold Fenn', time: '15:40', text: 'Can you keep the harbour cookbook behind the counter until Saturday morning?' }] },
  { id: 'hesper', customerId: 'hesper', subject: 'Idea: a poetry postal club', channel: 'email', team: 'Searches', status: 'open', assignee: null, waitingMins: null, thread: [{ kind: 'message', id: 't1', from: 'customer', author: 'Hesper Drummond', time: '14:05', text: 'Would you post one slim poetry volume a month to members of our circle?' }] },
  { id: 'ambrose', customerId: 'ambrose', subject: 'Posting maps abroad', channel: 'email', team: 'Returns', status: 'snoozed', assignee: 'ines', waitingMins: null, thread: [{ kind: 'message', id: 'a1', from: 'customer', author: 'Ambrose Kettle', time: 'Yesterday', text: 'We need tubes for three folded maps going overseas next month.' }] },
  { id: 'philippa', customerId: 'philippa', subject: 'The map arrived, thank you', channel: 'chat', team: 'Mail orders', status: 'closed', assignee: 'ines', waitingMins: null, thread: [{ kind: 'message', id: 'n1', from: 'customer', author: 'Philippa Stroud', time: 'Monday', text: 'It arrived safely and looks lovely on the wall.' }] },
]

export const savedReplies = [
  { id: 'looking', title: 'Looking into it', text: 'Thank you for writing. I am checking this now and will update you here.' },
  { id: 'photo', title: 'Ask for a photo', text: 'Could you send a photo of the box and the page? It helps me decide the fix.' },
  { id: 'replace', title: 'Replacement offer', text: 'I will send a replacement copy from the cellar at no charge. There is no need to wait for the damaged one to come back.' },
]

export const articles = [
  { id: 'damp', title: 'How we pack parcels in damp weather' },
  { id: 'return', title: 'Return a book by post' },
  { id: 'search', title: 'Ask us to search for a title' },
]
