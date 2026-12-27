/** Types and sample data for the buying inbox of the fictional Tallow Lane Books, a second hand bookshop with a cellar. People offer books to the shop and the buyers triage them. All people, messages and numbers are made up. */

export type TriageStatus = 'open' | 'snoozed' | 'resolved'
export type TriageChannel = 'email' | 'chat'

/** One message in a conversation. Notes are internal. */
export type TriageMessage = { id: string; from: 'customer' | 'agent' | 'note' | 'event'; author: string; text: string; time: string }

/** A conversation in the inbox. */
export type TriageConversation = {
  /** Stable id. */
  id: string
  /** Id of the person offering the books. */
  customerId: string
  /** One line summary. */
  subject: string
  /** How the offer arrived. */
  channel: TriageChannel
  /** Open, snoozed or resolved. */
  status: TriageStatus
  /** Marks an offer that cannot wait, such as books in a damp room. */
  urgent?: boolean
  /** Tag names, matching the tags prop. */
  tags: string[]
  /** Agent id, or null when unassigned. */
  assignee: string | null
  /** True until someone opens it. */
  unread?: boolean
  /** Minutes since the last message from the seller. */
  ageMins: number
  /** Minutes left to reply, or null when answered. */
  dueMins: number | null
  /** Messages, notes and events, oldest first. */
  messages: TriageMessage[]
}

/** A person who offered books, shown in the sender strip. */
export type TriageCustomer = {
  /** Stable id. */
  id: string
  /** Full name. */
  name: string
  /** Email address. */
  email: string
  /** Household, society or business the books come from. */
  company: string
  /** Kind of seller, such as Regular seller. */
  plan: string
  /** Lots the shop has bought from them so far. */
  seats: number
  /** Dollars paid out to them so far. */
  mrr: number
  /** Number of payments made to them. */
  invoices: number
  /** Local time line. */
  localTime: string
  /** Linked job, such as a collection reference. */
  issue?: string
  /** Set when a payment went out twice; shows a void action. */
  duplicateCharge?: string
  /** Earlier conversations. */
  past: string[]
}

/** A buyer in the assign menu and the team list. */
export type TriageAgent = { id: string; name: string; role: string; capacity: number; away?: string }

/** A tag and the tone it is drawn in. */
export type TriageTag = { name: string; tone: 'danger' | 'warning' | 'accent' | 'success' | 'neutral' }

export const sampleTags: TriageTag[] = [
  { name: 'Damp or mould', tone: 'danger' },
  { name: 'Rare find', tone: 'warning' },
  { name: 'Valuation', tone: 'accent' },
  { name: 'House clearance', tone: 'success' },
  { name: 'Enquiry', tone: 'neutral' },
]

export const sampleAgents: TriageAgent[] = [
  { id: 'wren', name: 'Wren Halloran', role: 'Head buyer', capacity: 8 },
  { id: 'idris', name: 'Idris Okafor', role: 'Buyer', capacity: 8 },
  { id: 'odette', name: 'Odette Slade', role: 'Cellar keeper', capacity: 6, away: 'Back at 2 PM' },
]

const names: Array<[string, string, string]> = [
  ['hollis', 'Hollis Ashby', 'ashby.example'], ['beatrix', 'Beatrix Lowell', 'lowellhouse.example'], ['quentin', 'Quentin Mabry', 'mabry.example'],
  ['seraphina', 'Seraphina Ouellet', 'ouellet.example'], ['ignatz', 'Ignatz Brandt', 'brandt.example'], ['philomena', 'Philomena Rowe', 'rowe.example'],
  ['barnaby', 'Barnaby Crewe', 'crewe.example'], ['delphine', 'Delphine Marchetti', 'marchetti.example'], ['cormac', 'Cormac Doyle', 'doyle.example'],
  ['ottilie', 'Ottilie Frame', 'frameglass.example'], ['lucian', 'Lucian Ferreira', 'ferreira.example'], ['agnes', 'Agnes Pell', 'pell.example'],
  ['tobias', 'Tobias Wyndham', 'wyndham.example'], ['clementine', 'Clementine Rao', 'rao.example'], ['ezra', 'Ezra Gantry', 'gantry.example'], ['fenwick', 'Fenwick Dale', 'dale.example'],
]
const companies = ['Ashby Family Estate', 'Lowell House', 'Mabry Antiques', 'Ouellet Choral Society', 'Brandt Print Works', 'Rowe Parish Archive', 'Crewe Boat Club', 'Marchetti Cookery School', 'Doyle Family', 'Frame and Glass Gallery', 'Ferreira Law Library', 'Pell Cottage', 'Wyndham Hall', 'Rao Waiting Room', 'Gantry Mill Museum', 'Dale Retreat']

export const sampleCustomers: TriageCustomer[] = names.map(([id, name, domain], i) => ({
  id, name, email: `${id}@${domain}`, company: companies[i], plan: i % 3 === 0 ? 'Regular seller' : 'First time seller', seats: 1 + ((i * 7) % 9), mrr: 120 + i * 45, invoices: 1 + (i % 6), localTime: `${9 + (i % 8)}:${i % 2 ? '12' : '40'} local time`,
  issue: id === 'hollis' ? 'LOT-142 Pickup address needs a gate code' : id === 'ignatz' ? 'LOT-61 Type cabinets are too heavy for the lift' : undefined,
  duplicateCharge: id === 'beatrix' ? 'Two payments of $149 went out on 3 November for lot 41' : undefined,
  past: i % 2 ? ['Rare book enquiry'] : ['Collection day', 'Receipt question'],
}))

