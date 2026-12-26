/** Sample data for the invite block. Replace it with your own directory, team and plan. */
export type InviteRole = 'Admin' | 'Member' | 'Guest'
export const inviteRoles: InviteRole[] = ['Admin', 'Member', 'Guest']

export interface Person {
  /** Full name. */
  name: string
  /** Email address. */
  email: string
}

const slug = (name: string) => name.toLowerCase().replace(/\s+/g, '.')
const person = (name: string): Person => ({ name, email: `${slug(name)}@fieldwork.example` })

/** People already on the workspace. */
export const sampleTeam: Person[] = ['Emma Collins', 'Marcus Johnson', 'Jasmine Brooks', 'Olivia Bennett', 'Sofia Ramirez'].map(person)
/** People invited earlier who have not joined. */
export const samplePending: { person: Person; role: InviteRole; sent: string }[] = [{ person: person('Tyler Hayes'), role: 'Member', sent: 'Sent 2 days ago' }]
/** Everyone the suggestion list can offer. */
export const sampleDirectory: Person[] = [...sampleTeam, person('Tyler Hayes'), ...['Ryan Sullivan', 'Hannah Walsh', 'Chloe Nguyen', 'Ava Mitchell', 'Daniel Kim', 'Jordan Reyes', 'Mateo Alvarez'].map(person)]
/** Text the Sample list button pastes into the field. */
export const sampleList = 'Ryan Sullivan, hannah.walsh@fieldwork.example, Chloe Nguyen, daniel@fieldwork'

export interface InvitePlan {
  /** Plan name. */
  name: string
  /** Seats included. */
  seats: number
}
export const invitePlans: InvitePlan[] = [{ name: 'Starter', seats: 10 }, { name: 'Team', seats: 25 }]

export type Token = { kind: 'ok'; person: Person } | { kind: 'error'; text: string; reason: string }

const emailPattern = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/

/** Turns one pasted entry into a person: a directory name, a bare email or "Name <email>". */
export function parseToken(raw: string, directory: Person[]): Token {
  const text = raw.trim()
  const named = /^(.*?)\s*<([^>]+)>$/.exec(text)
  if (named && emailPattern.test(named[2].trim())) return { kind: 'ok', person: { name: named[1].trim() || named[2].trim().split('@')[0], email: named[2].trim().toLowerCase() } }
  if (emailPattern.test(text)) {
    const email = text.toLowerCase()
    const known = directory.find((p) => p.email === email)
    return { kind: 'ok', person: known ?? { name: email.split('@')[0], email } }
  }
  const lower = text.toLowerCase()
  const match = directory.find((p) => p.name.toLowerCase() === lower) ?? directory.find((p) => p.name.toLowerCase().startsWith(lower) && lower.length > 2)
  if (match) return { kind: 'ok', person: match }
  return { kind: 'error', text, reason: text.includes('@') ? 'Check the email address' : 'Not a name in the directory or an email' }
}

/** Splits a pasted list on commas, semicolons and new lines. */
export const splitList = (value: string) => value.split(/[,;\n]+/).map((v) => v.trim()).filter(Boolean)
