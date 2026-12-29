/** Sample data for the invite block. Replace it with your own directory, team and plans. */
export type InviteRole = 'Admin' | 'Member' | 'Guest'
export const inviteRoles: InviteRole[] = ['Admin', 'Member', 'Guest']

export interface Person {
  /** Full name. */
  name: string
  /** Email address. */
  email: string
}

const person = (name: string): Person => ({ name, email: `${name.toLowerCase().replace(/\s+/g, '.')}@northline.example` })

/** People already in the workspace. */
export const sampleTeam: Person[] = ['Mina Rahal', 'Theo Watts', 'June Park', 'Ravi Menon', 'Priya Shah', 'Amara Okafor'].map(person)
/** People invited earlier who have not joined. */
export const samplePending: { person: Person; role: InviteRole; sent: string }[] = [
  { person: person('Cormac Ellery'), role: 'Member', sent: '9 days ago' },
]
/** Everyone the suggestion list can offer. */
export const sampleDirectory: Person[] = [...sampleTeam, person('Cormac Ellery'), ...['Lena Ortiz', 'Pavel Dumont', 'Noor Haddad', 'Sam Whitfield', 'Ines Varga', 'Kenji Sato'].map(person)]
/** Text the sample list button adds, with one broken address to show the error state. */
export const sampleList = 'Noor Haddad, sam.whitfield@northline.example, kenji@northline'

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
  return { kind: 'error', text, reason: text.includes('@') ? 'This email looks incomplete' : 'Not a known name or an email' }
}

/** Splits a pasted list on commas, semicolons and new lines. */
export const splitList = (value: string) => value.split(/[,;\n]+/).map((v) => v.trim()).filter(Boolean)
