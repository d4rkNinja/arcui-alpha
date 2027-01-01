import { cleanup, render } from '@testing-library/react'
import type { ReactElement } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ActivityHeatmap } from '../src/components/charts/activity-heatmap/activity-heatmap'
import { BarChart } from '../src/components/charts/bar-chart/bar-chart'
import { BrushChart } from '../src/components/charts/brush-chart/brush-chart'
import { CandlestickChart } from '../src/components/charts/candlestick-chart/candlestick-chart'
import { ComparisonChart } from '../src/components/charts/comparison-chart/comparison-chart'
import { CartesianChart } from '../src/components/charts/core/cartesian'
import { DonutChart } from '../src/components/charts/donut-chart/donut-chart'
import { FunnelChart } from '../src/components/charts/funnel-chart/funnel-chart'
import { Gauge } from '../src/components/charts/gauge/gauge'
import { HeatmapChart } from '../src/components/charts/heatmap-chart/heatmap-chart'
import { HorizonChart } from '../src/components/charts/horizon-chart/horizon-chart'
import { LineChart } from '../src/components/charts/line-chart/line-chart'
import { NetworkGraph } from '../src/components/charts/network-graph/network-graph'
import { ProportionBar } from '../src/components/charts/proportion-bar/proportion-bar'
import { RadarChart } from '../src/components/charts/radar-chart/radar-chart'
import { RadialChart } from '../src/components/charts/radial-chart/radial-chart'
import { Ridgeline } from '../src/components/charts/ridgeline/ridgeline'
import { SankeyChart } from '../src/components/charts/sankey-chart/sankey-chart'
import { SlopeChart } from '../src/components/charts/slope-chart/slope-chart'
import { SmallMultiplesChart } from '../src/components/charts/small-multiples-chart/small-multiples-chart'
import { Sparkline } from '../src/components/charts/sparkline/sparkline'
import { Streamgraph } from '../src/components/charts/streamgraph/streamgraph'
import { StreamingChart } from '../src/components/charts/streaming-chart/streaming-chart'
import { TimelineChart } from '../src/components/charts/timeline-chart/timeline-chart'
import { TraceWaterfall } from '../src/components/charts/trace-waterfall/trace-waterfall'
import { Treemap } from '../src/components/charts/treemap/treemap'
import { WaffleChart } from '../src/components/charts/waffle-chart/waffle-chart'
import { WaterfallChart } from '../src/components/charts/waterfall-chart/waterfall-chart'

afterEach(() => { cleanup(); vi.restoreAllMocks() })

const range = <T,>(n: number, f: (i: number) => T) => Array.from({ length: n }, (_, i) => f(i))
const BAD = /NaN|Infinity|undefined/

/** Every attribute that draws geometry must be a real number. */
function broken(container: HTMLElement) {
  const found: string[] = []
  for (const el of container.querySelectorAll('*')) {
    for (const a of el.getAttributeNames()) {
      if (!['d', 'x', 'y', 'x1', 'x2', 'y1', 'y2', 'cx', 'cy', 'r', 'width', 'height', 'transform', 'points', 'style', 'viewBox', 'aria-label'].includes(a)) continue
      const v = el.getAttribute(a)!
      if (BAD.test(v)) found.push(`${el.tagName} ${a}=${v.slice(0, 80)}`)
    }
  }
  if (BAD.test(container.textContent ?? '')) found.push(`text ${(container.textContent!.match(/.{0,30}(NaN|Infinity|undefined).{0,30}/) ?? [''])[0]}`)
  return found
}

type Kind = 'empty' | 'one' | 'zero' | 'large'
const size = (kind: Kind) => (kind === 'empty' ? 0 : kind === 'one' ? 1 : kind === 'zero' ? 4 : 600)
const val = (kind: Kind, i: number) => (kind === 'zero' ? 0 : 10 + (i % 37) * 3)
const DAY = 86_400_000
const iso = (i: number) => new Date(Date.UTC(2025, 0, 1) + i * DAY).toISOString().slice(0, 10)

