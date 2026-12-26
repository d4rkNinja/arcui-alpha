/** Sample content for the logo field. Names are plain text, marks are generic shapes drawn here; none imply an endorsement. */
export type LogoShape = 'bars' | 'ring' | 'square' | 'peak' | 'bolt' | 'drop' | 'dots' | 'petal' | 'cube' | 'wave' | 'star' | 'leaf'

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

/** Path data for every shape on a 24 by 24 grid, filled with the mark colour. */
export const shapePaths: Record<LogoShape, string> = {
  bars: 'M4 3h5v18H4zM10 9h5v12h-5zM16 5h4v16h-4z',
  ring: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 5a5 5 0 1 1 0 10 5 5 0 0 1 0-10z',
  square: 'M3 3h18v18H3zM8 8v8h8V8z',
  peak: 'M12 3 22 20H2z',
  bolt: 'M13 2 4 14h6l-1 8 9-12h-6z',
  drop: 'M12 2c4 5 7 8.5 7 12a7 7 0 0 1-14 0c0-3.500 3-7 7-12z',
  dots: 'M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM6 14a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM18 14a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
  petal: 'M12 2c3 3 3 7 0 10-3-3-3-7 0-10zM22 12c-3 3-7 3-10 0 3-3 7-3 10 0zM12 22c-3-3-3-7 0-10 3 3 3 7 0 10zM2 12c3-3 7-3 10 0-3 3-7 3-10 0z',
  cube: 'M12 2 21 7v10l-9 5-9-5V7zM12 12l7-4M12 12v8M12 12 5 8',
  wave: 'M2 12c3-6 6-6 10 0s7 6 10 0v6c-3 6-6 6-10 0s-7-6-10 0z',
  star: 'M12 2l2.900 6.600 7.100.700-5.300 4.800 1.500 7-6.200-3.700-6.200 3.700 1.500-7L2 9.300l7.100-.700z',
  leaf: 'M4 20C4 9 10 4 20 4c0 10-5 16-16 16zM4 20 14 10',
}

const stats: [string, string][] = [['3x', 'faster releases'], ['42%', 'fewer support tickets'], ['18 days', 'saved per quarter'], ['2.4x', 'more trials started'], ['61%', 'less design rework'], ['9 hours', 'saved every week']]
const quotes = [
  'Shared tokens ended the arguments about spacing. We ship on Fridays now.',
  'Every team starts from the same motion presets, so the product feels like one thing.',
  'We replaced three internal libraries with one and nobody missed them.',
  'Accessibility stopped being a late review and became the default.',
]
const people: [string, string][] = [['Ana Ruiz', 'Head of engineering'], ['Marcus Johnson', 'Design lead'], ['Sofia Ramirez', 'Product manager'], ['Daniel Kim', 'CTO'], ['Olivia Bennett', 'VP of product'], ['Ryan Sullivan', 'Staff engineer']]

const raw: [string, LogoShape, string][] = [
  ['Figma', 'petal', 'tone-rose'], ['Linear', 'ring', 'tone-violet'], ['Notion', 'square', 'foreground'], ['Slack', 'dots', 'tone-orchid'],
  ['GitHub', 'cube', 'foreground'], ['Stripe', 'wave', 'tone-violet'], ['Vercel', 'peak', 'foreground'], ['Google Drive', 'peak', 'tone-amber'],
  ['Airbnb', 'drop', 'tone-rose'], ['Spotify', 'ring', 'success'], ['Shopify', 'leaf', 'success'], ['Dropbox', 'cube', 'link-accent'],
  ['Discord', 'dots', 'tone-violet'], ['Atlassian', 'peak', 'link-accent'], ['Asana', 'dots', 'tone-rose'], ['Framer', 'bars', 'link-accent'],
  ['Supabase', 'bolt', 'success'], ['Webflow', 'wave', 'link-accent'], ['HubSpot', 'petal', 'tone-amber'], ['Loom', 'star', 'tone-violet'],
  ['Duolingo', 'leaf', 'success'], ['Cloudflare', 'wave', 'tone-amber'], ['Raycast', 'bolt', 'danger'], ['Pinterest', 'drop', 'danger'],
]

/** Twenty four sample brands, each with a generated case study. */
export const sampleBrands: LogoFieldBrand[] = raw.map(([name, shape, tone], i) => ({
  id: name.toLowerCase().replace(/\s+/g, '-'),
  name,
  shape,
  tone,
  caseStudy: { stat: stats[i % stats.length][0], statLabel: stats[i % stats.length][1], quote: quotes[i % quotes.length], person: { name: people[i % people.length][0], role: `${people[i % people.length][1]}, ${name}` } },
}))
