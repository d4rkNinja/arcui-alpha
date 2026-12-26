'use client'
import { motion } from 'motion/react'
import { useState } from 'react'
import { transitions } from '../../design-system/motion/presets'
import { money } from '../../utilities/cx'
import { Collapse, kit, Panel, Pill, Row } from '../../components/kit/kit'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'

const departments = [{ name: 'Engineering', budget: 120, actual: 131, lines: ['Cloud 64', 'Tools 27', 'Contractors 40'] }, { name: 'Marketing', budget: 80, actual: 66, lines: ['Ads 40', 'Events 26'] }, { name: 'Operations', budget: 45, actual: 44, lines: ['Office 30', 'Travel 14'] }]
const factor: Record<string, number> = { month: 1, quarter: 3, ytd: 7 }

/** Budget against actual as bullet bars with favourable variance, periods and drill down. */
export function BudgetVariance() {
  const [period, setPeriod] = useState('month')
  const [open, setOpen] = useState('')
  const k = factor[period] * 1000
  const max = Math.max(...departments.map((d) => Math.max(d.actual, d.budget)))
  const total = departments.reduce((a, d) => a + d.budget - d.actual, 0) * k
  return (
    <Panel title="Budget variance" actions={<SegmentedControl label="Period" value={period} onValueChange={setPeriod} options={[{ value: 'month', label: 'Month' }, { value: 'quarter', label: 'Quarter' }, { value: 'ytd', label: 'Year' }]} />}>
      {departments.map((d) => {
        const variance = (d.budget - d.actual) * k
        return (
          <div key={d.name}>
            <button type="button" className={kit.choice} aria-expanded={open === d.name} onClick={() => setOpen(open === d.name ? '' : d.name)}>
              <span style={{ width: '7rem' }}>{d.name}</span>
              <span className={kit.grow} style={{ position: 'relative', height: 'var(--space-3)' }}>
                <motion.span key={period} initial={{ scaleX: 0 }} animate={{ scaleX: d.actual / max }} transition={transitions.chart} style={{ position: 'absolute', inset: 0, transformOrigin: 'left', background: variance < 0 ? 'var(--danger)' : 'var(--series-1)', borderRadius: 'var(--radius-pill)' }} />
                <span aria-hidden="true" style={{ position: 'absolute', insetBlock: 'calc(var(--space-1) * -1)', left: `${(d.budget / max) * 100}%`, width: '2px', background: 'var(--foreground)' }} />
              </span>
              <Pill tone={variance < 0 ? 'danger' : 'success'}>{variance < 0 ? 'Over ' : 'Under '}{money(Math.abs(variance))}</Pill>
            </button>
            <Collapse open={open === d.name}><ul className={kit.tile} style={{ listStyle: 'none' }}>{d.lines.map((l) => <li key={l}>{l}k per month</li>)}</ul></Collapse>
          </div>
        )
      })}
      <Row between><span>Total variance</span><span className={total < 0 ? kit.danger : kit.success}>{money(total)}</span></Row>
    </Panel>
  )
}
