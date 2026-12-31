import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Kanban } from '../src/components/data-display/kanban/kanban'
import { FilterToolbar, type FilterChip } from '../src/components/data-display/filter-toolbar/filter-toolbar'

afterEach(cleanup)

const initial: FilterChip[] = [
  { id: 'status', label: 'Status', value: 'Open' },
  { id: 'owner', label: 'Owner', value: 'Priya Nair' },
  { id: 'topic', label: 'Topic', value: 'Billing' },
]

function Harness({ onOrder, maxVisible }: { onOrder?: (ids: string[]) => void; maxVisible?: number }) {
  const [filters, setFilters] = useState(initial)
  return (
    <FilterToolbar
      filters={filters}
      maxVisible={maxVisible}
      onRemove={(id) => setFilters((all) => all.filter((f) => f.id !== id))}
      onClearAll={() => setFilters([])}
      onReorder={onOrder && ((next) => { onOrder(next.map((f) => f.id)); setFilters(next) })}
    />
  )
}

const order = () => [...document.querySelectorAll('[data-chip]')].map((node) => node.getAttribute('data-chip'))
const removeButton = (name: RegExp) => screen.getByRole('button', { name })

describe('data-display/filter-toolbar', () => {
  it('moves a chip with Alt and an arrow key, keeps focus on it and announces the position', async () => {
    const onOrder = vi.fn()
    const user = userEvent.setup()
    render(<Harness onOrder={onOrder} />)
    removeButton(/Remove Status/).focus()
    await user.keyboard('{Alt>}{ArrowRight}{/Alt}')
    expect(onOrder).toHaveBeenLastCalledWith(['owner', 'status', 'topic'])
    expect(order()).toEqual(['owner', 'status', 'topic'])
    await waitFor(() => expect(document.activeElement).toBe(removeButton(/Remove Status/)))
    expect(screen.getByRole('status').textContent).toContain('Status moved to position 2 of 3')
  })

  it('does not move past either end', async () => {
    const onOrder = vi.fn()
    const user = userEvent.setup()
    render(<Harness onOrder={onOrder} />)
    removeButton(/Remove Status/).focus()
    await user.keyboard('{Alt>}{ArrowLeft}{/Alt}')
    expect(onOrder).not.toHaveBeenCalled()
  })

  it('removes with Delete and hands focus to the neighbour', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    removeButton(/Remove Owner/).focus()
    await user.keyboard('{Delete}')
    await waitFor(() => expect(document.activeElement).toBe(removeButton(/Remove Topic/)))
  })

  it('offers no reorder hint without onReorder', () => {
    render(<Harness />)
    expect(screen.queryByText(/to reorder/)).toBeNull()
  })

  it('gathers extra chips under +N and clears everything', async () => {
    const user = userEvent.setup()
    render(<Harness maxVisible={2} />)
    expect(screen.getByRole('button', { name: '2 more filters' })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Clear all' }))
    await waitFor(() => expect(screen.getByText('No filters applied')).toBeTruthy())
  })
})

describe('data-display/kanban', () => {
  it('moves a card with its arrow button, keeps focus on it and reports the move', async () => {
    const onMove = vi.fn()
    const user = userEvent.setup()
    render(<Kanban onMove={onMove} />)
    await user.click(screen.getByRole('button', { name: 'Move Write docs right' }))
    expect(onMove).toHaveBeenCalledWith('3', 'In progress')
    await waitFor(() => expect(document.activeElement?.getAttribute('aria-label')).toBe('Move Write docs right'))
    expect(screen.getByRole('region', { name: 'In progress' }).textContent).toContain('Write docs')
  })
})