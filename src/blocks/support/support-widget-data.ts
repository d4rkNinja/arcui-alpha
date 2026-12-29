export type ArticleIcon = 'mail' | 'calendar' | 'shield' | 'users' | 'card' | 'plug' | 'file' | 'anchor' | 'lock' | 'fuel' | 'wrench' | 'map' | 'compass'

export interface HelpArticle {
  id: string
  title: string
  summary: string
  icon: ArticleIcon
  /** Paragraphs of the article body, shown as numbered steps. */
  body: string[]
  /** Listed before anyone searches. */
  popular?: boolean
}

export interface TeamMember {
  name: string
  role: string
}

/** Sample help articles. Replace with your own. */
export const ARTICLES: HelpArticle[] = [
  { id: 'export', title: 'My scheduled export did not arrive', summary: 'Check the run history, the recipient list and the junk folder.', icon: 'mail', popular: true, body: ['Open Reports, choose the schedule and read the run history. A failed run shows the reason beside it.', 'Check that the address on the recipient list is spelled correctly.', 'Ask the recipient to look in the junk folder, then choose Send again on the last run.'] },
  { id: 'schedule', title: 'Schedule a recurring export', summary: 'Send any report as CSV or PDF every day, week or month.', icon: 'calendar', popular: true, body: ['Open the report you want and choose Schedule.', 'Pick how often it runs, the time and the file type.', 'Add recipients and save. The first run is listed under the schedule.'] },
  { id: 'sso', title: 'Set up single sign-on', summary: 'Connect your identity provider with SAML 2.0.', icon: 'shield', popular: true, body: ['Go to Settings, then Security, and choose Single sign-on.', 'Copy the sign-in URL into your identity provider, then paste its metadata back.', 'Test with your own account before you require it for everyone.'] },
  { id: 'roles', title: 'Invite teammates and choose roles', summary: 'What owners, editors and viewers can do.', icon: 'users', popular: true, body: ['Open Members and choose Invite.', 'Pick a role. Editors can change reports and viewers can only read them.', 'Invites expire after seven days and can be sent again.'] },
  { id: 'billing', title: 'Change your plan or billing cycle', summary: 'Upgrades are prorated. Downgrades start at renewal.', icon: 'card', popular: true, body: ['Open Settings, then Billing.', 'Choose a plan and a monthly or yearly cycle.', 'Review the prorated amount before you confirm.'] },
  { id: 'api', title: 'Create an API key', summary: 'Keys are shown once and can be revoked at any time.', icon: 'plug', body: ['Go to Settings, then API keys, and choose Create key.', 'Give the key a name and the smallest scope it needs.', 'Copy it now. It is not shown again.'] },
  { id: 'invoices', title: 'Download an invoice', summary: 'Every invoice is available as a PDF.', icon: 'file', body: ['Open Billing and find the invoice in the history list.', 'Choose Download.'] },
  { id: 'password', title: 'Reset your password', summary: 'The reset link is valid for one hour.', icon: 'lock', body: ['Choose Forgot password on the sign-in page.', 'Open the link we email you and set a new password.'] },
]

export const TEAM: TeamMember[] = [
  { name: 'Priya Raman', role: 'Support' },
  { name: 'Jonas Weber', role: 'Support' },
  { name: 'Mei Tanaka', role: 'Support' },
]

export const SUGGESTIONS = ['My export is missing', 'Question about billing', 'Something else']

/** Simulated reply. Replace with your inbox or chat provider. */
export function replyTo(message: string): string {
  const text = message.toLowerCase()
  if (text.includes('export') || text.includes('report') || text.includes('email')) return 'Thanks. Which schedule is it, and when did you expect it to arrive?'
  if (text.includes('bill') || text.includes('plan') || text.includes('invoice') || text.includes('pay')) return 'Happy to look. Which invoice or plan is this about?'
  return 'Thanks for the details. Give me a moment to check your workspace.'
}

/** Rows of the sample app page behind the widget. */
export const SCHEDULES = [
  { name: 'Weekly revenue', detail: 'PDF, Mondays at 08:00', state: 'Delivered' },
  { name: 'Churned accounts', detail: 'CSV, daily at 06:00', state: 'Paused' },
  { name: 'Open invoices', detail: 'CSV, Fridays at 17:00', state: 'Delivered' },
  { name: 'Board metrics', detail: 'PDF, first day of the month', state: 'Delivered' },
]
