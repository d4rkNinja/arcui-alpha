'use client'
import { ChevronDown } from 'lucide-react'
import { motion } from 'motion/react'
import { useId, useState } from 'react'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { Collapse, InlineCounter, Swap } from '../../components/kit/kit'
import { TextMorph } from '../../components/typography/text-morph/text-morph'
import { GlideHighlight } from '../../design-system/motion/indicator'
import { transitions } from '../../design-system/motion/presets'
import { iconSize, stagger } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { compactMoney, figures, periodLabels, sampleDepartments, standing, type BudgetDepartment, type BudgetPeriod, type Figures, type Standing } from './budget-variance-data'
import s from './budget-variance.module.css'

export type { BudgetDepartment, BudgetLine, BudgetPeriod } from './budget-variance-data'

export type BudgetVarianceProps = {
  /** Cost centres with a monthly budget, a deviation per period and optional line items. */
  departments?: BudgetDepartment[]
  /** Heading. */
  title?: string
  /** Period shown on first render. */
  defaultPeriod?: BudgetPeriod
  /** Called when the period changes. */
  onPeriodChange?: (period: BudgetPeriod) => void
  /** Currency symbol placed before every amount. */
  currency?: string
  /** Class on the root section. */
  className?: string
}

const periodOptions: { value: BudgetPeriod; label: string }[] = [{ value: 'month', label: 'Month' }, { value: 'quarter', label: 'Quarter' }, { value: 'ytd', label: 'Year to date' }]
const standingText: Record<Standing, string> = { over: 'over', under: 'under', plan: 'on plan' }
/** The band either side of the budget that counts as tolerable, as a share of budget. */
const TOLERANCE = 0.1

/** A bullet chart: actual spend as a bar, the budget as a tick, a tolerance band behind, and anything past the tick in the danger colour. */
function Bullet({ actual, budget, domain, index, small }: Figures & { domain: number; index: number; small?: boolean }) {
  const reduced = useReducedMotion()
  const ratio = budget ? actual / budget : 0
  const at = 1 / domain
  const move = reduced ? { duration: 0 } : { ...transitions.chart, delay: index * stagger.item }
  return (
    <span className={s.bullet} data-small={small || undefined} role="img" aria-label={`${Math.round(ratio * 100)} percent of budget used`}>
      <span className={s.band} aria-hidden="true" style={{ left: `${(1 - TOLERANCE) * at * 100}%`, width: `${TOLERANCE * 2 * at * 100}%` }} />
      <motion.span className={s.fill} aria-hidden="true" initial={reduced ? false : { scaleX: 0 }} animate={{ scaleX: Math.min(ratio, 1) / domain }} transition={move} />
      <motion.span className={s.excess} aria-hidden="true" style={{ left: `${at * 100}%` }} initial={reduced ? false : { scaleX: 0 }} animate={{ scaleX: Math.max(0, ratio - 1) / domain }} transition={move} />
      <span className={s.tick} aria-hidden="true" style={{ left: `${at * 100}%` }} />
    </span>
  )
}

function Variance({ actual, budget, currency }: { actual: number; budget: number; currency: string }) {
  const diff = actual - budget
  const { standing: tone, percent } = standing(actual, budget)
  const abs = Math.abs(diff)
  const thousands = abs >= 1000
  const sign = diff < 0 ? '−' : '+'
  return (
    <span className={s.variance} data-tone={tone}>
      <span className={s.delta}><InlineCounter value={thousands ? abs / 1000 : abs} decimals={thousands ? 1 : 0} prefix={`${sign}${currency}`} suffix={thousands ? 'k' : ''} /></span>
      <span className={s.sub}><TextMorph>{`${Math.abs(percent).toFixed(1)}% ${standingText[tone]}`}</TextMorph></span>
    </span>
  )
}

