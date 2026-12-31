import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { BrushChart } from '../src/components/charts/brush-chart/brush-chart'
import { ChordChart } from '../src/components/charts/chord-chart/chord-chart'
import { Ridgeline } from '../src/components/charts/ridgeline/ridgeline'
import { SlopeChart } from '../src/components/charts/slope-chart/slope-chart'
import { Streamgraph } from '../src/components/charts/streamgraph/streamgraph'
import { Treemap } from '../src/components/charts/treemap/treemap'
import { chartDemos } from '../src/examples/demo-charts'

afterEach(cleanup)

const shared = ['activity-heatmap', 'bar-chart', 'brush-chart', 'donut-chart', 'gauge', 'line-chart', 'ridgeline', 'slope-chart', 'sparkline', 'streamgraph', 'treemap', 'waffle-chart']

describe('error view of the shared chart demos', () => {
  it.each(shared)('%s reaches the error state once and retries', async (name) => {
    const Demo = chartDemos[name]!
    render(<Demo />)
    fireEvent.click(screen.getByRole('button', { name: 'Error' }))
    expect(screen.getAllByRole('alert')).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    // The line chart fades its error out, so the alert leaves a moment later.
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
  })
})

describe('empty state', () => {
  it.each([
    ['brush chart', <BrushChart label="Requests" data={[]} emptyLabel="Nothing here" />],
    ['ridgeline', <Ridgeline label="Latency" series={[]} emptyLabel="Nothing here" />],
    ['slope chart', <SlopeChart label="Builds" startLabel="Aug" endLabel="Sep" data={[]} emptyLabel="Nothing here" />],
    ['streamgraph', <Streamgraph label="Logs" data={[]} series={[{ key: 'a', label: 'A' }]} emptyLabel="Nothing here" />],
    ['treemap', <Treemap label="Storage" data={{ id: 'all', label: 'All', children: [] }} emptyLabel="Nothing here" />],
  ])('%s says it once, in the shared state', (_, chart) => {
    const { container } = render(chart)
    const said = [...container.querySelectorAll('span, p')].filter((node) => node.childElementCount === 0 && node.textContent === 'Nothing here')
    expect(said).toHaveLength(1)
    expect(said[0]!.closest('[data-state="empty"]')).not.toBeNull()
  })

  it('leaves no chord group pressed when there is nothing to show', () => {
    render(
      <ChordChart
        groups={[{ id: 'a', label: 'Alpha' }, { id: 'b', label: 'Beta' }]}
        datasets={[{ id: 'now', label: 'Now', matrix: [[0, 0], [0, 0]] }]}
        defaultActive="a"
      />,
    )
    expect(screen.getByRole('button', { name: /Alpha/ }).getAttribute('aria-pressed')).toBe('false')
  })
})
