import { Avatar } from '../../components/data-display/avatar/avatar'
import { Badge } from '../../components/data-display/badge/badge'
import { AnimatedCounter } from '../../components/data-display/animated-counter/animated-counter'
import styles from './sidebar-rail.module.css'

type Status = 'In review' | 'In progress' | 'Done' | 'Blocked'
type Row = [name: string, note: string, owner: string, status: Status, when: string]
type Page = { lead: string; stats: [string, number][]; heading: string; rows: Row[] }

export const sampleTeam = [
  { name: 'Mina Rahal', detail: 'Design' },
  { name: 'Theo Watts', detail: 'Engineering' },
  { name: 'June Park', detail: 'Content' },
  { name: 'Ravi Menon', detail: 'Research' },
]

const tone: Record<Status, 'info' | 'neutral' | 'success' | 'danger'> = { 'In review': 'info', 'In progress': 'neutral', Done: 'success', Blocked: 'danger' }

const pages: Record<string, Page> = {
  home: { lead: 'What needs you today, across every project.', stats: [['Due today', 4], ['Waiting on you', 2], ['Shipped this week', 9]], heading: 'Up next', rows: [['Review the payment sheet', 'Checkout redesign', 'Mina Rahal', 'In review', 'Today'], ['Write migration notes', 'Billing migration', 'Theo Watts', 'In progress', 'Thu'], ['Confirm beta list', 'Mobile onboarding', 'June Park', 'Blocked', 'Fri']] },
  inbox: { lead: 'Mentions and requests addressed to you.', stats: [['Unread', 3], ['Mentions', 7], ['Requests', 2]], heading: 'Latest', rows: [['Mina mentioned you', 'On the address step', 'Mina Rahal', 'In review', '9:42'], ['Theo asked for a review', 'Invoice export', 'Theo Watts', 'In progress', '8:18'], ['June closed a task', 'Empty states', 'June Park', 'Done', 'Mon']] },
  checkout: { lead: 'Fewer steps from basket to confirmation. Beta opens 14 October.', stats: [['Screens', 38], ['Open issues', 7], ['Days to beta', 22]], heading: 'Screens in progress', rows: [['Address step', 'Autocomplete and postcode order', 'Mina Rahal', 'In review', 'Today'], ['Payment sheet', 'Wallets and saved cards', 'Theo Watts', 'In progress', 'Thu'], ['Confirmation', 'Receipt, tracking and next steps', 'June Park', 'Done', 'Mon']] },
  billing: { lead: 'Move every account to the new invoicing service.', stats: [['Accounts moved', 412], ['Remaining', 38], ['Errors', 2]], heading: 'Migration steps', rows: [['Copy invoice history', 'Read only until verified', 'Theo Watts', 'Done', 'Mon'], ['Switch tax calculation', 'Needs a finance sign off', 'Ravi Menon', 'Blocked', 'Wed'], ['Retire the old exporter', 'After two clean runs', 'Theo Watts', 'In progress', 'Fri']] },
  mobile: { lead: 'Get a new member to their first project in under two minutes.', stats: [['Steps', 4], ['Open issues', 12], ['Testers', 60]], heading: 'Flows', rows: [['Sign in with a link', 'Deep link on both platforms', 'June Park', 'In progress', 'Today'], ['Invite a teammate', 'Share sheet and contacts', 'Mina Rahal', 'In review', 'Tue'], ['Sample project', 'Seeded on first open', 'Ravi Menon', 'Done', 'Mon']] },
  roadmap: { lead: 'What is planned for the next two quarters.', stats: [['Initiatives', 8], ['At risk', 1], ['Weeks left', 11]], heading: 'This quarter', rows: [['Single sign-on', 'Enterprise plan', 'Theo Watts', 'In progress', 'Q3'], ['Audit log export', 'CSV and API', 'Ravi Menon', 'Done', 'Q3'], ['Offline drafts', 'Mobile only', 'June Park', 'Blocked', 'Q4']] },
  experiments: { lead: 'Running tests and what they are measuring.', stats: [['Running', 3], ['Finished', 14], ['Shipped', 6]], heading: 'Running now', rows: [['Shorter signup form', 'Completion rate', 'Ravi Menon', 'In progress', 'Day 6'], ['Annual plan default', 'Upgrade rate', 'Mina Rahal', 'In review', 'Day 14'], ['Inline pricing', 'Time to checkout', 'June Park', 'Done', 'Day 21']] },
  docs: { lead: 'Specs and decisions the team refers back to.', stats: [['Documents', 126], ['Edited this week', 11], ['Drafts', 5]], heading: 'Recently edited', rows: [['Checkout spec', 'Version 4', 'Mina Rahal', 'In review', 'Today'], ['API error guide', 'Published', 'Theo Watts', 'Done', 'Wed'], ['Voice and tone', 'Draft', 'June Park', 'In progress', 'Tue']] },
  feedback: { lead: 'What customers asked for this month.', stats: [['New', 24], ['Planned', 9], ['Shipped', 5]], heading: 'Most requested', rows: [['Export to CSV', '18 requests', 'Ravi Menon', 'Done', 'May'], ['Clearer roles', '12 requests', 'Mina Rahal', 'In progress', 'June'], ['Undo an archive', '9 requests', 'Theo Watts', 'In review', 'June']] },
  settings: { lead: 'Workspace name, access and notifications.', stats: [['Members', 12], ['Seats', 15], ['Integrations', 4]], heading: 'Needs attention', rows: [['Single sign-on', 'Certificate expires in July', 'Theo Watts', 'Blocked', 'Jul'], ['Weekly summary', 'Sent on Mondays', 'June Park', 'Done', 'Mon'], ['Guest access', 'Review three guests', 'Mina Rahal', 'In review', 'Fri']] },
}

export function samplePage(id: string) {
  const { lead, stats, heading, rows } = pages[id]
  return (
    <div className={styles.page}>
      <p className={styles.lead}>{lead}</p>
      <dl className={styles.stats}>
        {stats.map(([label, value]) => (
          <div key={label}><dt>{label}</dt><dd><AnimatedCounter value={value} animateOnView /></dd></div>
        ))}
      </dl>
      <section aria-label={heading}>
        <h3 className={styles.heading}>{heading}</h3>
        <ul className={styles.rows}>
          {rows.map(([name, note, owner, status, when]) => (
            <li key={name}>
              <Avatar name={owner} size="md" />
              <span className={styles.text}><span className={styles.name}>{name}</span><span className={styles.note}>{note}</span></span>
              <span className={styles.status}><Badge tone={tone[status]}>{status}</Badge></span>
              <span className={styles.when}>{when}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
