'use client'
import { motion } from 'motion/react'
import { useState } from 'react'
import { transitions } from '../../design-system/motion/presets'
import { kit, Panel, Step } from '../../components/kit/kit'
import { CartesianChart } from '../../components/charts/core/cartesian'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'

const cohorts = ['Jan', 'Feb', 'Mar', 'Apr', 'May']
const weeks = ['W0', 'W1', 'W2', 'W3', 'W4']
const table = (boost: number) => cohorts.map((_, c) => weeks.map((__, w) => (w <= cohorts.length - 1 - c ? Math.min(100, w === 0 ? 100 : Math.round(62 * Math.pow(0.86, w - 1) + c * 3 + boost)) : null)))
const segments: Record<string, number> = { All: 0, Teams: 12, Solo: -9 }

/** A retention triangle that switches to curves and re-shades by segment. */
export function CohortRetention() {
  const [view, setView] = useState('table')
  const [segment, setSegment] = useState('All')
  const data = table(segments[segment])
  return (
    <Panel title="Retention">
      <SegmentedControl label="Segment" value={segment} onValueChange={setSegment} options={Object.keys(segments).map((s) => ({ value: s, label: s }))} />
      <SegmentedControl label="View" value={view} onValueChange={setView} options={[{ value: 'table', label: 'Triangle' }, { value: 'curves', label: 'Curves' }]} />
      <Step id={view}>
        {view === 'table' ? (
          <div className={kit.scroll} tabIndex={0} role="region" aria-label="Cohort table">
            <table className={kit.table}>
              <thead><tr><th>Cohort</th>{weeks.map((w) => <th key={w}>{w}</th>)}</tr></thead>
              <tbody>{data.map((row, c) => <tr key={c}><th scope="row">{cohorts[c]}</th>{row.map((v, w) => <motion.td key={w} initial={false} animate={{ backgroundColor: v === null ? 'rgba(0,0,0,0)' : `color-mix(in oklab, var(--series-1) ${Math.round(v * 0.35)}%, var(--surface))` }} transition={transitions.chart}>{v === null ? '' : `${v}%`}</motion.td>)}</tr>)}</tbody>
            </table>
          </div>
        ) : (
          <CartesianChart title="Retention curves" labels={weeks} format={(v) => `${v}%`} series={data.slice(0, 3).map((row, c) => ({ name: cohorts[c], values: row.map((v) => v ?? 0), type: 'line' }))} />
        )}
      </Step>
    </Panel>
  )
}
