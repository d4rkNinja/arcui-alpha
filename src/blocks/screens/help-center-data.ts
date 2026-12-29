export type ArticleStatus = 'Published' | 'Draft' | 'In review'

export type HelpCollection = { id: string; name: string; description: string }

export type HelpArticle = {
  id: string
  collection: string
  title: string
  summary: string
  /** Plain text. A line starting with `## ` is a heading, one starting with `1. ` is a numbered step. */
  body: string
  author: string
  updated: string
  status: ArticleStatus
  /** Checked in the current review round. */
  reviewed: boolean
  /** Views per week, oldest first. */
  weekly: number[]
  helpful: number
  unhelpful: number
  searches: { query: string; count: number }[]
}

export type HelpFeedback = {
  id: string
  articleId: string
  reader: string
  helpful: boolean
  comment: string
  date: string
  resolved: boolean
}

export type HelpSearch = { query: string; count: number; opened: number; articleId: string }
export type HelpMiss = { query: string; count: number; last: string; draftId?: string }
export type HelpRange = '7' | '30' | '90'
export type HelpFigures = Record<HelpRange, { searches: number; opened: number; missed: number }>

export const sampleCollections: HelpCollection[] = [
  { id: 'start', name: 'Getting started', description: 'Set up a workspace and bring your team in.' },
  { id: 'projects', name: 'Projects and tasks', description: 'Plan work, track it and share progress.' },
  { id: 'billing', name: 'Billing', description: 'Plans, payments and invoices.' },
  { id: 'members', name: 'Members and security', description: 'Roles, sign in and account safety.' },
  { id: 'connect', name: 'Integrations', description: 'Connect the tools you already use.' },
]

const steps = (intro: string, heading: string, list: string[], after: string) =>
  `${intro}\n\n## ${heading}\n${list.map((step, i) => `${i + 1}. ${step}`).join('\n')}\n\n## If something looks wrong\n${after}`

type Seed = [string, string, string, string, string, string, ArticleStatus, boolean, number, number, number, string, [string, number][]]

const seeds: Seed[] = [
  ['create-workspace', 'start', 'Create a workspace', 'Name your workspace, choose its address and pick a starting layout.', 'Ava Mitchell', 'Mar 6', 'Published', true, 412, 188, 11, 'A workspace holds your projects, members and billing.', [['new workspace', 164], ['workspace url', 58]]],
  ['invite-team', 'start', 'Invite your team', 'Send invitations by email or with a shared link.', 'Ava Mitchell', 'Mar 4', 'Published', true, 388, 204, 17, 'Admins and owners can invite people at any time.', [['invite members', 242], ['invite link', 91]]],
  ['import-csv', 'start', 'Import tasks from a CSV file', 'Match your columns to task fields before anything is created.', 'Noah Kim', 'Mar 2', 'In review', false, 156, 61, 19, 'Imports accept files up to 5,000 rows.', [['import csv', 133]]],
  ['shortcuts', 'start', 'Keyboard shortcuts', 'Move through projects without reaching for the mouse.', 'Priya Shah', 'Feb 18', 'Published', false, 121, 72, 3, 'Press the question mark key to see shortcuts on any page.', [['shortcuts', 77]]],
  ['project-views', 'projects', 'Switch between board, list and timeline', 'Each view shows the same tasks arranged for a different question.', 'Priya Shah', 'Mar 8', 'Published', true, 267, 140, 14, 'Your choice of view is saved for you and does not change it for others.', [['board view', 96], ['timeline', 64]]],
  ['recurring', 'projects', 'Set up recurring tasks', 'Repeat a task daily, weekly or on a day of the month.', 'Noah Kim', 'Feb 27', 'Published', false, 231, 97, 28, 'The next copy is created when the current one is completed.', [['repeat task', 118], ['recurring', 86]]],
  ['guest-share', 'projects', 'Share a project with a guest', 'Guests see the projects you choose and nothing else.', 'Ava Mitchell', 'Feb 21', 'Published', true, 174, 83, 9, 'Guests are free on every plan.', [['guest access', 104]]],
  ['payment-method', 'billing', 'Update your payment method', 'Replace the card or bank account that pays for your plan.', 'Lena Ortiz', 'Mar 1', 'Published', true, 298, 151, 12, 'Only the workspace owner can change how you pay.', [['change card', 189]]],
  ['invoices', 'billing', 'Download invoices and receipts', 'Find every invoice and add your company details to future ones.', 'Lena Ortiz', 'Feb 24', 'Published', true, 340, 219, 8, 'Invoices are issued on the first day of each billing period.', [['invoice', 261], ['receipt', 73]]],
  ['cancel-plan', 'billing', 'Change or cancel your plan', 'What happens to your data and your charges when you move plans.', 'Lena Ortiz', 'Feb 12', 'Published', false, 207, 58, 41, 'Downgrades take effect at the end of the current period.', [['cancel subscription', 152], ['downgrade', 66]]],
  ['tax-id', 'billing', 'Add a tax ID to invoices', 'Show your VAT or tax number on every invoice.', 'Lena Ortiz', 'Mar 9', 'Draft', false, 0, 0, 0, 'Add the ID before the next invoice is issued.', []],
  ['roles', 'members', 'Roles and permissions', 'What owners, admins, members and guests can do.', 'Ava Mitchell', 'Mar 5', 'Published', true, 254, 118, 16, 'Every workspace has at least one owner.', [['permissions', 143]]],
  ['sso', 'members', 'Set up single sign on with SAML', 'Connect your identity provider and require it for the whole team.', 'Priya Shah', 'Feb 26', 'Published', false, 193, 76, 21, 'Single sign on is available on the Business plan.', [['sso', 171], ['okta', 49]]],
  ['two-factor', 'members', 'Turn on two factor authentication', 'Add a second step to sign in with an authenticator app.', 'Priya Shah', 'Feb 9', 'Published', true, 162, 94, 6, 'Keep your recovery codes somewhere safe.', [['2fa', 88]]],
  ['slack', 'connect', 'Connect Slack', 'Create tasks from messages and get updates in a channel.', 'Noah Kim', 'Mar 7', 'Published', true, 319, 167, 13, 'You need permission to add apps to your Slack workspace.', [['slack', 214]]],
  ['github', 'connect', 'Link pull requests from GitHub', 'Tasks move forward as your pull requests are reviewed and merged.', 'Noah Kim', 'Feb 20', 'Published', false, 228, 121, 10, 'Mention the task key in a branch name or title.', [['github', 126]]],
  ['calendar-sync', 'connect', 'Sync due dates to your calendar', 'Subscribe to a private calendar feed of your tasks.', 'Priya Shah', 'Mar 9', 'In review', false, 64, 19, 5, 'Calendar apps refresh feeds on their own schedule.', [['calendar', 57]]],
]

