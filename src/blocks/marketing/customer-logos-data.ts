import { reelMarkPaths } from './customer-logos-art'

/** Sample content for the depositor index. Every collection, person and figure is fictional. */
export type LogoShape = 'bars' | 'ring' | 'square' | 'peak' | 'bolt' | 'drop' | 'dots' | 'petal' | 'cube' | 'wave' | 'star' | 'leaf'

export type LogoCaseStudy = {
  /** Headline result, such as "312 reels". */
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

const stats: [string, string][] = [
  ['312 reels', 'saved from vinegar syndrome'],
  ['41 hours', 'of lost newsreel found'],
  ['1923', 'the oldest print we scanned'],
  ['97%', 'of frames recovered after mould lifting'],
  ['58 cans', 'rehoused in cool storage'],
  ['6 weeks', 'from damp attic to digital master'],
]
const quotes = [
  'The reels arrived curled like pastry. Three months later we watched the harvest parade in full colour.',
  'Nobody in the village knew the club had filmed the 1951 flood. Now the school shows it every spring.',
  'They matched each splice to the original cutting notes, which is the part we never expected.',
  'Our donor wept at the first screening. The sound of the projector was left in on purpose.',
  'Every can came back with a card listing what was fixed and what was left alone.',
]
const people: [string, string][] = [
  ['Ines Valdane', 'Collections manager'],
  ['Torvald Pryce', 'Honorary curator'],
  ['Mirela Osk', 'Programme director'],
  ['Bram Achterberg', 'Volunteer projectionist'],
  ['Keziah Lund', 'Estate trustee'],
  ['Hollis Wren', 'Head librarian'],
]

const raw: [string, LogoShape, string][] = [
  ['Halden Film Trust', 'bars', 'tone-rose'], ['Brightwater Cinematheque', 'ring', 'tone-violet'], ['Orrin Valley Newsreels', 'square', 'foreground'], ['Saltmarsh Cine Club', 'dots', 'tone-orchid'],
  ['Kestrel Pictures Estate', 'cube', 'foreground'], ['Northgate Mill Archive', 'wave', 'tone-violet'], ['Pellam Harbour Board', 'peak', 'foreground'], ['Quillon Opera Society', 'drop', 'tone-amber'],
  ['Ardent Road Studios', 'ring', 'tone-rose'], ['Vesper Lane Cinema', 'leaf', 'success'], ['Corran County Library', 'cube', 'link-accent'], ['Dunmore Railway Museum', 'bars', 'link-accent'],
  ['Ebbfleet Schools Unit', 'dots', 'tone-violet'], ['Fallowmere Dance Company', 'petal', 'tone-amber'], ['Garnet Hill Broadcasting', 'peak', 'danger'], ['Harrow and Teale Estate', 'dots', 'tone-rose'],
  ['Isling Fishing Co-op', 'wave', 'link-accent'], ['Juniper Street Players', 'leaf', 'success'], ['Kelda Mining Heritage', 'bolt', 'tone-amber'], ['Larkspur Home Movies', 'petal', 'tone-orchid'],
  ['Marlow Fen Parish', 'star', 'tone-violet'], ['Nettlebed Puppet Theatre', 'star', 'danger'], ['Oakhurst Lantern Society', 'bolt', 'success'], ['Pennywhistle Newsreel', 'drop', 'link-accent'],
]

/** Twenty four sample collections, each with a generated restoration story. */
export const sampleBrands: LogoFieldBrand[] = raw.map(([name, shape, tone], i) => ({
  id: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
  name,
  shape,
  tone,
  caseStudy: { stat: stats[i % stats.length][0], statLabel: stats[i % stats.length][1], quote: quotes[i % quotes.length], person: { name: people[i % people.length][0], role: `${people[i % people.length][1]}, ${name}` } },
}))
