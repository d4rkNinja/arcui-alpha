/** Sample data for the crew invite block. Replace it with your own directory, crew and plan. */
export type InviteRole = 'Admin' | 'Member' | 'Guest'
export const inviteRoles: InviteRole[] = ['Admin', 'Member', 'Guest']

export interface Person {
  /** Full name. */
  name: string
  /** Email address. */
  email: string
}

const slug = (name: string) => name.toLowerCase().replace(/\s+/g, '.')
const person = (name: string): Person => ({ name, email: `${slug(name)}@loft.example` })

/** People already on the workshop crew. */
export const sampleTeam: Person[] = ['Odile Marchetti', 'Tobias Wrenfield', 'Kestrel Ashby', 'Ines Varga', 'Bram Oyelaran', 'Hollis Brandt', 'Zuri Castellan'].map(person)
/** People invited earlier who have not joined. */
export const samplePending: { person: Person; role: InviteRole; sent: string }[] = [
  { person: person('Cormac Ellery'), role: 'Member', sent: 'Sent 9 days ago' },
  { person: person('Yara Feldt'), role: 'Guest', sent: 'Sent 2 days ago' },
]
/** Everyone the suggestion list can offer. */
export const sampleDirectory: Person[] = [...sampleTeam, person('Cormac Ellery'), person('Yara Feldt'), ...['Linnea Ostrow', 'Pavel Dumont', 'Rue Halloran', 'Wendell Pike', 'Saoirse Lindqvist', 'Anselm Okafor', 'Mireille Tanaka', 'Dov Kessler'].map(person)]
/** Text the fill example button puts into the field. */
export const sampleList = 'Saoirse Lindqvist, dov.kessler@loft.example, Anselm Okafor, tamsin@loft'

export interface InvitePlan {
  /** Plan name. */
  name: string
  /** Seats included. */
  seats: number
}
export const invitePlans: InvitePlan[] = [{ name: 'Bench', seats: 12 }, { name: 'Loft', seats: 30 }]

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
  return { kind: 'error', text, reason: text.includes('@') ? 'That email looks incomplete' : 'No one by that name here, and not an email' }
}

/** Splits a pasted list on commas, semicolons and new lines. */
export const splitList = (value: string) => value.split(/[,;\n]+/).map((v) => v.trim()).filter(Boolean)
