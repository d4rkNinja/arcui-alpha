'use client'
import { AnimatePresence, LayoutGroup, motion } from 'motion/react'
import { useState } from 'react'
import { transitions, fade } from '../../design-system/motion/presets'
import { kit, Panel } from '../../components/kit/kit'
import { ComparisonChart } from '../../components/charts/comparison-chart/comparison-chart'
import { Sparkline } from '../../components/charts/sparkline/sparkline'
import { Button } from '../../components/actions/button/button'
import { months, sampleSeries } from '../../components/charts/core/sample'

const kpis = [{ name: 'Revenue', data: sampleSeries[0].values }, { name: 'Pipeline', data: sampleSeries[1].values }, { name: 'Retention', data: sampleSeries[2].values }]

/** Cards that expand into a detail chart with comparison and a breakdown, then fold back. */
export function KpiDrilldown() {
  const [open, setOpen] = useState<string | null>(null)
  const k = kpis.find((x) => x.name === open)
  return (
    <LayoutGroup>
      <AnimatePresence mode="popLayout" initial={false}>
        {k ? (
          <motion.div key="detail" layoutId={`kpi-${k.name}`} transition={transitions.layout}>
            <Panel title={k.name} actions={<Button size="sm" variant="secondary" onClick={() => setOpen(null)}>Back</Button>}>
              <ComparisonChart labels={months} current={{ name: 'This year', values: k.data }} previous={{ name: 'Last year', values: k.data.map((v, i) => Math.round(v * 0.82 + (i % 3))) }} />
              <table className={kit.table}><thead><tr><th>Quarter</th><th>Total</th></tr></thead><tbody>{[0, 1, 2, 3].map((q) => <tr key={q}><td>Q{q + 1}</td><td>{k.data.slice(q * 3, q * 3 + 3).reduce((a, b) => a + b, 0)}</td></tr>)}</tbody></table>
            </Panel>
          </motion.div>
        ) : (
          <motion.div key="cards" className={kit.grid} {...fade}>
            {kpis.map((x) => <motion.button key={x.name} layoutId={`kpi-${x.name}`} transition={transitions.layout} type="button" className={kit.panel} onClick={() => setOpen(x.name)} style={{ textAlign: 'start', cursor: 'pointer' }}><span className={kit.muted}>{x.name}</span><span className={kit.title}>{x.data[x.data.length - 1]}</span><Sparkline data={x.data} label={x.name} interactive={false} /></motion.button>)}
          </motion.div>
        )}
      </AnimatePresence>
    </LayoutGroup>
  )
}
