export type MailFolderId = 'inbox' | 'snoozed' | 'sent' | 'drafts' | 'archive' | 'spam' | 'trash'
export type MailLabelId = 'product' | 'design' | 'billing' | 'hiring'
export type MailMessage = { id: number; from: string; label: MailLabelId; time: string; subject: string; body: string; folder: MailFolderId; unread: boolean; starred: boolean }
export type MailDraft = { to: string; subject: string; body: string }

export const mailLabels: { id: MailLabelId; name: string }[] = [
  { id: 'product', name: 'Product' },
  { id: 'design', name: 'Design' },
  { id: 'billing', name: 'Billing' },
  { id: 'hiring', name: 'Hiring' },
]

export const sampleAccount = { name: 'Jordan Lee', address: 'jordan@northline.example' }

const m = (id: number, from: string, label: MailLabelId, time: string, subject: string, body: string, folder: MailFolderId = 'inbox', unread = false, starred = false): MailMessage => ({ id, from, label, time, subject, body, folder, unread, starred })

/** Sample mail for a small product team. */
export const sampleMail: MailMessage[] = [
  m(1, 'Mina Rahal', 'design', '9:42', 'Onboarding flow, second round', 'I tightened the handoff between steps two and three. The workspace name now carries over, so nobody types it twice. Can you read it through before Thursday?', 'inbox', true),
  m(2, 'Theo Watts', 'product', '9:10', 'Release checklist: four items left', 'Pricing copy and the status page are the last blockers. The migration script has run twice against a copy of production without errors.', 'inbox', true, true),
  m(3, 'Priya Shah', 'billing', '8:18', 'Invoice 1042 is 9 days overdue', 'The reminder went out on Monday. Their finance team says the purchase order number is missing, so I have asked for it and will resend today.', 'inbox', true),
  m(4, 'June Park', 'product', 'Yesterday', 'Build 412 is on staging', 'Keyboard fixes and the reduced motion pass are in. Please try the billing screens on a phone if you have one handy.'),
  m(5, 'Ravi Menon', 'product', 'Yesterday', 'Notes from six customer calls', 'Three patterns came up in most calls: export to CSV, clearer roles and a way to undo an archive. Full notes are in the research folder.'),
  m(6, 'Amara Okafor', 'hiring', 'Mon', 'Two candidates for the design role', 'Both did well on the exercise. Could you take the second interview on Friday afternoon?', 'inbox', false, true),
  m(7, 'June Park', 'design', 'Sat', 'Status page wording', 'I shortened the incident states and matched the tone of the in-app errors.'),
  m(8, 'Theo Watts', 'product', 'Thu', 'Offsite dates', 'Snoozed until the venue confirms.', 'snoozed'),
  m(9, 'Jordan Lee', 'billing', 'Wed', 'Re: Annual plan discount', 'Draft: we can offer two months free on annual plans for teams over twenty seats.', 'drafts'),
  m(10, 'Priya Shah', 'billing', '3 Jun', 'May revenue summary', 'Collected $65,800 of $84,200 invoiced.', 'archive'),
  m(11, 'Jordan Lee', 'hiring', '2 Jun', 'Thank you for the introduction', 'We have set up a first call for next week.', 'sent'),
]
