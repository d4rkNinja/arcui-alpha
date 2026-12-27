/** Sample handbook content for a film archive restoration team. All articles, people and figures are fictional. */
export type HelpStatus = 'published' | 'draft' | 'review'
export type HelpSection = { heading: string; paragraphs?: string[]; steps?: string[] }
export type HelpArticle = {
  id: string
  title: string
  categoryId: string
  summary: string
  /** Display date such as "Nov 4". */
  updated: string
  minutes: number
  sections: HelpSection[]
  status: HelpStatus
  views: number
  votes: number
  author: string
  visibility: 'public' | 'internal'
}
export type HelpCategory = { id: string; name: string; description: string; icon: 'start' | 'billing' | 'team' | 'integrations' | 'security' | 'troubleshooting' }
export type HelpSearchQuery = { query: string; count: number; clickRate: number; articleId?: string }
export type HelpMissedSearch = { query: string; count: number }
export type HelpFeedbackItem = { id: string; articleId: string; helpful: boolean; comment: string; name: string; company: string; date: string; resolved?: boolean }

export const sampleCategories: HelpCategory[] = [
  { id: 'intake', name: 'Intake', description: 'Log a deposit and decide what happens to each reel.', icon: 'start' },
  { id: 'storage', name: 'Vault and storage', description: 'Cans, shelves, humidity and the cold store.', icon: 'billing' },
  { id: 'cleaning', name: 'Cleaning and repair', description: 'Bench work from solvents to splices.', icon: 'team' },
  { id: 'scanning', name: 'Scanning and sound', description: 'Capture picture and soundtrack as files.', icon: 'integrations' },
  { id: 'safety', name: 'Safety and handling', description: 'Nitrate rules, gloves and what to do when a can warms up.', icon: 'security' },
  { id: 'problems', name: 'When a reel misbehaves', description: 'Fixes for winding, colour and scanner faults.', icon: 'troubleshooting' },
]

const people = ['Ilse Marenko', 'Tobias Quarrie', 'Wen Aldous', 'Rafe Ostrander']
const generic = (title: string): HelpSection[] => [
  { heading: 'Before you start', paragraphs: [`You need a signed bench induction before you ${title.toLowerCase()}.`] },
  { heading: 'Steps', steps: ['Wash and dry your hands, then put on clean gloves.', 'Open the job card for the reel and read its notes.', 'Do the work and write on the card what you changed.'] },
  { heading: 'Afterwards', paragraphs: ['Return the reel to its shelf and update the shelf log before you leave the room.'] },
]
const a = (n: number, title: string, categoryId: string, summary: string, status: HelpStatus = 'published', extra: Partial<HelpArticle> = {}): HelpArticle => ({
  id: `a${n}`, title, categoryId, summary, updated: ['Nov 4', 'Nov 1', 'Oct 28', 'Oct 19', 'Sep 30'][n % 5], minutes: 2 + (n % 5), sections: generic(title), status,
  views: 400 + ((n * 137) % 900), votes: 60 + ((n * 17) % 40), author: people[n % people.length], visibility: 'public', ...extra,
})