/** Actual against budgeted spend by cost centre, as aligned bullet charts with a period switch and line items that open in place. Sample figures. */
export function BudgetVariance({ departments = sampleDepartments, title = 'Budget vs actual', defaultPeriod = 'month', onPeriodChange, currency = '$', className }: BudgetVarianceProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const [period, setPeriod] = useState<BudgetPeriod>(defaultPeriod)
  const [open, setOpen] = useState<string | null>(null)
  const rows = departments.map((d) => figures(d, period))
  const total: Figures = { name: 'Total operating spend', budget: rows.reduce((a, r) => a + r.budget, 0), actual: rows.reduce((a, r) => a + r.actual, 0) }
  const all = [...rows, ...rows.flatMap((r) => r.lines)]
  // One scale for every bar: wide enough for the worst overrun, never tighter than 125 percent of budget.
  const domain = Math.max(1.25, ...all.map((r) => (r.budget ? Math.ceil((r.actual / r.budget) * 20) / 20 : 0)))
  const amounts = (f: Figures) => `${compactMoney(f.actual, currency)} of ${compactMoney(f.budget, currency)}`

  const choose = (value: BudgetPeriod) => { setPeriod(value); onPeriodChange?.(value) }

  return (
    <section className={[s.root, className].filter(Boolean).join(' ')} aria-labelledby={`${uid}-t`}>
      <header className={s.header}>
        <div>
          <h2 id={`${uid}-t`} className={s.title}>{title}</h2>
          <p className={s.period}><Swap id={period}>{`${periodLabels[period]}. Sample figures.`}</Swap></p>
        </div>
        <SegmentedControl className={s.switch} label="Period" options={periodOptions} value={period} onValueChange={(v) => choose(v as BudgetPeriod)} />
      </header>

      {rows.length > 0 && <div className={s.summary}>
        <div className={s.total}>
          <span className={s.label}>{total.name}</span>
          <span className={s.headline}><InlineCounter value={total.actual / (total.actual >= 1_000_000 ? 1_000_000 : 1000)} decimals={total.actual >= 1_000_000 ? 2 : 1} prefix={currency} suffix={total.actual >= 1_000_000 ? 'M' : 'k'} /></span>
          <span className={s.sub}><TextMorph>{`of ${compactMoney(total.budget, currency)} budgeted`}</TextMorph></span>
        </div>
        <Variance actual={total.actual} budget={total.budget} currency={currency} />
        <span className={s.summaryBar}><Bullet {...total} domain={domain} index={0} /></span>
      </div>}

      {rows.length === 0 && <p className={s.empty}>No cost centres yet. Add a department to compare spend with its budget.</p>}

      <ul className={s.list}>
        <GlideHighlight hover="li > button" className={s.highlight} />
        {rows.map((r, i) => {
          const expanded = open === r.name
          const panel = `${uid}-${i}`
          return (
            <li key={r.name} className={s.item}>
              {/* reuse-ok: the whole ledger row, with its own grid of name, bar and figures, is one disclosure hit area */}
              <button type="button" className={`${s.grid} ${s.row}`} aria-expanded={expanded} aria-controls={expanded ? panel : undefined} onClick={() => setOpen(expanded ? null : r.name)}>
                <span className={s.name}>
                  <span className={s.label}>{r.name}</span>
                  <span className={s.sub}><TextMorph>{amounts(r)}</TextMorph></span>
                </span>
                <span className={s.bar}><Bullet {...r} domain={domain} index={i + 1} /></span>
                <Variance actual={r.actual} budget={r.budget} currency={currency} />
                <motion.span className={s.chevron} initial={false} animate={{ rotate: expanded ? 180 : 0 }} transition={reduced ? { duration: 0 } : transitions.spring} aria-hidden="true"><ChevronDown size={iconSize.md} /></motion.span>
              </button>
              <Collapse open={expanded} id={panel}>
                <ul className={s.detail} aria-label={`${r.name} line items`}>
                  {r.lines.map((l, li) => (
                    <li key={l.name} className={`${s.grid} ${s.line}`}>
                      <span className={s.name}>
                        <span>{l.name}</span>
                        <span className={s.sub}>{amounts(l)}</span>
                      </span>
                      <span className={s.bar}><Bullet {...l} domain={domain} index={li} small /></span>
                      <Variance actual={l.actual} budget={l.budget} currency={currency} />
                    </li>
                  ))}
                </ul>
              </Collapse>
            </li>
          )
        })}
      </ul>

      <ul className={s.legend} aria-label="Legend">
        <li data-key="actual">Actual</li>
        <li data-key="budget">Budget</li>
        <li data-key="over">Over budget</li>
        <li data-key="band">Within {Math.round(TOLERANCE * 100)}% of budget</li>
      </ul>
    </section>
  )
}
