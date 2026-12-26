'use client'
import { motion } from 'motion/react'
import { useState } from 'react'
import { transitions } from '../../design-system/motion/presets'
import { kit, Panel, Row } from '../../components/kit/kit'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'

const tiles: Record<string, [string, number, number][]> = {
  Europe: [['NO', 1, 0], ['SE', 2, 0], ['FI', 3, 0], ['UK', 0, 1], ['DE', 2, 1], ['PL', 3, 1], ['FR', 1, 2], ['CH', 2, 2], ['ES', 0, 3], ['IT', 2, 3]],
  Americas: [['CA', 1, 0], ['US', 1, 1], ['MX', 1, 2], ['CO', 2, 3], ['PE', 1, 4], ['BR', 3, 4], ['CL', 2, 5], ['AR', 3, 5]],
}
const value = (code: string, metric: string) => ((code.charCodeAt(0) * (metric === 'revenue' ? 7 : 13) + code.charCodeAt(1) * 3) % 90) + 10

/** A tile map shading each region on a stepped scale, synced with a ranked list. */
export function RegionMap() {
  const [area, setArea] = useState('Europe')
  const [metric, setMetric] = useState('revenue')
  const [hover, setHover] = useState('')
  const ranked = [...tiles[area]].sort((a, b) => value(b[0], metric) - value(a[0], metric))
  const shade = (v: number) => `color-mix(in oklab, var(--series-1) ${Math.ceil(v / 20) * 8}%, var(--surface-muted))`
  return (
    <Panel title="Regions" actions={<Row wrap><SegmentedControl label="Area" value={area} onValueChange={setArea} options={Object.keys(tiles).map((k) => ({ value: k, label: k }))} /><SegmentedControl label="Metric" value={metric} onValueChange={setMetric} options={[{ value: 'revenue', label: 'Revenue' }, { value: 'growth', label: 'Growth' }]} /></Row>}>
      <div className={kit.split} style={{ ['--split-a' as string]: '2fr' }}>
        <div role="group" aria-label={`${area} by ${metric}`} style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 'var(--space-1)', alignContent: 'start' }}>
          {tiles[area].map(([code, x, y]) => <motion.button key={code} layout type="button" aria-label={`${code}: ${value(code, metric)}`} onPointerEnter={() => setHover(code)} onFocus={() => setHover(code)} onPointerLeave={() => setHover('')} animate={{ backgroundColor: shade(value(code, metric)), scale: hover === code ? 1.1 : 1 }} transition={transitions.chart} className={kit.bare} style={{ gridColumn: x + 1, gridRow: y + 1, aspectRatio: '1', textAlign: 'center', borderRadius: 'var(--radius-control)' }}>{code}</motion.button>)}
        </div>
        <ol className={kit.list}>{ranked.map(([code]) => <motion.li layout key={code} transition={transitions.layout} className={kit.row} style={{ fontWeight: hover === code ? 500 : 400 }} onPointerEnter={() => setHover(code)}><span className={kit.grow}>{code}</span><span className={kit.num}>{value(code, metric)}</span></motion.li>)}</ol>
      </div>
    </Panel>
  )
}
