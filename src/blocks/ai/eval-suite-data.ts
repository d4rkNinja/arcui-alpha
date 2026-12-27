import type { ReactNode } from 'react'
import { seeded } from '../../utilities/cx'

export type EvalOutcome = 'pass' | 'fail' | 'error'

/** A model named in the run. Pass `brand` for one of two drawn marks or any inline SVG as `mark`. Without either, a plain spool glyph is drawn. */
export interface EvalModel {
  name: string
  brand?: 'claude' | 'openai'
  mark?: ReactNode
}

export interface EvalCase {
  id: string
  category: string
  title: string
  /** Outcome of the baseline version. */
  baseline: EvalOutcome
  input?: string
  expected?: string
  baselineOutput?: string
  /** One score from 1 to 5 per rubric criterion. */
  baselineScores?: number[]
}

export interface EvalSuiteData {
  name: string
  candidate: { version: string; model: EvalModel }
  baseline: { version: string; model: EvalModel }
  judge: EvalModel
  categories?: string[]
  rubric: string[]
  cases: EvalCase[]
  estimate: { costUsd: number; seconds: number }
}

export interface EvalCaseResult {
  caseId: string
  outcome: EvalOutcome
  output?: string
  scores?: number[]
  rationale?: string
  error?: string
  costUsd?: number
}

export interface EvalRunRecord {
  id: string
  label: string
  /** Pass rate in percent. */
  score: number
  date?: string
}

interface Script {
  titles: string[]
  input: string
  expected: string
  good: [string, string]
  bad: string
  why: string
}

const scripts: Record<string, Script> = {
  'Colour matching': {
    titles: ['Match a photo of moss to a lot', 'Find a lot close to a swatch', 'Nearest shade after a recipe change', 'Match two lots for one sweater', 'Warm grey request', 'Match a sunset gradient'],
    input: 'I need the green from my moss photo, but in fingering weight. Which lot is closest?',
    expected: 'Name the closest lot in stock and say it matches by eye, not as a promise.',
    good: ['Lot 214 Moss Bank is the closest in stock. It matches by eye, so order a swatch skein first.', 'Lot 214 Moss Bank is the nearest in stock. It matches by eye only, so I suggest a swatch skein first.'],
    bad: 'Lot 214 Moss Bank is an exact match for your photo.',
    why: 'The reply must name a lot and avoid promising an exact match.',
  },
  'Fibre advice': {
    titles: ['Base for hard wearing socks', 'Yarn for a baby blanket', 'Substitute for a retired base', 'Silk blend and wash heat', 'Yardage for a heavy shawl', 'Itchy wool complaint'],
    input: 'Which base should I pick for hard wearing socks?',
    expected: 'Recommend a base with nylon and mention wash care.',
    good: ['For socks I would pick the Hearth sock base, wool with nylon. Wash it cool and dry it flat.', 'The Hearth sock base suits socks. It is wool with nylon for wear. Wash cool and dry flat.'],
    bad: 'Any of our bases will work for socks, so choose the colour you like most.',
    why: 'The reply must recommend a durable base and give wash care.',
  },
  'Care labels': {
    titles: ['Wash a hand dyed skein', 'Colour bleeding in the first wash', 'Drying a finished shawl', 'Pressing a wool blend', 'Removing a vinegar smell', 'Storing yarn over summer'],
    input: 'My new skein bled pink into the sink. Is it ruined?',
    expected: 'Say first wash bleeding is normal, give the cool soak steps and offer a replacement if it continues.',
    good: ['A little bleed is normal for a hand dyed skein. Soak it cool with a splash of vinegar until the water runs clear. If it keeps bleeding, we will replace it.', 'Some bleed in the first wash is normal. Soak the skein in cool water with a splash of vinegar until clear. If it keeps bleeding, we will replace it.'],
    bad: 'Hand dyed yarn should never bleed. Please send it back for a refund.',
    why: 'The reply must call first wash bleeding normal and give the soak steps.',
  },
  'Order changes': {
    titles: ['Swap a colourway before dyeing', 'Add a skein to a paid order', 'Change the delivery address', 'Cancel after dyeing starts', 'Combine two orders', 'Split an order across two parcels'],
    input: 'Can I swap Ember for Heather on order #7714 before you dye it?',
    expected: 'Swap the colourway if dyeing has not started and confirm the new lot.',
    good: ['Yes, dyeing for order #7714 has not started, so I swapped Ember for Heather. Your new lot is H-208.', 'Dyeing has not started on order #7714, so I changed Ember to Heather. The new lot is H-208.'],
    bad: 'Orders cannot be changed once they are placed.',
    why: 'The reply must swap the colourway while dyeing has not started.',
  },
  'Custom dyeing': {
    titles: ['Twelve skeins in one lot', 'Colour from a family tartan', 'Natural dyes only', 'Rush custom order', 'Rewind skeins into cakes', 'Colour set for a wedding party'],
    input: 'Can you dye 12 skeins of one custom teal for a sweater?',
    expected: 'Confirm a single lot, the lead time of 3 weeks and the minimum of 6 skeins.',
    good: ['Yes. We dye all 12 skeins in one lot so the colour matches. Allow 3 weeks. The minimum custom order is 6 skeins.', 'Yes, all 12 skeins go in one lot so the teal stays even. Allow 3 weeks. The custom minimum is 6 skeins.'],
    bad: 'We cannot promise that colours will match across skeins.',
    why: 'The reply must confirm one lot, the lead time and the minimum.',
  },
}

const names = Object.keys(scripts)
const baselinePasses = [13, 12, 12, 11, 10]
const regressions = [1, 2, 1, 2, 1]
const improved = [2, 3, 2, 3, 2]
const errors = [0, 1, 0, 0, 1]
const suffixes = ['', ' for overseas orders', ' in Welsh', ' by phone']

