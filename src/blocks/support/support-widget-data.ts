export type ArticleIcon = 'mail' | 'calendar' | 'shield' | 'users' | 'card' | 'plug' | 'file'

export interface HelpArticle {
  id: string
  title: string
  summary: string
  icon: ArticleIcon
  /** Paragraphs of the article body. */
  body: string[]
  /** Shown under Popular articles. */
  popular?: boolean
}

export interface TeamMember {
  name: string
  role: string
}

/** Sample help center for the fictional Harbor app. Replace with your own articles. */
export const ARTICLES: HelpArticle[] = [
  { id: 'missing', title: 'Why didn’t my scheduled export arrive?', summary: 'Check the run history, the recipient list, and your spam folder.', icon: 'mail', popular: true, body: ['Open Exports, choose the schedule and read its run history. A failed run shows the reason beside the time.', 'If the run succeeded, confirm the recipient list and ask recipients to check spam. Files over 25 MB arrive as a download link instead of an attachment.'] },
  { id: 'schedule', title: 'Schedule a recurring export', summary: 'Send any report as a CSV or PDF every day, week, or month.', icon: 'calendar', popular: true, body: ['Open a report, choose Export, then Schedule. Pick the format, the cadence and the time. Times are in UTC.', 'Add recipients by email. Each recipient gets the same file at the same time.'] },
  { id: 'sso', title: 'Set up single sign-on with Okta', summary: 'Connect Okta over SAML 2.0 and require it for your workspace.', icon: 'shield', popular: true, body: ['In Settings, open Security and choose Single sign-on. Copy the sign-in URL and certificate into your Okta application.', 'Test with one account before you require it for everyone. Owners can always sign in with email as a fallback.'] },
  { id: 'invite', title: 'Invite teammates and choose roles', summary: 'Owners, editors, and viewers, and what each of them can do.', icon: 'users', popular: true, body: ['Open Members and choose Invite. Enter emails and pick a role for each.', 'Owners manage billing and security. Editors build reports and schedules. Viewers can read and download.'] },
  { id: 'billing', title: 'Change your plan or billing cycle', summary: 'Upgrades are prorated right away. Downgrades apply at renewal.', icon: 'card', popular: true, body: ['Open Billing and choose Change plan. Switching to yearly billing saves two months.', 'An upgrade is prorated and takes effect right away. A downgrade starts at your next renewal date.'] },
  { id: 'source', title: 'Connect a data source', summary: 'Link a warehouse or database and set how often it syncs.', icon: 'plug', body: ['Open Sources and choose Add source. Pick your warehouse and paste a read-only connection string.', 'Syncs run hourly by default. You can change the cadence on the source page.'] },
  { id: 'invoice', title: 'Download an invoice', summary: 'Find past invoices and update the billing email.', icon: 'file', body: ['Open Billing, then Invoices. Each row has a download action for the PDF.', 'Change the billing email on the same page and new invoices go to the new address.'] },
]

export const TEAM: TeamMember[] = [
  { name: 'Maya Chen', role: 'Support' },
  { name: 'Ben Okafor', role: 'Support' },
  { name: 'Priya Nair', role: 'Support' },
]

export const SUGGESTIONS = ['My export did not arrive', 'I need to change my plan', 'Something else']

/** Simulated agent reply. Replace with your inbox or chat provider. */
export function replyTo(message: string): string {
  const text = message.toLowerCase()
  if (text.includes('export')) return 'Thanks. Which schedule is it? I can check its run history for you.'
  if (text.includes('plan') || text.includes('bill')) return 'Happy to help with that. Are you moving up, or down a plan?'
  return 'Thanks for the details. Give me a moment to look into this.'
}

export const SCHEDULES = [
  { name: 'Weekly revenue summary', detail: 'PDF · Mondays at 6:00' },
  { name: 'Churned accounts', detail: 'CSV · Daily at 6:00' },
  { name: 'Wholesale orders', detail: 'CSV · Fridays at 6:00' },
  { name: 'Board metrics pack', detail: 'PDF · 1st of the month' },
]
