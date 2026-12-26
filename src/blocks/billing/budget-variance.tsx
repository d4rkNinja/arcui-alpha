'use client'
import { ChevronDown } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useId, useState } from 'react'
import { collapse, fade, transitions } from '../../design-system/motion/presets'
import { stagger } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import { InlineCounter } from '../../components/kit/kit'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { TextMorph } from '../../components/typography/text-morph/text-morph'
import { compactMoney, figures, periodLabels, sampleDepartments, standing, type BudgetDepartment, type BudgetPeriod, type Figures } from './budget-variance-data'
import s from './budget-variance.module.css'

export type { BudgetDepartment, BudgetLine, BudgetPeriod } from './budget-variance-data'

export type BudgetVarianceProps = {
  /** Departments with a monthly budget, a deviation per period and optional line items. */
  departments?: BudgetDepartment[]
  /** Heading. */
  title?: string
  /** Period shown on first render. */
  defaultPeriod?: BudgetPeriod
  /** Called when the period changes. */
  onPeriodChange?: (period: BudgetPeriod) => void
  /** Class on the root section. */
  className?: string
}

/** The track runs to 130 percent of budget. */
const SCALE = 1.3
const MARKER = 100 / SCALE

const periodOptions: { value: BudgetPeriod; label: string }[] = [{ value: 'month', label: 'Month' }, { value: 'quarter', label: 'Quarter' }, { value: 'ytd', label: 'Year to date' }]
const standingText = { over: 'over', under: 'under', plan: 'on plan' } as const

/** Actual against budget: a bar to the budget marker, red beyond it, over a band of 90 to 110 percent. */
function Bullet({ budget, actual, index, small }: { budget: number; actual: number; index: number; small?: boolean }) {
  const reduced = useReducedMotion()
  const ratio = budget ? actual / budget : 0
  const blue = Math.min(ratio, 1) / SCALE
  const over = Math.max(0, Math.min(ratio, SCALE) - 1) / (SCALE - 1)
  const delay = reduced ? 0 : index * stagger.item
  const move = reduced ? { duration: 0 } : { ...transitions.chart, delay }
  return (
    <span className={s.track} data-small={small || undefined} role="img" aria-label={`Actual is ${Math.round(ratio * 100)} percent of budget`}>
      <span className={s.band} aria-hidden="true" />
      <motion.span className={s.actual} aria-hidden="true" initial={reduced ? false : { scaleX: 0 }} animate={{ scaleX: blue }} transition={move} />
      <span className={s.overWrap} aria-hidden="true"><motion.span className={s.over} initial={reduced ? false : { scaleX: 0 }} animate={{ scaleX: over }} transition={move} /></span>
      <span className={s.marker} aria-hidden="true" />
    </span>
  )
}

function Variance({ actual, budget }: { actual: number; budget: number }) {
  const diff = actual - budget
  const { standing: tone, percent } = standing(actual, budget)
  const abs = Math.abs(diff)
  const big = abs >= 1000
  const sign = diff < 0 ? '−' : '+'
  const pct = `${percent < 0 ? '−' : '+'}${Math.abs(percent).toFixed(1)}% ${standingText[tone]}`
  return (
    <span className={s.variance} data-tone={tone}>
      <span className={s.amount}><InlineCounter value={big ? abs / 1000 : abs} decimals={big ? 1 : 0} prefix={`${sign}$`} suffix={big ? 'k' : ''} /></span>
      <span className={s.percent}><TextMorph>{pct}</TextMorph></span>
    </span>
  )
}

function Amounts({ actual, budget }: { actual: number; budget: number }) {
  return <TextMorph className={s.of}>{`${compactMoney(actual)} of ${compactMoney(budget)}`}</TextMorph>
}

