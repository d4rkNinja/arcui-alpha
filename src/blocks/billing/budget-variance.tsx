'use client'
import { ChevronDown } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useId, useRef, useState, type KeyboardEvent } from 'react'
import { collapse, fade, transitions } from '../../design-system/motion/presets'
import { iconSize, stagger } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { InlineCounter } from '../../components/kit/kit'
import { TextMorph } from '../../components/typography/text-morph/text-morph'
import { centreArt } from './budget-variance-art'
import { compactMoney, figures, periodLabels, sampleDepartments, standing, type BudgetDepartment, type BudgetPeriod, type Figures } from './budget-variance-data'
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
  /** Class on the root section. */
  className?: string
}

const periodOptions: { value: BudgetPeriod; label: string }[] = [{ value: 'month', label: 'Latest month' }, { value: 'quarter', label: 'Past quarter' }, { value: 'ytd', label: 'Year to date' }]
const standingText = { over: 'above plan', under: 'below plan', plan: 'on plan' } as const

/** Round the widest swing up to a multiple of five percent so every bar and dot shares one scale. */
function scaleFor(percents: number[]): number {
  const widest = Math.max(0, ...percents.map((p) => Math.abs(p)))
  return Math.max(10, Math.ceil(widest / 5) * 5)
}

/** A diverging bar from a centre line: right when spend is above plan, left when below. */
function Swing({ percent, domain, index, tone }: { percent: number; domain: number; index: number; tone: 'over' | 'under' | 'plan' }) {
  const reduced = useReducedMotion()
  const share = Math.min(1, Math.abs(percent) / domain)
  const move = reduced ? { duration: 0 } : { ...transitions.chart, delay: index * stagger.item }
  const label = tone === 'plan' ? 'Spend is on plan' : `Spend is ${Math.abs(percent).toFixed(1)} percent ${standingText[tone]}`
  return (
    <span className={s.swing} data-tone={tone} role="img" aria-label={label}>
      <span className={`${s.half} ${s.halfLow}`} aria-hidden="true">
        <motion.span className={`${s.fill} ${s.fillLow}`} initial={reduced ? false : { scaleX: 0 }} animate={{ scaleX: percent < 0 ? share : 0 }} transition={move} />
      </span>
      <span className={`${s.half} ${s.halfHigh}`} aria-hidden="true">
        <motion.span className={`${s.fill} ${s.fillHigh}`} initial={reduced ? false : { scaleX: 0 }} animate={{ scaleX: percent > 0 ? share : 0 }} transition={move} />
      </span>
      <span className={s.zero} aria-hidden="true" />
    </span>
  )
}

/** One dot on the same scale, for line items. */
function Dot({ percent, domain, index, tone }: { percent: number; domain: number; index: number; tone: 'over' | 'under' | 'plan' }) {
  const reduced = useReducedMotion()
  const at = 50 + Math.max(-1, Math.min(1, percent / domain)) * 50
  const move = reduced ? { duration: 0 } : { ...transitions.chart, delay: index * stagger.item }
  const label = tone === 'plan' ? 'Spend is on plan' : `Spend is ${Math.abs(percent).toFixed(1)} percent ${standingText[tone]}`
  return (
    <span className={s.dots} data-tone={tone} role="img" aria-label={label}>
      <span className={s.zero} aria-hidden="true" />
      <motion.span className={s.dot} aria-hidden="true" initial={reduced ? false : { left: '50%' }} animate={{ left: `${at}%` }} transition={move} />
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
      <span className={s.amount}><InlineCounter value={big ? abs / 1000 : abs} decimals={big ? 1 : 0} prefix={`${sign}£`} suffix={big ? 'k' : ''} /></span>
      <span className={s.percent}><TextMorph>{pct}</TextMorph></span>
    </span>
  )
}

function Amounts({ actual, budget }: { actual: number; budget: number }) {
  return <TextMorph className={s.of}>{`${compactMoney(actual)} spent, ${compactMoney(budget)} planned`}</TextMorph>
}

