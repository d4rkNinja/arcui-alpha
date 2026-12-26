/** Sample help center content. All articles, people and figures are fictional. */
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
  { id: 'start', name: 'Getting started', description: 'Set up your workspace and invite your team.', icon: 'start' },
  { id: 'billing', name: 'Account and billing', description: 'Plans, invoices and payment methods.', icon: 'billing' },
  { id: 'teams', name: 'Teams', description: 'Roles, spaces and members.', icon: 'team' },
  { id: 'integrations', name: 'Integrations', description: 'Connect the tools you already use.', icon: 'integrations' },
  { id: 'security', name: 'Security and privacy', description: 'Sign-in, sessions and data controls.', icon: 'security' },
  { id: 'troubleshooting', name: 'Troubleshooting', description: 'Fix common problems quickly.', icon: 'troubleshooting' },
]

const people = ['Sofia Ramirez', 'Jordan Reyes', 'Ava Mitchell', 'Marcus Johnson']
const generic = (title: string): HelpSection[] => [
  { heading: 'Before you start', paragraphs: [`You need workspace admin access to ${title.toLowerCase()}.`] },
  { heading: 'Steps', steps: ['Open Settings from the sidebar.', 'Choose the matching section.', 'Review the options and save your changes.'] },
  { heading: 'What happens next', paragraphs: ['Changes apply to everyone in the workspace within a minute.'] },
]
const a = (n: number, title: string, categoryId: string, summary: string, status: HelpStatus = 'published', extra: Partial<HelpArticle> = {}): HelpArticle => ({
  id: `a${n}`, title, categoryId, summary, updated: ['Nov 4', 'Nov 1', 'Oct 28', 'Oct 19', 'Sep 30'][n % 5], minutes: 2 + (n % 5), sections: generic(title), status,
  views: 400 + ((n * 137) % 900), votes: 60 + ((n * 17) % 40), author: people[n % people.length], visibility: 'public', ...extra,
})

export const sampleArticles: HelpArticle[] = [
  a(1, 'Create your workspace', 'start', 'Name your workspace and choose a region.'),
  a(2, 'Invite your team', 'start', 'Send invitations by email or share a link.'),
  a(3, 'Import data from a spreadsheet', 'start', 'Bring in rows from a CSV or Excel file.', 'review'),
  a(4, 'Take the product tour', 'start', 'A five minute walk through the main screens.'),
  a(5, 'Update your payment method', 'billing', 'Change the card used for your subscription.'),
  a(6, 'Download invoices', 'billing', 'Find and export past invoices.'),
  a(7, 'Change your plan', 'billing', 'Upgrade or downgrade at any time.', 'review'),
  a(8, 'Close your account', 'billing', 'Export your data and delete the workspace.', 'draft'),
  a(9, 'Set roles and permissions', 'teams', 'Decide who can view, edit and manage.'),
  a(10, 'Create a team space', 'teams', 'Group people and projects together.'),
  a(11, 'Remove a member', 'teams', 'Revoke access and reassign their work.', 'review'),
  a(12, 'Connect Slack', 'integrations', 'Post updates to a Slack channel.'),
  a(13, 'Connect GitHub', 'integrations', 'Link repositories to your projects.'),
  a(14, 'Set up webhooks', 'integrations', 'Send events to your own endpoint.', 'draft'),
  a(15, 'Use the Zapier trigger', 'integrations', 'Start a Zap when a record changes.'),
  a(16, 'Set up single sign-on with SAML', 'security', 'Connect Okta, Microsoft Entra ID, or Google Workspace.', 'published', {
    updated: 'Nov 4', minutes: 6, author: 'Sofia Ramirez',
    sections: [
      { heading: 'Requirements', paragraphs: ['Business and Enterprise owners can enable SAML. Verify your domain in Security first.'] },
      { heading: 'Configure your identity provider', paragraphs: ["Open Single sign-on in Security. You'll need admin access to your provider."], steps: ['Copy the ACS URL and Entity ID into a new SAML app.', "Map the email attribute to the user's primary email.", 'Download the metadata XML from your provider.'] },
      { heading: 'Connect Fernway', paragraphs: ['Upload the XML, select Test connection and sign in once.'] },
      { heading: 'Enforce sign-in', paragraphs: ['After the test, choose optional or required sign-in. Owners keep a backup password.'] },
    ],
  }),
  a(17, 'Turn on two-factor authentication', 'security', 'Protect your account with an authenticator app.'),
  a(18, 'Review active sessions', 'security', 'See where you are signed in and sign out remotely.', 'review'),
  a(19, 'Fix a failed sign-in', 'troubleshooting', 'Steps for password, SSO and lockout errors.'),
  a(20, 'Why an export is empty', 'troubleshooting', 'Check filters, permissions and date ranges.'),
  a(21, 'Resolve sync errors', 'troubleshooting', 'Retry a failed sync and read its error code.', 'review'),
]

export const sampleSearches: HelpSearchQuery[] = [
  { query: 'invoice', count: 214, clickRate: 0.82, articleId: 'a6' },
  { query: 'single sign-on', count: 168, clickRate: 0.77, articleId: 'a16' },
  { query: 'slack', count: 131, clickRate: 0.9, articleId: 'a12' },
  { query: 'change plan', count: 96, clickRate: 0.71, articleId: 'a7' },
  { query: 'invite', count: 88, clickRate: 0.93, articleId: 'a2' },
]
export const sampleMissed: HelpMissedSearch[] = [{ query: 'data residency', count: 18 }, { query: 'audit log', count: 14 }, { query: 'refund policy', count: 11 }, { query: 'sso setup', count: 7 }, { query: 'dark mode', count: 5 }]
export const sampleFeedback: HelpFeedbackItem[] = [
  { id: 'f1', articleId: 'a16', helpful: false, comment: 'The metadata step is missing a screenshot for Entra ID.', name: 'Priya Nair', company: 'Initech', date: 'Nov 5' },
  { id: 'f2', articleId: 'a6', helpful: true, comment: 'Found my invoices right away.', name: 'Omar Haddad', company: 'Globex', date: 'Nov 4' },
  { id: 'f3', articleId: 'a12', helpful: false, comment: 'Private channels did not show up in the list.', name: 'Dana Li', company: 'Northwind', date: 'Nov 3' },
  { id: 'f4', articleId: 'a7', helpful: true, comment: 'Clear and short.', name: 'Lena Ortiz', company: 'Acme', date: 'Nov 2' },
  { id: 'f5', articleId: 'a2', helpful: false, comment: 'Can I invite someone with a different email domain?', name: 'Kai Tanaka', company: 'Umbra', date: 'Nov 1' },
  { id: 'f6', articleId: 'a19', helpful: true, comment: 'The lockout section fixed it.', name: 'Maya Cohen', company: 'Lumen', date: 'Oct 30' },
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