/** Budget against actual as bullet bars with variance, three periods and a line item drill down. Sample figures are fictional. */
export function BudgetVariance({ departments = sampleDepartments, title = 'Budget vs actual', defaultPeriod = 'month', onPeriodChange, className }: BudgetVarianceProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const [period, setPeriod] = useState<BudgetPeriod>(defaultPeriod)
  const [open, setOpen] = useState<string | null>(null)
  const rows = departments.map((d) => figures(d, period))
  const total: Figures = { name: 'Total operating spend', budget: rows.reduce((a, r) => a + r.budget, 0), actual: rows.reduce((a, r) => a + r.actual, 0) }

  return (
    <section className={`${s.root} ${className ?? ''}`} aria-labelledby={`${uid}-t`}>
      <header className={s.header}>
        <div className={s.titles}>
          <h2 id={`${uid}-t`} className={s.title}>{title}</h2>
          <p className={s.period}><TextMorph>{periodLabels[period]}</TextMorph></p>
        </div>
        <SegmentedControl label="Period" value={period} onValueChange={(v) => { setPeriod(v as BudgetPeriod); setOpen(null); onPeriodChange?.(v as BudgetPeriod) }} options={periodOptions} />
      </header>

      <div className={s.axis} aria-hidden="true">
        <span style={{ left: 0 }}>0%</span>
        <span style={{ left: `${MARKER / 2}%` }} data-centre="">50%</span>
        <span style={{ left: `${MARKER}%` }} data-centre="">100%</span>
      </div>

      <div className={s.total}>
        <div className={s.rowTop}>
          <div className={s.name}><span className={s.label}>{total.name}</span><Amounts actual={total.actual} budget={total.budget} /></div>
          <Variance actual={total.actual} budget={total.budget} />
        </div>
        <Bullet budget={total.budget} actual={total.actual} index={0} />
      </div>

      <ul className={s.list}>
        {rows.map((r, i) => {
          const expanded = open === r.name
          const panel = `${uid}-${i}`
          return (
            <li key={r.name} className={s.item}>
              <button type="button" className={s.row} aria-expanded={expanded} aria-controls={panel} onClick={() => setOpen(expanded ? null : r.name)}>
                <span className={s.rowTop}>
                  <span className={s.name}>
                    <span className={s.lead}><img className={s.orb} src={v2Avatar(r.name)} alt="" /><span className={s.label}>{r.name}</span></span>
                    <Amounts actual={r.actual} budget={r.budget} />
                  </span>
                  <span className={s.right}>
                    <Variance actual={r.actual} budget={r.budget} />
                    <motion.span className={s.chevron} animate={{ rotate: expanded ? 180 : 0 }} transition={reduced ? { duration: 0 } : transitions.spring} aria-hidden="true"><ChevronDown size={16} /></motion.span>
                  </span>
                </span>
                <Bullet budget={r.budget} actual={r.actual} index={i + 1} />
              </button>
              <AnimatePresence initial={false}>
                {expanded && (
                  <motion.div id={panel} className={s.detailWrap} style={{ overflow: 'hidden' }} {...(reduced ? fade : collapse)}>
                    <ul className={s.detail} aria-label={`${r.name} line items`}>
                      {r.lines.map((l, li) => (
                        <li key={l.name} className={s.line}>
                          <span className={s.lineTop}><span className={s.lineName}>{l.name}</span><span className={s.lineNums}><Amounts actual={l.actual} budget={l.budget} /><Variance actual={l.actual} budget={l.budget} /></span></span>
                          <Bullet budget={l.budget} actual={l.actual} index={li} small />
                        </li>
                      ))}
                    </ul>
                  </motion.div>
                )}
              </AnimatePresence>
            </li>
          )
        })}
      </ul>

      <ul className={s.legend} aria-label="Legend">
        <li><span className={s.keyActual} aria-hidden="true" />Actual</li>
        <li><span className={s.keyBudget} aria-hidden="true" />Budget</li>
        <li><span className={s.keyOver} aria-hidden="true" />Over budget</li>
        <li><span className={s.keyBand} aria-hidden="true" />90 to 110% of budget</li>
      </ul>
    </section>
  )
}
