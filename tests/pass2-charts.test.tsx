import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { CartesianChart } from '../src/components/charts/core/cartesian'
import { ChartFrame, ChartStatus } from '../src/components/charts/core/chart'
import { blendPoints, type Point } from '../src/components/charts/core/morph'
import { NetworkGraph } from '../src/components/charts/network-graph/network-graph'
import { spread } from '../src/components/charts/sankey-chart/sankey-chart'
import { WaffleChart } from '../src/components/charts/waffle-chart/waffle-chart'
import { carryGlyphs } from '../src/components/typography/text-morph/text-morph'

afterEach(cleanup)

describe('blendPoints', () => {
  const two: Point[] = [[0, 0], [10, 10]]
  const three: Point[] = [[0, 4], [5, 8], [10, 4]]

  it('starts and ends on exactly the shapes given when the point count changes', () => {
    const blend = blendPoints(two, three)
    expect(blend(0)).toEqual([[0, 0], [5, 5], [10, 10]])
    expect(blend(1)).toEqual(three)
  })

  it('moves part of the way between them', () => {
    expect(blendPoints(two, three)(0.5)[1]).toEqual([5, 6.5])
  })
})

describe('spread', () => {
  it('leaves labels that fit where they are', () => {
    expect(spread([50, 150], [40, 40], 200)).toEqual([50, 150])
  })

  it('separates crowded labels and keeps them inside the span', () => {
    const widths = [60, 40]
    const [a, b] = spread([180, 195], widths, 200) as [number, number]
    expect(b + widths[1]! / 2).toBeLessThanOrEqual(200)
    expect(b - a).toBeGreaterThanOrEqual((widths[0]! + widths[1]!) / 2 + 8)
  })
})

describe('carryGlyphs', () => {
  const keys = (from: string, to: string) => {
    const before = carryGlyphs([], from, 0)
    const after = carryGlyphs(before, to, 1)
    return to.split('').filter((_, i) => before.some((g) => g.key === after[i]!.key)).join('')
  }

  it('keeps the shared stem', () => {
    expect(keys('Publish', 'Publishing')).toBe('Publish')
    expect(keys('Ready to deploy', 'Deploying')).toBe('eploy')
  })

  it('does not send lone letters across the word', () => {
    expect(keys('abc', 'cxa')).toBe('')
  })

  it('gives every letter its own key', () => {
    const next = carryGlyphs(carryGlyphs([], 'Follow', 0), 'Following', 1)
    expect(new Set(next.map((g) => g.key)).size).toBe(next.length)
  })
})

describe('chart error state', () => {
  it('replaces the plot with an alert and retries', () => {
    const retry = vi.fn()
    render(
      <ChartStatus error="Billing service did not answer" onRetry={retry}>
        <CartesianChart title="Orders" labels={['Jan', 'Feb']} series={[{ name: 'Web', values: [1, 2], type: 'line' }]} />
      </ChartStatus>,
    )
    expect(screen.getByRole('alert').textContent).toContain('Billing service did not answer')
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(retry).toHaveBeenCalledOnce()
  })

  it('reports once when frames are nested', () => {
    render(
      <ChartStatus error>
        <ChartFrame><ChartFrame><p>plot</p></ChartFrame></ChartFrame>
      </ChartStatus>,
    )
    expect(screen.getAllByRole('alert')).toHaveLength(1)
  })

  it('waits for loading to finish before reporting', () => {
    render(<ChartFrame loading error><p>plot</p></ChartFrame>)
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByRole('status').textContent).toBe('Loading chart')
  })
})

describe('keyboard reading', () => {
  it('reads values with the arrow keys', () => {
    render(<CartesianChart title="Orders" labels={['Jan', 'Feb']} series={[{ name: 'Web', values: [120, 240], type: 'line' }]} />)
    const plot = screen.getByRole('application')
    fireEvent.keyDown(plot, { key: 'ArrowRight' })
    expect(screen.getByRole('status').textContent).toContain('120')
    fireEvent.keyDown(plot, { key: 'ArrowRight' })
    expect(screen.getByRole('status').textContent).toContain('240')
  })
})

describe('waffle and network data', () => {
  it('always fills whole cells that add up to the grid', () => {
    const { container } = render(<WaffleChart label="Steps" data={[{ key: 'a', label: 'A', value: 1 }, { key: 'b', label: 'B', value: 2 }]} />)
    const cells = [...container.querySelectorAll('tbody tr')].map((row) => Number(row.lastElementChild!.textContent))
    expect(cells.reduce((a, b) => a + b, 0)).toBe(100)
  })

  it('states direction and traffic of each connection for screen readers', () => {
    const { container } = render(<NetworkGraph nodes={[{ id: 'Web', group: 0, value: 20 }, { id: 'Api', group: 0, value: 20 }]} links={[['Web', 'Api', 1200]]} />)
    const rows = [...container.querySelectorAll('tbody tr')].map((row) => row.textContent)
    expect(rows).toEqual(['Webto Api 1,200 req/s', 'Apifrom Web 1,200 req/s'])
  })
})