export const sampleArticles: HelpArticle[] = [
  a(1, 'Log a new deposit', 'intake', 'Record who brought the reels and what condition they arrived in.'),
  a(2, 'Photograph reels before you touch them', 'intake', 'Take a full set of photos for the intake record.'),
  a(3, 'Label unmarked cans', 'intake', 'Give each can a temporary number from the deposit sheet.', 'review'),
  a(4, 'Quarantine a suspect can', 'intake', 'Set aside reels that smell of vinegar or show white powder.'),
  a(5, 'Move reels to the cold store', 'storage', 'Check the humidity card first and sign the transfer log.'),
  a(6, 'Read the humidity log', 'storage', 'What each dial reading means for the shelf it covers.'),
  a(7, 'Rehouse reels in new cans', 'storage', 'Swap rusted metal cans for ventilated archival ones.', 'review'),
  a(8, 'Retire a failed can', 'storage', 'Photograph, record and recycle a can that has given way.', 'draft'),
  a(9, 'Clean a reel on the bench', 'cleaning', 'Pick the solvent, the cloth and the winding speed.'),
  a(10, 'Make a tape splice', 'cleaning', 'Join two ends with a dry splice or a tape splice.'),
  a(11, 'Lift mould from a print', 'cleaning', 'Use soft brushes and keep spores away from other reels.', 'review'),
  a(12, 'Rebuild a torn perforation edge', 'cleaning', 'Patch the edge so the reel can run through the scanner.'),
  a(13, 'Set up the scanner for 16 mm', 'scanning', 'Gate, lamp and frame advance checks before the first pass.'),
  a(14, 'Capture a faded print', 'scanning', 'Record a flat scan now and grade it afterwards.'),
  a(15, 'Match the optical soundtrack to the picture', 'scanning', 'Line up the sound strip with the frame it belongs to.', 'draft'),
  a(16, 'Handle nitrate film safely', 'safety', 'Rules for gloves, quantities and the nitrate vault door.', 'published', {
    updated: 'Nov 4', minutes: 6, author: 'Ilse Marenko',
    sections: [
      { heading: 'Who can enter', paragraphs: ['Only staff with the nitrate card may open the vault door. Volunteers work from a trolley outside it.'] },
      { heading: 'Move a can out of the vault', paragraphs: ['Carry no more than two cans at a time. Keep them off the floor and out of direct sunlight.'], steps: ['Read the shelf mark and write it in the transfer log.', 'Check the can with the back of your hand. If it feels warm, stop and tell the duty lead.', 'Place it on the trolley with the lid facing up.'] },
      { heading: 'At the bench', paragraphs: ['Wind slowly and never leave a nitrate reel on a lit lamp. Put it back in its can between passes.'] },
      { heading: 'If something looks wrong', paragraphs: ['A sweet smell, brown dust or a soft, sticky edge means the reel is breaking down. Seal the can and move it to the quarantine shelf.'] },
    ],
  }),
  a(17, 'What to do when a can warms up', 'safety', 'Steps for the first five minutes and who to call.'),
  a(19, 'A reel will not wind', 'problems', 'Check the core, the tension and any warped flanges.'),
  a(20, 'The scan looks green', 'problems', 'Look at the lamp, the filter and the colour profile.'),
]

export const sampleSearches: HelpSearchQuery[] = [
  { query: 'humidity', count: 214, clickRate: 0.82, articleId: 'a6' },
  { query: 'nitrate', count: 168, clickRate: 0.77, articleId: 'a16' },
  { query: 'splice', count: 131, clickRate: 0.9, articleId: 'a10' },
  { query: 'mould', count: 96, clickRate: 0.71, articleId: 'a11' },
  { query: 'label', count: 88, clickRate: 0.93, articleId: 'a3' },
]
export const sampleMissed: HelpMissedSearch[] = [{ query: 'vinegar syndrome', count: 18 }, { query: 'loan agreement', count: 14 }, { query: 'sound dropout', count: 11 }, { query: 'splice tape stock', count: 7 }]
export const sampleFeedback: HelpFeedbackItem[] = [
  { id: 'f1', articleId: 'a16', helpful: false, comment: 'The warm can step needs a photo of where to feel.', name: 'Marta Kessel', company: 'Corran County Library', date: 'Nov 5' },
  { id: 'f2', articleId: 'a6', helpful: true, comment: 'Found the right shelf dial straight away.', name: 'Osric Vane', company: 'Dunmore Railway Museum', date: 'Nov 4' },
  { id: 'f3', articleId: 'a10', helpful: false, comment: 'It does not say which tape suits 8 mm.', name: 'Dilys Penhale', company: 'Saltmarsh Cine Club', date: 'Nov 3' },
  { id: 'f4', articleId: 'a7', helpful: true, comment: 'Clear and short.', name: 'Anselm Roque', company: 'Ardent Road Studios', date: 'Nov 2', resolved: true },
  { id: 'f5', articleId: 'a2', helpful: false, comment: 'Can volunteers take the photos or only staff?', name: 'Kerensa Bly', company: 'Larkspur Home Movies', date: 'Nov 1' },
  { id: 'f6', articleId: 'a19', helpful: true, comment: 'The flange check fixed it.', name: 'Teodor Falk', company: 'Isling Fishing Co-op', date: 'Oct 30' },
]

/** Default search: every word must match; title matches rank above summary and body matches. */
export function searchArticles(query: string, articles: HelpArticle[]): HelpArticle[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return articles
  const scored = articles.map((art) => {
    const title = art.title.toLowerCase()
    const summary = art.summary.toLowerCase()
    const body = art.sections.map((s) => [s.heading, ...(s.paragraphs ?? []), ...(s.steps ?? [])].join(' ')).join(' ').toLowerCase()
    let score = 0
    for (const w of words) {
      const s = title.includes(w) ? 3 : summary.includes(w) ? 2 : body.includes(w) ? 1 : 0
      if (!s) return { art, score: 0 }
      score += s
    }
    return { art, score }
  })
  return scored.filter((x) => x.score > 0).sort((x, y) => y.score - x.score).map((x) => x.art)
}
