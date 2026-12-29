export type BudgetPeriod = 'month' | 'quarter' | 'ytd'
export type BudgetLine = {
  name: string
  /** Share of the cost centre budget. Shares add up to 1. */
  share: number
  /** How far this line runs over (positive) or under (negative) its own budget before totals are matched. */
  drift: number
}
export type BudgetDepartment = {
  name: string
  /** Budget for one month, in the display currency. */
  monthlyBudget: number
  /** Actual spend as a fraction over (positive) or under (negative) budget, per period. */
  deviation: Record<BudgetPeriod, number>
  lines: BudgetLine[]
}

/** Months covered by each period. The sample year is at September. */
export const periodMonths: Record<BudgetPeriod, number> = { month: 1, quarter: 3, ytd: 9 }
export const periodLabels: Record<BudgetPeriod, string> = { month: 'September 2026', quarter: 'July to September 2026', ytd: 'January to September 2026' }

/** Sample cost centres for a software company. */
export const sampleDepartments: BudgetDepartment[] = [
  { name: 'Engineering', monthlyBudget: 486000, deviation: { month: -0.004, quarter: 0.014, ytd: -0.012 }, lines: [{ name: 'Salaries', share: 0.78, drift: -0.008 }, { name: 'Contractors', share: 0.14, drift: 0.06 }, { name: 'Tools and licences', share: 0.08, drift: -0.05 }] },
  { name: 'Infrastructure', monthlyBudget: 212000, deviation: { month: 0.124, quarter: 0.071, ytd: 0.038 }, lines: [{ name: 'Compute', share: 0.62, drift: 0.16 }, { name: 'Storage and transfer', share: 0.23, drift: 0.09 }, { name: 'Observability', share: 0.15, drift: 0.02 }] },
  { name: 'Marketing', monthlyBudget: 184000, deviation: { month: -0.082, quarter: -0.046, ytd: -0.019 }, lines: [{ name: 'Paid campaigns', share: 0.55, drift: -0.12 }, { name: 'Events', share: 0.3, drift: -0.05 }, { name: 'Content', share: 0.15, drift: 0.01 }] },
  { name: 'Customer support', monthlyBudget: 118000, deviation: { month: 0.047, quarter: 0.052, ytd: 0.021 }, lines: [{ name: 'Salaries', share: 0.84, drift: 0.04 }, { name: 'Help desk software', share: 0.16, drift: 0.09 }] },
  { name: 'Design', monthlyBudget: 74000, deviation: { month: 0.003, quarter: -0.028, ytd: -0.041 }, lines: [{ name: 'Salaries', share: 0.86, drift: 0.002 }, { name: 'Research incentives', share: 0.14, drift: 0.008 }] },
]

export type Figures = { name: string; budget: number; actual: number }

export function figures(department: BudgetDepartment, period: BudgetPeriod): Figures & { lines: Figures[] } {
  const budget = Math.round(department.monthlyBudget * periodMonths[period])
  const actual = Math.round(budget * (1 + department.deviation[period]))
  const raw = department.lines.map((l) => ({ name: l.name, budget: Math.round(budget * l.share), actual: budget * l.share * (1 + l.drift) }))
  // Scale line actuals so they add up to the cost centre figure.
  const scale = actual / (raw.reduce((a, l) => a + l.actual, 0) || 1)
  return { name: department.name, budget, actual, lines: raw.map((l) => ({ ...l, actual: Math.round(l.actual * scale) })) }
}

/** Compact money: $1.37M above a million, $833.9k above a thousand. */
export function compactMoney(value: number, currency = '$'): string {
  const abs = Math.abs(value)
  if (abs >= 1_000_000) return `${currency}${(abs / 1_000_000).toFixed(2)}M`
  if (abs >= 1000) return `${currency}${(abs / 1000).toFixed(1)}k`
  return `${currency}${Math.round(abs)}`
}

export type Standing = 'over' | 'under' | 'plan'
/** Within one percent of budget counts as on plan. */
export function standing(actual: number, budget: number): { standing: Standing; percent: number } {
  const percent = budget ? ((actual - budget) / budget) * 100 : 0
  return { standing: Math.abs(percent) <= 1 ? 'plan' : percent > 0 ? 'over' : 'under', percent }
}
