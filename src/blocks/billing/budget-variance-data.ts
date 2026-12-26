export type BudgetPeriod = 'month' | 'quarter' | 'ytd'
export type BudgetLine = {
  name: string
  /** Share of the department budget. Shares add up to 1. */
  share: number
  /** How far this line runs over (positive) or under (negative) its own budget before totals are matched. */
  drift: number
}
export type BudgetDepartment = {
  name: string
  /** Budget for one month, in dollars. */
  monthlyBudget: number
  /** Actual spend as a fraction over (positive) or under (negative) budget, per period. */
  deviation: Record<BudgetPeriod, number>
  lines: BudgetLine[]
}

/** Months covered by each period. The sample year is at September. */
export const periodMonths: Record<BudgetPeriod, number> = { month: 1, quarter: 3, ytd: 9 }
export const periodLabels: Record<BudgetPeriod, string> = { month: 'September 2026', quarter: 'Q3 2026', ytd: 'January to September 2026' }

/** Sample departments with fictional figures. */
export const sampleDepartments: BudgetDepartment[] = [
  { name: 'Engineering', monthlyBudget: 1372400, deviation: { month: -3900 / 1372400, quarter: 0.012, ytd: 0.006 }, lines: [{ name: 'Salaries and benefits', share: 0.46, drift: -0.01 }, { name: 'Cloud and hosting', share: 0.34, drift: 0.03 }, { name: 'Contractors', share: 0.12, drift: 0.04 }, { name: 'Tools', share: 0.08, drift: -0.02 }] },
  { name: 'Sales', monthlyBudget: 756000, deviation: { month: 77900 / 756000, quarter: 0.064, ytd: 0.081 }, lines: [{ name: 'Salaries and benefits', share: 0.44, drift: 0.08 }, { name: 'Commissions', share: 0.38, drift: 0.14 }, { name: 'Travel', share: 0.1, drift: 0.09 }, { name: 'Events', share: 0.08, drift: 0.12 }] },
  { name: 'Marketing', monthlyBudget: 646000, deviation: { month: -44900 / 646000, quarter: -0.031, ytd: -0.052 }, lines: [{ name: 'Paid media', share: 0.52, drift: -0.09 }, { name: 'Content', share: 0.2, drift: -0.04 }, { name: 'Events', share: 0.18, drift: -0.08 }, { name: 'Tools', share: 0.1, drift: -0.03 }] },
  { name: 'Customer success', monthlyBudget: 371000, deviation: { month: 24900 / 371000, quarter: 0.032, ytd: 0.046 }, lines: [{ name: 'Salaries and benefits', share: 0.7, drift: 0.05 }, { name: 'Support tools', share: 0.2, drift: 0.09 }, { name: 'Training', share: 0.1, drift: 0.07 }] },
  { name: 'Product and design', monthlyBudget: 371000, deviation: { month: 820 / 371000, quarter: -0.009, ytd: 0.004 }, lines: [{ name: 'Salaries and benefits', share: 0.75, drift: 0 }, { name: 'Research', share: 0.15, drift: 0.01 }, { name: 'Tools', share: 0.1, drift: -0.01 }] },
]

export type Figures = { name: string; budget: number; actual: number }

export function figures(department: BudgetDepartment, period: BudgetPeriod): Figures & { lines: Figures[] } {
  const budget = Math.round(department.monthlyBudget * periodMonths[period])
  const actual = Math.round(budget * (1 + department.deviation[period]))
  const raw = department.lines.map((l) => ({ name: l.name, budget: Math.round(budget * l.share), actual: budget * l.share * (1 + l.drift) }))
  // Scale line actuals so they add up to the department figure.
  const scale = actual / (raw.reduce((a, l) => a + l.actual, 0) || 1)
  return { name: department.name, budget, actual, lines: raw.map((l) => ({ ...l, actual: Math.round(l.actual * scale) })) }
}

/** Compact dollars: $1.37M above a million, $833.9k above a thousand. */
export function compactMoney(value: number): string {
  const abs = Math.abs(value)
  if (abs >= 1_000_000) return `$${(abs / 1_000_000).toFixed(2)}M`
  if (abs >= 1000) return `$${(abs / 1000).toFixed(1)}k`
  return `$${Math.round(abs)}`
}

export type Standing = 'over' | 'under' | 'plan'
/** Within one percent of budget counts as on plan. */
export function standing(actual: number, budget: number): { standing: Standing; percent: number } {
  const percent = budget ? ((actual - budget) / budget) * 100 : 0
  return { standing: Math.abs(percent) <= 1 ? 'plan' : percent > 0 ? 'over' : 'under', percent }
}
