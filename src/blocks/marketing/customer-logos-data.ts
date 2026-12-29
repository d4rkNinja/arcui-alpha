import { reelMarkPaths, type ReelMarkName } from './customer-logos-art'

/** Sample content for the logo wall. Every company, person and figure is fictional. */
export type LogoShape = ReelMarkName

export type LogoCaseStudy = {
  /** Headline result, such as "3x". */
  stat: string
  /** What the result measures. */
  statLabel: string
  quote: string
  person: { name: string; role: string }
  /** Optional link to the full story. */
  href?: string
}

export type LogoFieldBrand = {
  id: string
  name: string
  shape: LogoShape
  /** Semantic colour token used for the mark. */
  tone: string
  caseStudy?: LogoCaseStudy
}

/** Path data for every mark on a 24 by 24 grid, filled with the mark colour. */
export const shapePaths: Record<LogoShape, string> = reelMarkPaths

const stories: [string, string, string][] = [
  ['3x', 'more releases each month', 'We stopped saving changes for a big release day. Each one goes out when it is ready.'],
  ['42%', 'faster first reply to tickets', 'The queue shows what is waiting and who has it, so nothing sits over a weekend unnoticed.'],
  ['6 hrs', 'saved per engineer each week', 'Status meetings turned into a five minute read of the board.'],
  ['11 days', 'from kickoff to launch', 'Design and engineering worked from the same page for the whole project.'],
  ['2x', 'quicker onboarding', 'A new hire can follow any decision back to the thread where we made it.'],
  ['30%', 'fewer duplicate requests', 'People find the existing request and add their vote to it.'],
]
const people: [string, string][] = [
  ['Priya Raman', 'Engineering lead'],
  ['Daniel Okafor', 'Head of support'],
  ['Sofia Lindqvist', 'Product manager'],
  ['Mateo Alvarez', 'Design director'],
  ['Hana Kobayashi', 'Operations lead'],
  ['Owen Marsh', 'Founder'],
]

const raw: [string, LogoShape, string][] = [
  ['Northwind', 'peak', 'tone-blue'], ['Halcyon', 'halves', 'tone-amber'], ['Meridian', 'orbit', 'tone-violet'], ['Quanta', 'hex', 'foreground'], ['Fernway', 'leaf', 'tone-green'], ['Cobalt', 'cube', 'tone-blue'],
  ['Relay', 'chevrons', 'tone-rose'], ['Lumen', 'spark', 'tone-amber'], ['Stackline', 'bars', 'tone-teal'], ['Harbor', 'arch', 'foreground'], ['Tessera', 'tiles', 'tone-orchid'], ['Vantage', 'slashes', 'tone-violet'],
  ['Juniper', 'dots', 'tone-green'], ['Keel', 'bolt', 'tone-rose'], ['Waypoint', 'pinwheel', 'tone-sky'], ['Nimbus', 'drop', 'tone-sky'], ['Arclight', 'star', 'tone-orchid'], ['Sundial', 'crescent', 'tone-amber'],
  ['Parallel', 'steps', 'foreground'], ['Beacon', 'ring', 'tone-rose'], ['Copperfield', 'petal', 'tone-teal'], ['Ledgerly', 'square', 'tone-violet'], ['Tidewater', 'wave', 'tone-blue'], ['Overlap', 'lens', 'tone-teal'],
]

/** Twenty four fictional customers, each with a sample story. */
export const sampleBrands: LogoFieldBrand[] = raw.map(([name, shape, tone], i) => {
  const [stat, statLabel, quote] = stories[i % stories.length]
  const [person, role] = people[(i * 5) % people.length]
  return { id: name.toLowerCase(), name, shape, tone, caseStudy: { stat, statLabel, quote, person: { name: person, role: `${role}, ${name}` } } }
})
