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
  /** Budget for one month, in pounds. */
  monthlyBudget: number
  /** Actual spend as a fraction over (positive) or under (negative) budget, per period. */
  deviation: Record<BudgetPeriod, number>
  lines: BudgetLine[]
}

/** Months covered by each period. The sample year is at November. */
export const periodMonths: Record<BudgetPeriod, number> = { month: 1, quarter: 3, ytd: 11 }
export const periodLabels: Record<BudgetPeriod, string> = { month: 'November 2026', quarter: 'September to November 2026', ytd: 'January to November 2026' }

/** Sample cost centres for a volunteer lifeboat station, with fictional figures. */
export const sampleDepartments: BudgetDepartment[] = [
  { name: 'Boats and engines', monthlyBudget: 4600, deviation: { month: 0.142, quarter: 0.068, ytd: 0.039 }, lines: [{ name: 'Diesel and oil', share: 0.35, drift: 0.2 }, { name: 'Engine overhaul', share: 0.3, drift: 0.14 }, { name: 'Hull and slipway', share: 0.2, drift: 0.04 }, { name: 'Mooring fees', share: 0.15, drift: 0 }] },
  { name: 'Crew survival gear', monthlyBudget: 2900, deviation: { month: -0.074, quarter: -0.038, ytd: -0.021 }, lines: [{ name: 'Dry suits', share: 0.4, drift: -0.09 }, { name: 'Lifejackets', share: 0.3, drift: -0.06 }, { name: 'Flares and beacons', share: 0.2, drift: -0.05 }, { name: 'Boots and gloves', share: 0.1, drift: -0.07 }] },
  { name: 'First aid stock', monthlyBudget: 950, deviation: { month: 0.006, quarter: 0.018, ytd: -0.004 }, lines: [{ name: 'Dressings', share: 0.4, drift: 0.02 }, { name: 'Oxygen cylinders', share: 0.4, drift: 0.01 }, { name: 'Thermal blankets', share: 0.2, drift: -0.02 }] },
  { name: 'Station house upkeep', monthlyBudget: 2250, deviation: { month: 0.061, quarter: 0.083, ytd: 0.047 }, lines: [{ name: 'Heating', share: 0.4, drift: 0.12 }, { name: 'Roof repairs', share: 0.35, drift: 0.09 }, { name: 'Water and rates', share: 0.25, drift: 0 }] },
  { name: 'Crew training', monthlyBudget: 1700, deviation: { month: -0.158, quarter: -0.092, ytd: -0.066 }, lines: [{ name: 'Sea survival course', share: 0.45, drift: -0.14 }, { name: 'Radio certificates', share: 0.3, drift: -0.18 }, { name: 'Night exercise costs', share: 0.25, drift: -0.08 }] },
  { name: 'Fundraising costs', monthlyBudget: 800, deviation: { month: 0.023, quarter: -0.047, ytd: 0.012 }, lines: [{ name: 'Collection tins', share: 0.3, drift: 0.04 }, { name: 'Open day supplies', share: 0.5, drift: 0.03 }, { name: 'Printing', share: 0.2, drift: -0.02 }] },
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

/** Compact pounds: £1.37M above a million, £833.9k above a thousand. */
export function compactMoney(value: number): string {
  const abs = Math.abs(value)
  if (abs >= 1_000_000) return `£${(abs / 1_000_000).toFixed(2)}M`
  if (abs >= 1000) return `£${(abs / 1000).toFixed(1)}k`
  return `£${Math.round(abs)}`
}

export type Standing = 'over' | 'under' | 'plan'
/** Within one percent of budget counts as on plan. */
export function standing(actual: number, budget: number): { standing: Standing; percent: number } {
  const percent = budget ? ((actual - budget) / budget) * 100 : 0
  return { standing: Math.abs(percent) <= 1 ? 'plan' : percent > 0 ? 'over' : 'under', percent }
}