const msg = (id: string, from: TriageMessage['from'], author: string, text: string, time: string): TriageMessage => ({ id, from, author, text, time })

type Row = [id: string, subject: string, channel: TriageChannel, status: TriageStatus, tags: string[], assignee: string | null, age: number, due: number | null, flags: string, body: string]
const rows: Row[] = [
  ['hollis', 'Greenhouse of botany books, damp getting in', 'email', 'open', ['Damp or mould', 'Valuation'], 'wren', 4, 18, 'uu', 'My late uncle left about 200 botany books in his greenhouse. Damp is getting in and we must clear it this week.'],
  ['beatrix', 'We were paid twice for lot 41', 'email', 'open', ['House clearance'], 'wren', 12, 22, 'u', 'Two identical payments reached our account for the loft lot. Could one be taken back?'],
  ['quentin', 'Is a signed atlas worth a valuation visit?', 'email', 'open', ['Rare find'], 'wren', 26, 90, '', 'I have a signed county atlas from 1887. Is it worth your coming out to see it?'],
  ['seraphina', 'Choir library: 300 scores to rehome', 'email', 'open', ['Valuation', 'House clearance'], 'wren', 48, 120, '', 'Our society is closing its library. Would you take the scores as one lot?'],
  ['ignatz', 'Print shop closing, type specimen books', 'chat', 'open', ['Rare find'], 'wren', 60, 75, 'u', 'We are closing the print shop and have shelves of old type specimen books.'],
  ['philomena', 'Can the parish archive give you duplicates?', 'email', 'open', ['Enquiry'], 'idris', 120, 150, '', 'We hold several duplicates of the parish magazine. Would the shop want them?'],
  ['barnaby', 'Boat club shelf with salt damage', 'email', 'open', ['Damp or mould'], null, 125, 28, 'u', 'The clubhouse shelf of sailing books has gone white with salt. Are they worth saving?'],
  ['delphine', 'Cookery school cellar full of recipe books', 'email', 'open', ['Valuation', 'House clearance'], null, 180, 200, '', 'Our cellar holds about 400 recipe books. We are moving in the new year.'],
  ['cormac', 'Collecting day for a house sale', 'email', 'open', ['House clearance'], 'idris', 240, 300, '', 'Could your van collect from the house on the 21st? There are about twelve boxes.'],
  ['ottilie', 'Gallery catalogues from the 1970s to 1990s', 'email', 'open', ['Valuation', 'Rare find'], 'idris', 300, 360, '', 'We are clearing our back room of exhibition catalogues. Do you buy these?'],
  ['lucian', 'Law library set, offered by letter', 'email', 'snoozed', ['Valuation'], 'idris', 360, null, '', 'I am offering a bound law reports set from the old chambers library.'],
  ['agnes', 'Whose name goes on the receipt?', 'email', 'open', ['Enquiry'], 'idris', 1440, 500, '', 'The cottage is in my mother\u2019s name. Should the receipt carry hers or mine?'],
  ['tobias', 'Pause our collection until spring', 'email', 'snoozed', ['Enquiry'], 'wren', 2000, null, '', 'Can we move the hall clearance to April, after the damp survey?'],
  ['clementine', 'Waiting room magazines', 'email', 'snoozed', ['Enquiry'], 'idris', 3000, null, '', 'Do you take old magazines, or only books?'],
  ['ezra', 'Thanks for the quick collection', 'chat', 'resolved', [], 'wren', 5000, null, '', 'Everything was gone by noon. Thank you!'],
  ['fenwick', 'How do I drop off books?', 'chat', 'resolved', [], 'idris', 6000, null, '', 'Found the side door. Thanks.'],
]

const clock = (i: number) => `${9 + (i % 4)}:${i % 2 ? '14' : '40'} ${i % 5 === 0 ? 'PM' : 'AM'}`

export const sampleConversations: TriageConversation[] = rows.map(([id, subject, channel, status, tags, assignee, ageMins, dueMins, flags, body], i) => {
  const customer = names.find((n) => n[0] === id)?.[1] ?? 'Seller'
  const messages: TriageMessage[] = [msg(`${id}-1`, 'customer', customer, body, clock(i))]
  if (id === 'hollis') {
    messages[0] = msg('hollis-1', 'customer', customer, 'My late uncle left about 200 botany books in his greenhouse. Damp is getting in and we must clear it this week.\n\nCan someone come before Friday afternoon, when the roof repair starts?', '9:14 AM')
    messages.push(
      msg('hollis-e', 'event', '', 'Assigned to Wren Halloran', '9:16 AM'),
      msg('hollis-n', 'note', 'Idris Okafor', 'The van is free Thursday morning. Pack the dry shelves first.', '9:31 AM'),
      msg('hollis-2', 'customer', customer, 'One more thing: can you take them in two loads if the van is small? Even half would help.', '11:38 AM'),
    )
  }
  return { id, customerId: id, subject, channel, status, urgent: flags.includes('uu'), tags, assignee, unread: flags.includes('u'), ageMins, dueMins, messages }
})

export const savedReplies = [
  { id: 'looking', title: 'Looking into it', text: 'Thank you for writing. I am looking at your offer now and will come back to you here shortly.' },
  { id: 'photos', title: 'Ask for photos', text: 'Could you send two photos, one of the spines on a shelf and one of any damp marks? It helps me plan the visit.' },
  { id: 'void', title: 'Duplicate payment voided', text: 'I have voided the duplicate payment. It should drop off your statement in three to five days.' },
]