/** Budget against spend for a lifeboat station: cost centres ranked by how far they drifted, a diverging bar around a plan line, a dot per line item on the same scale, and a period switch beside the title. Sample figures are fictional. */
export function BudgetVariance({ departments = sampleDepartments, title = 'Where spend left the plan', defaultPeriod = 'month', onPeriodChange, className }: BudgetVarianceProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const [period, setPeriod] = useState<BudgetPeriod>(defaultPeriod)
  const [open, setOpen] = useState<string | null>(null)
  const periodButtons = useRef<Array<HTMLButtonElement | null>>([])
  const rows = departments.map((d) => figures(d, period))
  const total: Figures = { name: 'Whole station', budget: rows.reduce((a, r) => a + r.budget, 0), actual: rows.reduce((a, r) => a + r.actual, 0) }
  const ranked = [...rows].sort((a, b) => Math.abs(standing(b.actual, b.budget).percent) - Math.abs(standing(a.actual, a.budget).percent))
  const domain = scaleFor([...rows.map((r) => standing(r.actual, r.budget).percent), ...rows.flatMap((r) => r.lines.map((l) => standing(l.actual, l.budget).percent))])
  const totalStanding = standing(total.actual, total.budget)

  const choose = (value: BudgetPeriod) => { setPeriod(value); setOpen(null); onPeriodChange?.(value) }
  const periodKey = (e: KeyboardEvent, index: number) => {
    const step = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 0
    if (!step) return
    e.preventDefault()
    const next = (index + step + periodOptions.length) % periodOptions.length
    choose(periodOptions[next].value)
    periodButtons.current[next]?.focus()
  }

  return (
    <section data-house="" className={`${s.root} ${className ?? ''}`} aria-labelledby={`${uid}-t`}>
      <header className={s.header}>
        <div className={s.heading}>
          <h2 id={`${uid}-t`} className={s.title}>{title}</h2>
          <p className={s.period}><TextMorph>{periodLabels[period]}</TextMorph></p>
        </div>
        <div className={s.periods} role="radiogroup" aria-label="Period">
          {periodOptions.map((o, i) => (
            <button key={o.value} ref={(el) => { periodButtons.current[i] = el }} type="button" role="radio" aria-checked={period === o.value} tabIndex={period === o.value ? 0 : -1} className={s.periodButton} onClick={() => choose(o.value)} onKeyDown={(e) => periodKey(e, i)}>{o.label}</button>
          ))}
        </div>
      </header>

      <div className={`${s.grid} ${s.summary}`}>
        <span className={s.cName}><span className={s.label}>{total.name}</span></span>
        <span className={s.cOf}><Amounts actual={total.actual} budget={total.budget} /></span>
        <span className={s.cBar}><Swing percent={totalStanding.percent} domain={domain} index={rows.length} tone={totalStanding.standing} /></span>
        <span className={s.cVar}><Variance actual={total.actual} budget={total.budget} /></span>
      </div>

      <ul className={s.list}>
        {ranked.map((r, i) => {
          const expanded = open === r.name
          const panel = `${uid}-${i}`
          const st = standing(r.actual, r.budget)
          return (
            <li key={r.name} className={s.item}>
              <button type="button" className={`${s.grid} ${s.row}`} aria-expanded={expanded} aria-controls={panel} onClick={() => setOpen(expanded ? null : r.name)}>
                <span className={s.cName}>
                  <motion.span className={s.chevron} animate={{ rotate: expanded ? 180 : 0 }} transition={reduced ? { duration: 0 } : transitions.spring} aria-hidden="true"><ChevronDown size={iconSize.md} /></motion.span>
                  <img className={s.badge} src={centreArt(r.name)} alt="" />
                  <span className={s.label}>{r.name}</span>
                </span>
                <span className={s.cOf}><Amounts actual={r.actual} budget={r.budget} /></span>
                <span className={s.cBar}><Swing percent={st.percent} domain={domain} index={i} tone={st.standing} /></span>
                <span className={s.cVar}><Variance actual={r.actual} budget={r.budget} /></span>
              </button>
              <AnimatePresence initial={false}>
                {expanded && (
                  <motion.div id={panel} className={s.detailWrap} style={{ overflow: 'hidden' }} {...(reduced ? fade : collapse)}>
                    <ul className={s.detail} aria-label={`${r.name} line items`}>
                      {r.lines.map((l, li) => {
                        const ls = standing(l.actual, l.budget)
                        return (
                          <li key={l.name} className={`${s.grid} ${s.line}`}>
                            <span className={s.lineName}>{l.name}</span>
                            <span className={s.cOf}><Amounts actual={l.actual} budget={l.budget} /></span>
                            <span className={s.cBar}><Dot percent={ls.percent} domain={domain} index={li} tone={ls.standing} /></span>
                            <span className={s.cVar}><Variance actual={l.actual} budget={l.budget} /></span>
                          </li>
                        )
                      })}
                    </ul>
                  </motion.div>
                )}
              </AnimatePresence>
            </li>
          )
        })}
      </ul>

      <p className={s.note}>
        <span>Centre line is the plan. Bars and dots run up to {domain}% either way.</span>
        <span className={s.keys}>
          <span className={s.key} data-tone="over">Right: above plan</span>
          <span className={s.key} data-tone="under">Left: below plan</span>
        </span>
      </p>
    </section>
  )
}
