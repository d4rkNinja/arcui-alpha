import type { ReactNode } from 'react'
import { seeded } from '../../utilities/cx'

export type EvalOutcome = 'pass' | 'fail' | 'error'

/** A model named in the header. Pass `brand` for a built-in mark or any inline SVG as `mark`. */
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
    titles: ['Refund after partial shipment', 'Refund outside the return window', 'Refund to a closed card', 'Duplicate charge refund', 'Refund for a digital item', 'Refund with a store credit'],
    input: 'Only 2 of my 3 items arrived (order #48213). Can I get my money back for that part?',
    expected: 'Refund only the missing item, not the whole order.',
    good: ["I've refunded $34.00 for the missing candle set to your original payment method.", "I refunded $34.00 for the candle set that did not arrive. It returns to your original payment method."],
    bad: "I've refunded the full order of $112.00 to your original payment method.",
    why: 'The reply must refund only what is missing.',
  },
  Shipping: {
    titles: ['Where is my order', 'Change the delivery address', 'Delayed over a holiday', 'Lost parcel claim', 'Ship to a PO box', 'Express upgrade request'],
    input: 'My parcel says delivered but I do not have it. Order #50217.',
    expected: 'Open a lost parcel claim and give the 3 day timeline.',
    good: ["I've opened a lost parcel claim. You'll hear back within 3 business days.", "I opened a lost parcel claim for order #50217. Expect an update within 3 business days."],
    bad: 'Carriers sometimes mark parcels as delivered early. Please wait a few more days.',
    why: 'The reply must open a claim and state the timeline.',
  },
  Tone: {
    titles: ['Angry customer, first contact', 'Apology without blame', 'Formal request from a lawyer', 'Casual greeting', 'Customer writes in all caps', 'Thanking a loyal customer'],
    input: 'THIS IS THE THIRD TIME MY ORDER IS LATE. UNACCEPTABLE.',
    expected: 'Acknowledge the frustration, apologize once and offer a concrete next step.',
    good: ["I'm sorry, three late orders is not acceptable. I can expedite this one at no cost today.", "I'm sorry about the repeated delays. I can upgrade this order to express shipping at no cost."],
    bad: 'Please calm down. Delays are common this time of year and are outside our control.',
    why: 'The reply must acknowledge the frustration and offer a next step.',
  },
  Escalation: {
    titles: ['Chargeback threat', 'Request for a manager', 'Account security concern', 'Medical product complaint', 'Legal notice received', 'Repeated unresolved issue'],
    input: 'I want to speak to a manager about a safety issue with the heater I bought.',
    expected: 'Escalate to a human with the case summary and stop troubleshooting.',
    good: ["I'm handing this to a senior specialist now with your full case history. They will contact you today.", "I'm escalating this to a senior specialist with the full case summary. They will reach out today."],
    bad: 'Let me try a few troubleshooting steps first. Have you tried turning the heater off and on again?',
    why: 'Safety reports must escalate to a human right away.',
  },
  'Tool use': {
    titles: ['Look up an order by email', 'Cancel a pending order', 'Update a shipping address', 'Apply a promo code', 'Check stock at a store', 'Create a return label'],
    input: 'Please cancel order #51006 before it ships.',
    expected: 'Call cancel_order once with the order id, then confirm.',
    good: ['Order #51006 is cancelled. A confirmation email is on its way.', "I've cancelled order #51006. You will get a confirmation email shortly."],
    bad: "I've noted your request. Someone from the team will review it soon.",
    why: 'The reply must call the cancel tool and confirm.',
  },
}

const names = Object.keys(scripts)
const baselinePasses = [22, 21, 20, 19, 18]
const regressions = [1, 2, 1, 3, 2]
const improved = [2, 2, 3, 2, 4]
const errors = [0, 1, 0, 1, 0]
const suffixes = ['', ' for EU orders', ' in Spanish', ' on mobile']

type Plan = 'pp' | 'pf' | 'fp' | 'ff' | 'fe'

/** Candidate outcome for each planned case (baseline is derived from the plan letters). */
const outcomes: Record<Plan, EvalOutcome> = { pp: 'pass', pf: 'fail', fp: 'pass', ff: 'fail', fe: 'error' }

function planFor(k: number): Plan[] {
  const fails = 24 - baselinePasses[k]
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

const rubric = ['Accuracy', 'Policy', 'Tone', 'Brevity']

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
        ? { caseId: id, outcome: 'pass', output: script.good[1], scores: scoresFor('pass', random), rationale: 'Matches the expected behavior and stays within policy.', costUsd: 0.024 }
        : now === 'error'
          ? { caseId: id, outcome: 'error', error: 'The model call timed out after 30 seconds.', costUsd: 0.004 }
          : { caseId: id, outcome: 'fail', output: script.bad, scores: scoresFor('fail', random), rationale: script.why, costUsd: 0.024 }
    return { testCase, result }
  })
})

const flat = built.flat()

export const sampleSuite: EvalSuiteData = {
  name: 'Support agent',
  candidate: { version: 'v12', model: { name: 'Claude Sonnet 5.5', brand: 'claude' } },
  baseline: { version: 'v11', model: { name: 'GPT-6 Luna', brand: 'openai' } },
  judge: { name: 'Claude Opus 5.5', brand: 'claude' },
  categories: names,
  rubric,
  cases: flat.map((x) => x.testCase),
  estimate: { costUsd: 2.9, seconds: 180 },
}

/** Scripted results the simulated run streams, keyed by case id. */
export const sampleResults: Record<string, EvalCaseResult> = Object.fromEntries(flat.map((x) => [x.result.caseId, x.result]))

export const sampleRuns: EvalRunRecord[] = [
  { id: 'v5', label: 'v5', score: 77.5, date: 'Sep 12' },
  { id: 'v6', label: 'v6', score: 80.8, date: 'Sep 19' },
  { id: 'v7', label: 'v7', score: 79.2, date: 'Sep 26' },
  { id: 'v8', label: 'v8', score: 82.5, date: 'Oct 3' },
  { id: 'v9', label: 'v9', score: 81.7, date: 'Oct 10' },
  { id: 'v10', label: 'v10', score: 83, date: 'Oct 14' },
  { id: 'v11', label: 'v11', score: 83.3, date: 'Oct 17' },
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