const charts: Record<string, (kind: Kind) => ReactElement> = {
  'activity-heatmap': (k) => <ActivityHeatmap label="A" period="2025" days={range(k === 'large' ? 365 : size(k), (i) => ({ date: iso(i), count: val(k, i) }))} />,
  bar: (k) => <BarChart label="A" period="p" data={range(size(k), (i) => ({ key: `${i}`, label: `Item ${i}`, value: val(k, i) }))} />,
  brush: (k) => <BrushChart label="A" data={range(size(k), (i) => ({ date: Date.UTC(2025, 0, 1) + i * DAY, value: val(k, i) }))} />,
  candlestick: (k) => <CandlestickChart data={range(size(k), (i) => ({ label: `D${i}`, open: val(k, i), high: val(k, i) + 2, low: val(k, i), close: val(k, i) + 1, volume: val(k, i) }))} />,
  comparison: (k) => <ComparisonChart labels={range(size(k), (i) => `M${i}`)} current={{ name: 'Now', values: range(size(k), (i) => val(k, i)) }} previous={{ name: 'Before', values: range(size(k), (i) => val(k, i)) }} />,
  cartesian: (k) => <CartesianChart title="A" labels={range(size(k), (i) => `L${i}`)} series={[{ name: 'A', type: 'bar', values: range(size(k), (i) => val(k, i)) }, { name: 'B', type: 'area', values: range(size(k), (i) => val(k, i)) }]} />,
  donut: (k) => <DonutChart label="A" data={range(k === 'large' ? 60 : size(k), (i) => ({ key: `${i}`, label: `S${i}`, value: val(k, i) }))} />,
  funnel: (k) => <FunnelChart stages={range(k === 'large' ? 24 : size(k), (i) => ({ key: `${i}`, label: `S${i}`, value: k === 'zero' ? 0 : 1000 - i * 30 }))} />,
  gauge: (k) => <Gauge label="A" value={k === 'large' ? 1e9 : 0} max={k === 'zero' ? 0 : 100} />,
  heatmap: (k) => <HeatmapChart rows={range(k === 'large' ? 30 : size(k), (i) => `R${i}`)} columns={range(k === 'large' ? 24 : size(k), (i) => `C${i}`)} values={range(k === 'large' ? 30 : size(k), () => range(k === 'large' ? 24 : size(k), (i) => val(k, i)))} />,
  horizon: (k) => <HorizonChart labels={range(size(k), (i) => `${i}`)} series={range(k === 'large' ? 20 : size(k), (s) => ({ name: `S${s}`, values: range(size(k), (i) => val(k, i)) }))} />,
  line: (k) => <LineChart label="A" series={[{ key: 'a', label: 'A' }]} data={range(size(k), (i) => ({ key: `${i}`, label: `P${i}`, values: { a: val(k, i) } }))} />,
  network: (k) => <NetworkGraph nodes={range(k === 'large' ? 40 : size(k), (i) => ({ id: `N${i}`, group: i % 3, value: val(k, i) }))} links={range(k === 'large' ? 39 : Math.max(0, size(k) - 1), (i) => [`N${i}`, `N${i + 1}`, val(k, i)] as [string, string, number])} />,
  proportion: (k) => <ProportionBar parts={range(k === 'large' ? 30 : size(k), (i) => ({ name: `P${i}`, value: val(k, i) }))} />,
  radar: (k) => <RadarChart axes={range(k === 'large' ? 16 : Math.max(k === 'empty' ? 0 : 3, size(k)), (i) => ({ key: `${i}`, label: `Axis ${i}` }))} series={k === 'empty' ? [] : [{ key: 's', label: 'S', values: range(k === 'large' ? 16 : Math.max(3, size(k)), (i) => val(k, i)) }]} rivals={[]} />,
  radial: (k) => <RadialChart rings={range(k === 'large' ? 8 : size(k), (i) => ({ name: `R${i}`, value: val(k, i), max: k === 'zero' ? 0 : 500, unit: 'x' })) as never} />,
  ridgeline: (k) => <Ridgeline label="A" series={range(k === 'large' ? 20 : size(k), (s) => ({ id: `${s}`, label: `S${s}`, values: range(size(k), (i) => val(k, i)) }))} />,
  sankey: (k) => <SankeyChart nodes={range(size(k) ? Math.min(size(k), 30) + 1 : 0, (i) => ({ id: `${i}`, label: `N${i}` }))} links={range(size(k) ? Math.min(size(k), 30) : 0, (i) => ({ source: '0', target: `${i + 1}`, value: val(k, i) }))} />,
  slope: (k) => <SlopeChart label="A" startLabel="a" endLabel="b" data={range(k === 'large' ? 60 : size(k), (i) => ({ key: `${i}`, label: `S${i}`, start: val(k, i), end: val(k, i + 1) }))} />,
  'small-multiples': (k) => <SmallMultiplesChart panels={range(k === 'large' ? 30 : size(k), (i) => ({ name: `P${i}`, values: range(k === 'large' ? 200 : size(k), (j) => val(k, j)) }))} />,
  sparkline: (k) => <Sparkline label="A" data={range(size(k), (i) => val(k, i))} />,
  streamgraph: (k) => <Streamgraph label="A" series={[{ key: 'a', label: 'A' }, { key: 'b', label: 'B' }]} data={range(size(k), (i) => ({ key: `${i}`, label: `P${i}`, values: { a: val(k, i), b: val(k, i) } }))} />,
  streaming: (k) => <StreamingChart points={range(size(k), (i) => ({ t: 1_700_000_000_000 + i * 1000, value: val(k, i) }))} />,
  timeline: (k) => <TimelineChart tasks={range(k === 'large' ? 80 : size(k), (i) => ({ name: `T${i}`, group: `G${i % 3}`, start: k === 'zero' ? 0 : i, end: k === 'zero' ? 0 : i + 2, done: 0 }))} />,
  trace: (k) => <TraceWaterfall spans={range(k === 'large' ? 80 : size(k), (i) => ({ id: `${i}`, name: `span ${i}`, service: 'a', parent: i ? '0' : undefined, start: k === 'zero' ? 0 : i, ms: val(k, i) }))} services={[{ id: 'a', label: 'A' }] as never} />,
  treemap: (k) => <Treemap label="A" data={{ id: 'all', label: 'All', children: range(k === 'large' ? 200 : size(k), (i) => ({ id: `${i}`, label: `N${i}`, value: val(k, i) })) }} />,
  waffle: (k) => <WaffleChart label="A" data={range(k === 'large' ? 40 : size(k), (i) => ({ key: `${i}`, label: `C${i}`, value: val(k, i) }))} />,
  waterfall: (k) => <WaterfallChart periods={{ Now: { start: k === 'large' ? 500 : 0, steps: range(k === 'large' ? 40 : size(k), (i) => ({ label: `W${i}`, delta: k === 'zero' ? 0 : (i % 2 ? -1 : 1) * val(k, i) })) } }} />,
}

describe.each(['empty', 'one', 'zero', 'large'] as Kind[])('%s data', (kind) => {
  it.each(Object.keys(charts))('%s draws real numbers', (name) => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { container } = render(charts[name]!(kind))
    expect(broken(container)).toEqual([])
    expect(errors.mock.calls.map((c) => String(c[0]).slice(0, 160))).toEqual([])
  })
})
