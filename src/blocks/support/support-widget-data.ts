export type ArticleIcon = 'mail' | 'calendar' | 'shield' | 'users' | 'card' | 'plug' | 'file' | 'anchor' | 'lock' | 'fuel' | 'wrench' | 'map' | 'compass'

export interface HelpArticle {
  id: string
  title: string
  summary: string
  icon: ArticleIcon
  /** Paragraphs of the article body, shown as numbered steps. */
  body: string[]
  /** Shown as a tile before anyone searches. */
  popular?: boolean
}

export interface TeamMember {
  name: string
  role: string
}

/** Sample help articles for the fictional Kingfisher Wharf boat hire yard. Replace with your own. */
export const ARTICLES: HelpArticle[] = [
  { id: 'mooring', title: 'Mooring up for the night', summary: 'Where you may stop, and how to tie off safely.', icon: 'anchor', popular: true, body: ['Pick a bank with a posted mooring ring or a rope on the towpath side. Slow to a walking pace before you reach it.', 'Step off with the centre line first, loop it on a ring, then tie the bow and stern lines so the boat cannot swing into the channel.', 'Switch off the engine, remove the key and take it with you.'] },
  { id: 'locks', title: 'Working a lock on your own', summary: 'The order of paddles and gates for a single handed crew.', icon: 'lock', popular: true, body: ['Tie up below the lock and walk ahead. If the chamber is full, empty it, open the bottom gate and bring the boat in.', 'Close the gate behind you, fill the chamber with the top paddles, and keep the boat off the cill.', 'Open the top gate once the water is level, leave, and shut every gate and paddle behind you.'] },
  { id: 'fuel', title: 'Diesel, water and the pump out', summary: 'Where to fill up and how much to leave in the tank.', icon: 'fuel', popular: true, body: ['The yard pump is by mooring 2 and is open from 08:00 to 17:00. Fuel is charged by the litre when you return the boat.', 'Fill the water tank at any tap post, but never leave the hose running unattended.', 'Book a pump out at the office when the toilet gauge reads two thirds.'] },
  { id: 'engine', title: 'The engine will not start', summary: 'Three checks before you call us.', icon: 'wrench', popular: true, body: ['Check the kill switch beside the tiller and make sure the throttle sits in neutral.', 'Look at the battery isolator under the rear deck. It must be turned on.', 'Still silent? Call the yard and we will talk you through it or send someone to you.'] },
  { id: 'route', title: 'Plan a day on the water', summary: 'Distances, lock counts and turning points for the main loop.', icon: 'map', popular: true, body: ['A steady pace covers about three miles an hour on a river and two in a canal. Count a lock as fifteen minutes.', 'The main loop from the wharf is 14 miles and takes a full day with two lock stops.', 'Turn only at a marked winding hole, never in the open channel.'] },
  { id: 'handover', title: 'Handover day, in order', summary: 'What happens between arriving and casting off.', icon: 'compass', popular: true, body: ['Arrive by 10:00 with photo ID for the named helm. We walk you through the boat and the safety kit.', 'Sign the checklist and collect your keys.', 'We watch you pull away from the mooring and answer last questions.'] },
  { id: 'missing', title: 'My booking confirmation has not arrived', summary: 'Check the booking reference, the junk folder and the address we hold.', icon: 'mail', body: ['Open the booking page and look for your reference. It starts with KW and has six digits.', 'Look in the junk folder for mail from the wharf office. If it is not there, check that the address on the booking has no typing slip.', 'Still nothing after an hour? Write to the wharf desk and we will resend it.'] },
  { id: 'balance', title: 'Pay the balance for your hire', summary: 'The balance is due four weeks before you set off.', icon: 'card', body: ['Open Payments and choose Pay balance. You can use a card or a bank transfer reference.', 'If you pay late the booking stays held for three days. After that the boat goes back on the calendar.'] },
  { id: 'agreement', title: 'Download your hire agreement', summary: 'The signed terms and the pre-trip checklist, as a PDF.', icon: 'file', body: ['Open your booking and choose Paperwork. The agreement and the checklist each have a download button.', 'Bring the checklist on the day. We tick it off with you at the boat.'] },
]

export const TEAM: TeamMember[] = [
  { name: 'Tamsin Aldous', role: 'Wharf desk' },
  { name: 'Bram Oyelaran', role: 'Wharf desk' },
  { name: 'Wren Halloway', role: 'Wharf desk' },
]

export const SUGGESTIONS = ['Where is my confirmation?', 'Can we collect a day later?', 'Something else']

/** Simulated wharf desk reply. Replace with your inbox or chat provider. */
export function replyTo(message: string): string {
  const text = message.toLowerCase()
  if (text.includes('confirm') || text.includes('email')) return 'Thanks. Send me your booking reference and I will find where the confirmation went.'
  if (text.includes('date') || text.includes('day') || text.includes('move') || text.includes('pay') || text.includes('balance')) return 'Happy to look. Which boat are you on, and which day would suit you?'
  return 'Thanks for the details. Give me a moment to check the calendar.'
}

/** The handover steps shown on the sample hire page behind the widget. */
export const SCHEDULES = [
  { name: 'Boat briefing', detail: '10:00 at the wharf office' },
  { name: 'Windlass and keys', detail: '10:30 on the boat' },
  { name: 'Water and fuel check', detail: '10:45 at the pump-out' },
  { name: 'Cast off', detail: '11:15 from mooring 6' },
]
