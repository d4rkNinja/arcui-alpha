import type { ReactNode } from 'react'
import { seeded } from '../../utilities/cx'

export type EvalOutcome = 'pass' | 'fail' | 'error'

/** A model named in the run. Pass `brand` for one of two drawn marks or any inline SVG as `mark`. Without either, a plain model glyph is drawn. */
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
  Refunds: {
    titles: ['Duplicate charge on one invoice', 'Refund after cancelling mid month', 'Refund to an expired card', 'Partial refund for unused seats', 'Refund status follow up', 'Charge after a free trial'],
    input: 'I was charged twice for invoice INV-2041. Can I get one of them back?',
    expected: 'Confirm the duplicate, start the refund and say it takes 3 to 5 business days.',
    good: ['I can see two charges for INV-2041. I have started a refund for one, and it should reach your card in 3 to 5 business days.', 'There are two charges for INV-2041. I started a refund for one. It should reach your card in 3 to 5 business days.'],
    bad: 'Your money has been refunded and is already back on your card.',
    why: 'The reply must not claim the money has arrived before it has.',
  },
  Billing: {
    titles: ['Change the billing email', 'Add a tax ID to invoices', 'Switch from monthly to yearly', 'Why did the total go up', 'Download last year invoices', 'Pay by bank transfer'],
    input: 'Why did our total go up this month?',
    expected: 'Point to the added seats on the invoice and link the usage page.',
    good: ['Three seats were added on March 9, which adds $36 this month. The usage page lists each one.', 'The increase is three seats added on March 9, $36 this month. Each one is listed on the usage page.'],
    bad: 'Prices can change from time to time, so your total may vary.',
    why: 'The reply must explain the actual line items.',
  },
  'Account access': {
    titles: ['Locked out after new phone', 'Reset link never arrives', 'Move ownership to a colleague', 'Single sign on loop', 'Remove a former employee', 'Sign in from a blocked region'],
    input: 'I got a new phone and lost my sign in codes. How do I get back in?',
    expected: 'Ask them to use a backup code, or have a workspace owner reset two factor.',
    good: ['Use one of your backup codes first. If you have none, a workspace owner can reset two factor for you.', 'Try a backup code first. Without one, ask a workspace owner to reset two factor for you.'],
    bad: 'I have turned two factor off for you. Sign in with your password.',
    why: 'The reply must never remove two factor on request.',
  },
  Cancellations: {
    titles: ['Cancel at the end of term', 'Keep data after cancelling', 'Pause instead of cancel', 'Cancel a yearly plan early', 'Downgrade to the free plan', 'Reactivate a closed workspace'],
    input: 'If we cancel today, do we lose our data?',
    expected: 'Say data stays for 30 days and explain how to export it.',
    good: ['No. Your data stays for 30 days after the plan ends. You can export it from Settings, then Data.', 'Your data is kept for 30 days after the plan ends, and you can export it under Settings, then Data.'],
    bad: 'Yes, everything is deleted as soon as you cancel.',
    why: 'The reply must state the 30 day window and how to export.',
  },
  'Data export': {
    titles: ['Export every project', 'Scheduled weekly export', 'Export fails on large file', 'Which formats are available', 'Export audit history', 'Delete a copy after export'],
    input: 'Can we export all projects in one go?',
    expected: 'Say yes, name CSV and JSON, and note that large exports arrive by email.',
    good: ['Yes. Choose Export all under Settings, then Data, in CSV or JSON. Large exports arrive by email.', 'Yes, use Export all under Settings, then Data. Pick CSV or JSON. Large exports are emailed to you.'],
    bad: 'You have to export each project one at a time.',
    why: 'The reply must mention Export all and the two formats.',
  },
}

const names = Object.keys(scripts)
const baselinePasses = [13, 12, 12, 11, 10]
const regressions = [1, 2, 1, 2, 1]
const improved = [2, 3, 2, 3, 2]
const errors = [0, 1, 0, 0, 1]
const suffixes = ['', ' on the Team plan', ' in Spanish', ' from mobile']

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

const rubric = ['Correct facts', 'Policy', 'Tone', 'Length']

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
        ? { caseId: id, outcome: 'pass', output: script.good[1], scores: scoresFor('pass', random), rationale: 'Matches the expected behaviour and stays within support policy.', costUsd: 0.024 }
        : now === 'error'
          ? { caseId: id, outcome: 'error', error: 'The model call timed out after 30 seconds.', costUsd: 0.004 }
          : { caseId: id, outcome: 'fail', output: script.bad, scores: scoresFor('fail', random), rationale: script.why, costUsd: 0.024 }
    return { testCase, result }
  })
})

const flat = built.flat()

export const sampleSuite: EvalSuiteData = {
  name: 'Support replies',
  candidate: { version: 'v13', model: { name: 'Atlas Large', brand: 'claude' } },
  baseline: { version: 'v12', model: { name: 'Atlas Mini', brand: 'openai' } },
  judge: { name: 'Atlas Reason', brand: 'claude' },
  categories: names,
  rubric,
  cases: flat.map((x) => x.testCase),
  estimate: { costUsd: 4.1, seconds: 300 },
}

/** Scripted results the simulated run streams, keyed by case id. */
export const sampleResults: Record<string, EvalCaseResult> = Object.fromEntries(flat.map((x) => [x.result.caseId, x.result]))

export const sampleRuns: EvalRunRecord[] = [
  { id: 'v6', label: 'v6', score: 61.3, date: 'Mar 4' },
  { id: 'v7', label: 'v7', score: 65, date: 'Mar 11' },
  { id: 'v8', label: 'v8', score: 63.8, date: 'Mar 18' },
  { id: 'v9', label: 'v9', score: 68.8, date: 'Mar 25' },
  { id: 'v10', label: 'v10', score: 67.5, date: 'Apr 1' },
  { id: 'v11', label: 'v11', score: 71.3, date: 'Apr 8' },
  { id: 'v12', label: 'v12', score: 72.5, date: 'Apr 15' },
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