/** Weekly views shaped from one base number, so the sample is stable between renders. */
const shape = [0.72, 0.8, 0.77, 0.86, 0.93, 0.88, 0.97, 1]

export const sampleArticles: HelpArticle[] = seeds.map(([id, collection, title, summary, author, updated, status, reviewed, views, helpful, unhelpful, note, searches]) => ({
  id, collection, title, summary, author, updated, status, reviewed, helpful, unhelpful,
  weekly: shape.map((f, i) => Math.round(views * f * (1 + ((id.length + i) % 3) * 0.04))),
  searches: searches.map(([query, count]) => ({ query, count })),
  body: steps(
    note,
    'Steps',
    ['Open Settings from the workspace menu.', `Choose the section for “${title.toLowerCase()}”.`, 'Make your change and select Save.'],
    'Reload the page and try again. If it still fails, send us the time it happened and the address of the page.',
  ),
}))

export const sampleFeedback: HelpFeedback[] = [
  { id: 'f1', articleId: 'cancel-plan', reader: 'Marcus Lee', helpful: false, comment: 'It does not say whether I get a refund for the rest of the month.', date: 'Mar 9', resolved: false },
  { id: 'f2', articleId: 'recurring', reader: 'Hana Suzuki', helpful: false, comment: 'I need a task that repeats every two weeks. Is that possible?', date: 'Mar 9', resolved: false },
  { id: 'f3', articleId: 'invoices', reader: 'Owen Brooks', helpful: true, comment: 'Found the receipt for our accountant in under a minute.', date: 'Mar 8', resolved: false },
  { id: 'f4', articleId: 'sso', reader: 'Sofia Rossi', helpful: false, comment: 'The steps for Microsoft Entra ID are missing.', date: 'Mar 7', resolved: false },
  { id: 'f5', articleId: 'import-csv', reader: 'Daniel Novak', helpful: false, comment: 'My date column was read as text and there is no hint about the format.', date: 'Mar 5', resolved: false },
  { id: 'f6', articleId: 'slack', reader: 'Amara Okafor', helpful: true, comment: 'Clear and short. The channel updates work.', date: 'Mar 3', resolved: true },
]

export const sampleSearches: HelpSearch[] = [
  { query: 'invoice', count: 1042, opened: 84, articleId: 'invoices' },
  { query: 'invite members', count: 968, opened: 88, articleId: 'invite-team' },
  { query: 'slack', count: 731, opened: 79, articleId: 'slack' },
  { query: 'sso', count: 604, opened: 71, articleId: 'sso' },
  { query: 'cancel subscription', count: 517, opened: 48, articleId: 'cancel-plan' },
  { query: 'repeat task', count: 388, opened: 55, articleId: 'recurring' },
  { query: 'import csv', count: 342, opened: 63, articleId: 'import-csv' },
]

export const sampleMisses: HelpMiss[] = [
  { query: 'dark mode', count: 94, last: 'today' },
  { query: 'audit log', count: 61, last: 'today' },
  { query: 'api rate limit', count: 43, last: 'yesterday' },
  { query: 'export to pdf', count: 29, last: 'Mar 7' },
]

export const sampleFigures: HelpFigures = {
  '7': { searches: 3180, opened: 74, missed: 3.6 },
  '30': { searches: 13460, opened: 72, missed: 4.1 },
  '90': { searches: 39210, opened: 69, missed: 4.8 },
}

export const totalViews = (article: HelpArticle) => article.weekly.reduce((sum, n) => sum + n, 0)

export const helpfulShare = (article: HelpArticle) => {
  const votes = article.helpful + article.unhelpful
  return votes ? Math.round((article.helpful / votes) * 100) : null
}

export const readingMinutes = (article: HelpArticle) => Math.max(1, Math.round(article.body.split(/\s+/).length / 180))

/** Published articles that match every word of the query, best title matches first. */
export function findArticles(articles: HelpArticle[], query: string) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return []
  return articles
    .filter((a) => a.status === 'Published')
    .map((a) => {
      const title = a.title.toLowerCase()
      const all = `${title} ${a.summary} ${a.searches.map((s) => s.query).join(' ')}`.toLowerCase()
      return { a, score: words.every((w) => all.includes(w)) ? 1 + words.filter((w) => title.includes(w)).length : 0 }
    })
    .filter((hit) => hit.score)
    .sort((x, y) => y.score - x.score || totalViews(y.a) - totalViews(x.a))
    .map((hit) => hit.a)
}