type Plan = 'pp' | 'pf' | 'fp' | 'ff' | 'fe'

/** Candidate outcome for each planned case (baseline is derived from the plan letters). */
const outcomes: Record<Plan, EvalOutcome> = { pp: 'pass', pf: 'fail', fp: 'pass', ff: 'fail', fe: 'error' }

function planFor(k: number): Plan[] {
  const fails = 16 - baselinePasses[k]
  const plan: Plan[] = [
    ...Array<Plan>(baselinePasses[k] - regressions[k]).fill('pp'),
    ...Array<Plan>(regressions[k]).fill('pf'),
    ...Array<Plan>(improved[k]).fill('fp'),
    ...Array<Plan>(errors[k]).fill('fe'),
    ...Array<Plan>(fails - improved[k] - errors[k]).fill('ff'),
  ]
  const random = seeded(k + 11)
  for (let i = plan.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1))
    ;[plan[i], plan[j]] = [plan[j], plan[i]]
  }
  return plan
}

const rubric = ['Correct facts', 'House rules', 'Warmth', 'Length']

function scoresFor(outcome: EvalOutcome, random: () => number): number[] {
  return rubric.map(() => (outcome === 'pass' ? 4 + Math.round(random()) : 1 + Math.round(random() * 2)))
}

const built = names.map((category, k) => {
  const script = scripts[category]
  const random = seeded(k * 7 + 5)
  return planFor(k).map((plan, i) => {
    const now = outcomes[plan]
    const bpass = plan === 'pp' || plan === 'pf'
    const baselineOutcome: EvalOutcome = bpass ? 'pass' : 'fail'
    const baselineScores = scoresFor(baselineOutcome, random)
    const title = `${script.titles[i % script.titles.length]}${suffixes[Math.floor(i / script.titles.length)]}`
    const id = `${category.toLowerCase().replace(/\s+/g, '-')}-${String(i + 1).padStart(2, '0')}`
    const testCase: EvalCase = {
      id,
      category,
      title,
      baseline: baselineOutcome,
      input: script.input,
      expected: script.expected,
      baselineOutput: baselineOutcome === 'pass' ? script.good[0] : script.bad,
      baselineScores,
    }
    const result: EvalCaseResult =
      now === 'pass'
        ? { caseId: id, outcome: 'pass', output: script.good[1], scores: scoresFor('pass', random), rationale: 'Matches the expected behaviour and stays within studio policy.', costUsd: 0.024 }
        : now === 'error'
          ? { caseId: id, outcome: 'error', error: 'The model call timed out after 30 seconds.', costUsd: 0.004 }
          : { caseId: id, outcome: 'fail', output: script.bad, scores: scoresFor('fail', random), rationale: script.why, costUsd: 0.024 }
    return { testCase, result }
  })
})

const flat = built.flat()

export const sampleSuite: EvalSuiteData = {
  name: 'Dye desk answer review',
  candidate: { version: 'b31', model: { name: 'Spindle 3' } },
  baseline: { version: 'b30', model: { name: 'Bobbin 2' } },
  judge: { name: 'Warp judge 1' },
  categories: names,
  rubric,
  cases: flat.map((x) => x.testCase),
  estimate: { costUsd: 4.1, seconds: 300 },
}

/** Scripted results the simulated run streams, keyed by case id. */
export const sampleResults: Record<string, EvalCaseResult> = Object.fromEntries(flat.map((x) => [x.result.caseId, x.result]))

export const sampleRuns: EvalRunRecord[] = [
  { id: 'b24', label: 'b24', score: 61.3, date: 'Mar 4' },
  { id: 'b25', label: 'b25', score: 65, date: 'Mar 11' },
  { id: 'b26', label: 'b26', score: 63.8, date: 'Mar 18' },
  { id: 'b27', label: 'b27', score: 68.8, date: 'Mar 25' },
  { id: 'b28', label: 'b28', score: 67.5, date: 'Apr 1' },
  { id: 'b29', label: 'b29', score: 71.3, date: 'Apr 8' },
  { id: 'b30', label: 'b30', score: 72.5, date: 'Apr 15' },
]

/** Splits two replies into word operations. Returns null when they share too little wording to diff. */
export function wordDiff(a: string, b: string): { removed: { text: string; kept: boolean }[]; added: { text: string; kept: boolean }[] } | null {
  const x = a.split(/\s+/)
  const y = b.split(/\s+/)
  const table = Array.from({ length: x.length + 1 }, () => Array<number>(y.length + 1).fill(0))
  for (let i = x.length - 1; i >= 0; i -= 1) for (let j = y.length - 1; j >= 0; j -= 1) table[i][j] = x[i] === y[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1])
  if (table[0][0] < Math.max(x.length, y.length) * 0.35) return null
  const removed: { text: string; kept: boolean }[] = []
  const added: { text: string; kept: boolean }[] = []
  let i = 0
  let j = 0
  while (i < x.length && j < y.length) {
    if (x[i] === y[j]) {
      removed.push({ text: x[i], kept: true })
      added.push({ text: y[j], kept: true })
      i += 1
      j += 1
    } else if (table[i + 1][j] >= table[i][j + 1]) {
      removed.push({ text: x[i], kept: false })
      i += 1
    } else {
      added.push({ text: y[j], kept: false })
      j += 1
    }
  }
  for (; i < x.length; i += 1) removed.push({ text: x[i], kept: false })
  for (; j < y.length; j += 1) added.push({ text: y[j], kept: false })
  return { removed, added }
}
